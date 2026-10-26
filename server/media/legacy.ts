// Imágenes guardadas como data URI antes de la biblioteca (ADR 0016 y 0027). Las pasa a Archivos: el
// contenido se verifica como una subida (inspectUpload), queda en disco y en la base, y la nota guarda
// solo `media:<id>`. Así no viaja dentro de cada nota (sitio, hidratación, panel) y se guarda en caché.
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { and, eq, sql } from 'drizzle-orm'
import { normalizeAsset } from '../../src/features/archivos/model'
import type { MediaAsset } from '../../src/features/archivos/types'
import type { StoredNote } from '../../src/features/contenidos/types'
import { uid } from '../../src/lib/ids'
import { mediaRef } from '../../src/lib/mediaRef'
import { applyNotes, loadNotes } from '../content/repo'
import type { Db } from '../db/client'
import { media, mediaFiles } from '../db/schema'
import { inspectUpload } from './inspect'
import { type MediaFiles } from './repo'

const DATA_IMAGE = /^data:image\/[\w.+-]+(;charset=[\w-]+)?(;base64)?,/i

/** Contenido de un data URI de imagen (base64 o texto codificado, como los SVG de ejemplo). */
export function decodeDataImage(value: unknown): Buffer | null {
  if (typeof value !== 'string') return null
  const m = DATA_IMAGE.exec(value)
  if (!m) return null
  const payload = value.slice(m[0].length)
  try {
    return m[2] ? Buffer.from(payload, 'base64') : Buffer.from(decodeURIComponent(payload), 'utf8')
  } catch {
    return null
  }
}

/** Campos de una nota que pueden tener una imagen propia: la principal y la de la promo. */
const FIELDS = [
  { label: 'imagen principal', get: (n: StoredNote) => n.image, set: (n: StoredNote, v: string): StoredNote => ({ ...n, image: v }), alt: (n: StoredNote) => n.imageAlt, credit: (n: StoredNote) => n.imageCredit },
  { label: 'imagen de la promo', get: (n: StoredNote) => n.promo?.image, set: (n: StoredNote, v: string): StoredNote => ({ ...n, promo: { ...n.promo, image: v } }), alt: (n: StoredNote) => n.promo?.imageAlt ?? '', credit: () => '' },
]

export type LegacyReport = { moved: { note: string; field: string; id: string; bytes: number; reused: boolean }[]; skipped: { note: string; field: string; error: string }[] }

/**
 * Pasa a la biblioteca las imágenes data URI de las notas del medio. Con `dryRun` solo informa.
 * Idempotente: una segunda corrida no encuentra nada. La misma imagen en varias notas queda una vez.
 */
export async function moveLegacyImages(db: Db, files: MediaFiles, tenantId: string, opts: { dryRun?: boolean } = {}): Promise<LegacyReport> {
  const report: LegacyReport = { moved: [], skipped: [] }
  const now = new Date().toISOString()
  await db.transaction(async (tx) => {
    // Los mismos bloqueos que las rutas: nadie guarda notas ni archivos mientras tanto.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${tenantId}:contenidos`}))`)
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${tenantId}:archivos`}))`)
    const { notes, versions } = await loadNotes(tx, tenantId)
    const bySha = new Map<string, string>()
    const upserts: { item: StoredNote; baseVersion: number }[] = []
    for (const original of notes) {
      let note = original
      for (const f of FIELDS) {
        const buf = decodeDataImage(f.get(note))
        if (!buf) continue
        const check = inspectUpload(buf)
        if (!check.ok || check.kind !== 'image') {
          report.skipped.push({ note: note.slug, field: f.label, error: check.ok ? 'No es una imagen.' : check.error })
          continue
        }
        const sha256 = check.sha256 || createHash('sha256').update(buf).digest('hex')
        let id = bySha.get(sha256)
        if (!id) {
          const [same] = await tx.select({ id: media.id }).from(media).where(and(eq(media.tenantId, tenantId), eq(media.sha256, sha256)))
          id = same?.id
        }
        const reused = Boolean(id)
        if (!id) {
          id = uid('med')
          // Medidas de la foto (para que el sitio ofrezca sus tamaños, ADR 0036); un SVG puede no tenerlas.
          const size = await sharp(buf).metadata().then((m) => ({ width: m.width ?? 0, height: m.height ?? 0 }), () => ({ width: 0, height: 0 }))
          const asset = normalizeAsset({ id, format: check.format, name: note.title.slice(0, 120), alt: f.alt(note), credit: f.credit(note), tags: [], createdAt: now, updatedAt: now, ...size }, now) as MediaAsset
          const stored: MediaAsset = { ...asset, mime: check.mime, bytes: check.bytes, sha256 }
          if (!opts.dryRun) {
            await files.write(tenantId, id, buf)
            await tx.insert(mediaFiles).values({ tenantId, id, format: check.format, mime: check.mime, bytes: check.bytes, sha256 })
            await tx.insert(media).values({ tenantId, id, kind: stored.kind, format: stored.format, bytes: stored.bytes, sha256, data: stored, updatedAt: new Date(now), version: 1 })
          }
        }
        bySha.set(sha256, id)
        note = f.set(note, mediaRef(id))
        report.moved.push({ note: note.slug, field: f.label, id, bytes: check.bytes, reused })
      }
      if (note !== original) upserts.push({ item: note, baseVersion: versions[note.id] })
    }
    // La versión de cada nota sube: un panel abierto con la anterior recibe un aviso de conflicto.
    if (!opts.dryRun && upserts.length) await applyNotes(tx, tenantId, { upserts, deletes: [] }, new Map(Object.entries(versions)))
  })
  return report
}
