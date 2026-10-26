// Monitoreo (ADR 0037): registro de errores, espacio en disco y estado para un monitor externo.
// - El registro agrupa: el mismo error (fuente, mensaje y dirección) suma veces durante una hora.
// - Nunca guarda contraseñas, tokens ni datos de la base: solo el mensaje y dónde pasó.
// - Si no puede registrar (la base no responde), no hace nada: un error al registrar nunca rompe nada.
import { readdir, readFile, statfs } from 'node:fs/promises'
import { join } from 'node:path'
import { and, desc, eq, gt, lt, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { errorEvents } from '../db/schema'

export type ErrorSource = 'api' | 'sitio' | 'panel' | 'sistema'

export const ERROR_LIMITS = { message: 300, detail: 2000, path: 300 } as const

/** Días que se guardan los errores. */
const KEEP_DAYS = 30

/** Saca de un texto lo que podría ser un secreto (cadenas de conexión, tokens largos). */
export function scrub(text: string): string {
  return text.replace(/postgres(ql)?:\/\/[^\s'"]+/gi, 'postgres://…').replace(/\b[A-Za-z0-9_-]{40,}\b/g, '…')
}

export async function recordError(db: Db, e: { source: ErrorSource; message: string; detail?: string; path?: string }) {
  try {
    const message = scrub(e.message).slice(0, ERROR_LIMITS.message) || 'Error sin mensaje'
    const detail = scrub(e.detail ?? '').slice(0, ERROR_LIMITS.detail)
    const path = (e.path ?? '').split('?')[0].slice(0, ERROR_LIMITS.path)
    const recent = new Date(Date.now() - 3_600_000)
    const updated = await db
      .update(errorEvents)
      .set({ count: sql`${errorEvents.count} + 1`, lastAt: new Date(), detail })
      .where(and(eq(errorEvents.source, e.source), eq(errorEvents.message, message), eq(errorEvents.path, path), gt(errorEvents.lastAt, recent)))
      .returning({ id: errorEvents.id })
    if (updated.length === 0) await db.insert(errorEvents).values({ source: e.source, message, detail, path })
  } catch {
    /* sin base no hay dónde registrar: se sigue igual */
  }
}

export async function purgeOldErrors(db: Db) {
  await db.delete(errorEvents).where(lt(errorEvents.lastAt, new Date(Date.now() - KEEP_DAYS * 86_400_000)))
}

export async function recentErrors(db: Db, limit = 100) {
  return db.select().from(errorEvents).orderBy(desc(errorEvents.lastAt)).limit(limit)
}

export interface DiskInfo {
  totalBytes: number
  freeBytes: number
  /** Porcentaje libre (0–100). */
  freePct: number
}

/** Espacio del disco donde están los archivos de la biblioteca. */
export async function diskInfo(dir: string): Promise<DiskInfo | null> {
  try {
    const s = await statfs(dir)
    const total = s.blocks * s.bsize
    const free = s.bavail * s.bsize
    return { totalBytes: total, freeBytes: free, freePct: total > 0 ? Math.round((free / total) * 1000) / 10 : 0 }
  } catch {
    return null
  }
}

/** Con menos de esto libre se anota un aviso en el registro. */
export const DISK_WARN_PCT = 10
/** Con menos de esto libre, el estado responde 503 (el monitor externo avisa). */
export const DISK_CRITICAL_PCT = 5

/** ¿Responde la base? Con un tiempo máximo: una base colgada cuenta como caída. */
async function dbAlive(db: Db, timeoutMs = 2000): Promise<number | null> {
  const t0 = Date.now()
  const ping = db.execute(sql`select 1`).then(() => Date.now() - t0)
  const timeout = new Promise<null>((ok) => setTimeout(() => ok(null), timeoutMs))
  return Promise.race([ping.catch(() => null), timeout])
}

/** Para el monitor externo: qué falla, en pocas palabras (sin datos internos). Vacío = todo bien. */
export async function healthProblems(db: Db, mediaDir: string): Promise<string[]> {
  const problems: string[] = []
  if ((await dbAlive(db)) === null) problems.push('La base de datos no responde.')
  const disk = await diskInfo(mediaDir)
  if (disk && disk.freePct < DISK_CRITICAL_PCT) problems.push('El disco está casi lleno.')
  return problems
}

/** Última copia de seguridad (db:backup): su fecha, o null si no hay. */
export async function lastBackup(dir: string): Promise<{ at: string; folder: string } | null> {
  try {
    const folders = (await readdir(dir)).filter((f) => /^\d{4}-\d{2}-\d{2}_\d{6}$/.test(f)).sort()
    for (const folder of folders.reverse()) {
      const m = JSON.parse(await readFile(join(dir, folder, 'manifest.json'), 'utf8')) as { createdAt?: string }
      if (m.createdAt) return { at: m.createdAt, folder }
    }
  } catch {
    /* sin copias o sin acceso a la carpeta */
  }
  return null
}

export interface SystemStatus {
  database: { ok: boolean; latencyMs: number | null; sizeBytes: number | null }
  disk: DiskInfo | null
  media: { files: number; bytes: number }
  backup: { at: string; folder: string } | null
  uptimeSeconds: number
  errors: Awaited<ReturnType<typeof recentErrors>>
}

export async function systemStatus(db: Db, opts: { mediaDir: string; backupDir: string }): Promise<SystemStatus> {
  const latencyMs = await dbAlive(db)
  const size = latencyMs === null ? null : await db.execute(sql`select pg_database_size(current_database())::bigint as size`).then((r) => Number((r as unknown as { rows: { size: string }[] }).rows[0]?.size ?? 0), () => null)
  const media = latencyMs === null ? { files: 0, bytes: 0 } : await db.execute(sql`select count(*)::int as files, coalesce(sum(bytes), 0)::bigint as bytes from media_files`).then((r) => {
    const row = (r as unknown as { rows: { files: number; bytes: string }[] }).rows[0]
    return { files: Number(row?.files ?? 0), bytes: Number(row?.bytes ?? 0) }
  })
  return {
    database: { ok: latencyMs !== null, latencyMs, sizeBytes: size },
    disk: await diskInfo(opts.mediaDir),
    media,
    backup: await lastBackup(opts.backupDir),
    uptimeSeconds: Math.round(process.uptime()),
    errors: latencyMs === null ? [] : await recentErrors(db),
  }
}

/**
 * Revisión periódica (cada 10 minutos): anota en el registro si el disco tiene poco espacio y, una vez por
 * día, borra los errores de más de 30 días. Devuelve cómo detenerla.
 */
export function watchSystem(db: Db, mediaDir: string, intervalMs = 600_000) {
  let lastPurge = 0
  const tick = async () => {
    const disk = await diskInfo(mediaDir)
    if (disk && disk.freePct < DISK_WARN_PCT) await recordError(db, { source: 'sistema', message: `Queda poco espacio en el disco (${disk.freePct} % libre).` })
    if (Date.now() - lastPurge > 86_400_000) {
      lastPurge = Date.now()
      await purgeOldErrors(db).catch(() => undefined)
    }
  }
  const timer = setInterval(() => void tick(), intervalMs)
  void tick()
  return { stop: () => clearInterval(timer), tick }
}
