// Archivos de la biblioteca (ADR 0023, etapa 3): contenido en disco (<mediaDir>/<medio>/<id>) y en la
// base lo verificado del archivo (media_files) y sus datos (media). Siempre por medio.
import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { and, eq, inArray } from 'drizzle-orm'
import { demoMediaFiles } from '../../src/features/archivos/demo'
import type { MediaAsset } from '../../src/features/archivos/types'
import type { SyncChanges } from '../../src/lib/sync'
import type { Db } from '../db/client'
import { media, mediaFiles, moduleState } from '../db/schema'
import { ConflictError } from '../content/repo'
import { RESIZABLE_FORMATS, variantWidth } from '../../src/lib/imageSizes'
import { MediaVariants } from './variants'

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

export const MEDIA_ID = /^[\w-]{1,80}$/

export class MediaFiles {
  private dir: string
  /** Versiones más chicas de las fotos, en WebP (ADR 0036). */
  readonly variants: MediaVariants
  constructor(dir: string) {
    this.dir = dir
    this.variants = new MediaVariants(dir)
  }

  private path(tenantId: string, id: string) {
    if (!MEDIA_ID.test(id) || !MEDIA_ID.test(tenantId)) throw new Error('Id de archivo inválido.')
    return join(this.dir, tenantId, id)
  }

  /** Escribe primero a un archivo temporal y después lo renombra: nunca queda un archivo a medias. */
  async write(tenantId: string, id: string, buf: Buffer) {
    const target = this.path(tenantId, id)
    await mkdir(join(this.dir, tenantId), { recursive: true })
    const tmp = `${target}.${randomBytes(6).toString('hex')}.tmp`
    await writeFile(tmp, buf)
    await rename(tmp, target)
  }

  read(tenantId: string, id: string): Promise<Buffer> {
    return readFile(this.path(tenantId, id))
  }

  async remove(tenantId: string, id: string) {
    await rm(this.path(tenantId, id), { force: true })
    await this.variants.remove(tenantId, id)
  }

  /**
   * El contenido para servir: con `width` y una foto, su versión de ese ancho en WebP (ADR 0036); si no,
   * el original. Devuelve el tipo del contenido que se manda.
   */
  async serve(tenantId: string, id: string, info: { format: string; mime: string }, width: unknown): Promise<{ buf: Buffer; mime: string }> {
    const w = RESIZABLE_FORMATS.has(info.format) ? variantWidth(width) : null
    if (w === null) return { buf: await this.read(tenantId, id), mime: info.mime }
    return { buf: await this.variants.get(tenantId, id, w, () => this.read(tenantId, id)), mime: 'image/webp' }
  }
}

export async function fileInfo(db: Db | Tx, tenantId: string, id: string) {
  const [row] = await db.select().from(mediaFiles).where(and(eq(mediaFiles.tenantId, tenantId), eq(mediaFiles.id, id)))
  return row ?? null
}

export async function hasAsset(db: Db | Tx, tenantId: string, id: string) {
  const [row] = await db.select({ id: media.id }).from(media).where(and(eq(media.tenantId, tenantId), eq(media.id, id)))
  return Boolean(row)
}

export async function saveFileInfo(db: Db, tenantId: string, id: string, info: { format: string; mime: string; bytes: number; sha256: string }) {
  await db
    .insert(mediaFiles)
    .values({ tenantId, id, ...info })
    .onConflictDoUpdate({ target: [mediaFiles.tenantId, mediaFiles.id], set: { ...info, createdAt: new Date() } })
}

export async function deleteFileInfo(db: Db, tenantId: string, id: string) {
  await db.delete(mediaFiles).where(and(eq(mediaFiles.tenantId, tenantId), eq(mediaFiles.id, id)))
}

const assetRow = (tenantId: string, a: MediaAsset, version: number) => ({
  tenantId,
  id: a.id,
  kind: a.kind,
  format: a.format,
  bytes: a.bytes,
  sha256: a.sha256,
  data: a,
  updatedAt: Number.isNaN(Date.parse(a.updatedAt)) ? new Date() : new Date(a.updatedAt),
  version,
})

/** Las ilustraciones de ejemplo, una sola vez por medio (como las noticias). */
export async function ensureMedia(db: Db, files: MediaFiles, tenantId: string) {
  const [done] = await db.select().from(moduleState).where(and(eq(moduleState.tenantId, tenantId), eq(moduleState.module, 'archivos')))
  if (done) return
  const demo = demoMediaFiles(new Date().toISOString())
  for (const { asset, blob } of demo) await files.write(tenantId, asset.id, Buffer.from(await blob.arrayBuffer()))
  await db.transaction(async (tx) => {
    const inserted = await tx.insert(moduleState).values({ tenantId, module: 'archivos' }).onConflictDoNothing().returning()
    if (!inserted.length) return
    for (const { asset } of demo) {
      await tx.insert(mediaFiles).values({ tenantId, id: asset.id, format: asset.format, mime: asset.mime, bytes: asset.bytes, sha256: '' }).onConflictDoNothing()
      await tx.insert(media).values(assetRow(tenantId, asset, 1)).onConflictDoNothing()
    }
  })
}

export async function loadMedia(db: Db | Tx, tenantId: string) {
  const rows = await db.select().from(media).where(eq(media.tenantId, tenantId))
  const files = await db.select({ id: mediaFiles.id }).from(mediaFiles).where(eq(mediaFiles.tenantId, tenantId))
  return {
    assets: rows.map((r) => r.data as MediaAsset).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    versions: Object.fromEntries(rows.map((r) => [r.id, r.version])) as Record<string, number>,
    fileIds: files.map((f) => f.id),
  }
}

export async function assetsByIds(db: Db | Tx, tenantId: string, ids: string[]) {
  if (!ids.length) return new Map<string, { asset: MediaAsset; version: number }>()
  const rows = await db.select().from(media).where(and(eq(media.tenantId, tenantId), inArray(media.id, ids)))
  return new Map(rows.map((r) => [r.id, { asset: r.data as MediaAsset, version: r.version }]))
}

export async function applyMedia(tx: Tx, tenantId: string, change: SyncChanges<MediaAsset>, current: Map<string, number>) {
  const bad = [
    ...change.upserts.filter((u) => (u.baseVersion === null ? current.has(u.item.id) : current.get(u.item.id) !== u.baseVersion)).map((u) => u.item.id),
    ...change.deletes.filter((d) => current.get(d.id) !== d.baseVersion).map((d) => d.id),
  ]
  if (bad.length) throw new ConflictError(bad, 'un archivo')
  const versions: Record<string, number> = {}
  // Borrar los datos borra también lo verificado del archivo (el contenido en disco lo borra la ruta).
  for (const d of change.deletes) await tx.delete(mediaFiles).where(and(eq(mediaFiles.tenantId, tenantId), eq(mediaFiles.id, d.id)))
  for (const u of change.upserts) {
    const v = (u.baseVersion ?? 0) + 1
    const row = assetRow(tenantId, u.item, v)
    await tx.insert(media).values(row).onConflictDoUpdate({ target: [media.tenantId, media.id], set: row })
    versions[u.item.id] = v
  }
  return versions
}
