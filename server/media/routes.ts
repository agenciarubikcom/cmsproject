// Rutas de la biblioteca de archivos (ADR 0023, etapa 3).
// - El contenido se sube aparte (PUT, binario), se verifica y queda en disco; después llegan los datos.
// - Se sirve solo con sesión, con el tipo verificado y `Content-Security-Policy: sandbox` (un SVG no
//   puede ejecutar nada aunque se abra directo). El contenido de un id no cambia: caché larga privada.
import { sql } from 'drizzle-orm'
import type { FastifyInstance, FastifyReply } from 'fastify'
import { MEDIA_LIMITS } from '../../src/features/archivos/model'
import type { MediaAsset } from '../../src/features/archivos/types'
import { accessFor, can } from '../../src/features/usuarios/access'
import type { SyncChanges } from '../../src/lib/sync'
import type { RequireSession, SessionLike } from '../content/routes'
import * as content from '../content/repo'
import type { Db } from '../db/client'
import { inspectUpload } from './inspect'
import * as repo from './repo'
import { assetEditProblem, newAsset } from './rules'

class Rejected extends Error {
  readonly code: number
  constructor(code: number, message: string) {
    super(message)
    this.code = code
  }
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

export function registerMediaRoutes(app: FastifyInstance, db: Db, requireSession: RequireSession, files: repo.MediaFiles) {
  // El contenido llega como binario; el tope es el del video, el mayor de los dos.
  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: MEDIA_LIMITS.videoBytes + 1024 }, (_req, body, done) => done(null, body))

  const accessOf = async (s: SessionLike) => accessFor(s.user, s.data, (await content.loadTaxonomy(db, s.tenantId)).categories)
  const fail = (reply: FastifyReply, err: unknown) => {
    if (err instanceof content.ConflictError) return reply.code(409).send({ error: err.message, conflicts: err.ids })
    if (err instanceof Rejected) return reply.code(err.code).send({ error: err.message })
    throw err
  }
  const idOf = (params: unknown) => {
    const id = String(obj(params).id ?? '')
    if (!repo.MEDIA_ID.test(id)) throw new Rejected(400, 'Id de archivo inválido.')
    return id
  }

  app.get('/api/media', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    await repo.ensureMedia(db, files, s.tenantId)
    return repo.loadMedia(db, s.tenantId)
  })

  /** Contenido de un archivo nuevo. Se puede reemplazar mientras no tenga datos (reintento). */
  app.put('/api/media/:id/file', { bodyLimit: MEDIA_LIMITS.videoBytes + 1024 }, async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    try {
      if (!can(await accessOf(s), 'archivos.subir')) throw new Rejected(403, 'Tu perfil no permite subir archivos.')
      const id = idOf(req.params)
      if (!Buffer.isBuffer(req.body)) throw new Rejected(415, 'Mandá el archivo como application/octet-stream.')
      if (await repo.hasAsset(db, s.tenantId, id)) throw new Rejected(409, 'Ese archivo ya existe: no se puede reemplazar su contenido.')
      const check = inspectUpload(req.body)
      if (!check.ok) throw new Rejected(422, check.error)
      await files.write(s.tenantId, id, req.body)
      await repo.saveFileInfo(db, s.tenantId, id, { format: check.format, mime: check.mime, bytes: check.bytes, sha256: check.sha256 })
      return { ok: true, format: check.format, bytes: check.bytes, sha256: check.sha256 }
    } catch (err) {
      return fail(reply, err)
    }
  })

  /** Quita un contenido que no llegó a tener datos (subida que no se completó). */
  app.delete('/api/media/:id/file', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    try {
      const id = idOf(req.params)
      if (await repo.hasAsset(db, s.tenantId, id)) return { ok: true } // se borra con sus datos
      if (!can(await accessOf(s), 'archivos.subir')) throw new Rejected(403, 'Tu perfil no permite subir archivos.')
      await repo.deleteFileInfo(db, s.tenantId, id)
      await files.remove(s.tenantId, id)
      return { ok: true }
    } catch (err) {
      return fail(reply, err)
    }
  })

  app.get('/api/media/:id/file', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    try {
      const id = idOf(req.params)
      const info = await repo.fileInfo(db, s.tenantId, id)
      if (!info) return reply.code(404).send({ error: 'El archivo no está en la biblioteca.' })
      // Con ?w=, la versión de ese ancho en WebP (ADR 0036).
      const file = await files.serve(s.tenantId, id, info, (req.query as { w?: unknown } | null)?.w).catch(() => null)
      if (!file) return reply.code(404).send({ error: 'El archivo no está en el disco.' })
      reply.header('Content-Type', file.mime)
      reply.header('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; media-src 'self'; sandbox")
      reply.header('Cross-Origin-Resource-Policy', 'same-origin')
      reply.header('Cache-Control', 'private, max-age=31536000, immutable')
      return reply.send(file.buf)
    } catch (err) {
      return fail(reply, err)
    }
  })

  app.patch('/api/media', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    try {
      const access = await accessOf(s)
      const body = obj(req.body)
      const upserts = (Array.isArray(body.upserts) ? body.upserts : []).map((u) => ({ item: obj(u).item, baseVersion: obj(u).baseVersion as number | null }))
      const deletes = (Array.isArray(body.deletes) ? body.deletes : []).map((d) => ({ id: String(obj(d).id ?? ''), baseVersion: Number(obj(d).baseVersion) }))
      for (const u of upserts) if (u.baseVersion !== null && !(Number.isInteger(u.baseVersion) && u.baseVersion > 0)) throw new Rejected(400, 'Pedido inválido.')
      const now = new Date().toISOString()
      const removed: string[] = []
      const versions = await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${s.tenantId}:archivos`}))`)
        const ids = [...upserts.map((u) => String(obj(u.item).id ?? '')), ...deletes.map((d) => d.id)]
        if (ids.some((id) => !repo.MEDIA_ID.test(id)) || new Set(ids).size !== ids.length) throw new Rejected(400, 'Pedido inválido.')
        const prev = await repo.assetsByIds(tx, s.tenantId, ids)
        const clean: SyncChanges<MediaAsset> = { upserts: [], deletes }
        for (const u of upserts) {
          const id = String(obj(u.item).id)
          const before = prev.get(id)
          if (!before) {
            if (!can(access, 'archivos.subir')) throw new Rejected(403, 'Tu perfil no permite subir archivos.')
            const info = await repo.fileInfo(tx, s.tenantId, id)
            if (!info) throw new Rejected(422, 'Falta el contenido del archivo: subilo de nuevo.')
            const r = newAsset(u.item, info, now)
            if ('error' in r) throw new Rejected(422, r.error)
            clean.upserts.push({ item: r.asset, baseVersion: u.baseVersion })
          } else {
            if (!can(access, 'archivos.gestionar')) throw new Rejected(403, 'Tu perfil no permite editar archivos.')
            const r = assetEditProblem(before.asset, u.item, now)
            if ('error' in r) throw new Rejected(422, r.error)
            clean.upserts.push({ item: r.asset, baseVersion: u.baseVersion })
          }
        }
        if (deletes.length && !can(access, 'archivos.gestionar')) throw new Rejected(403, 'Tu perfil no permite eliminar archivos.')
        const total = (await repo.loadMedia(tx, s.tenantId)).assets.length + clean.upserts.filter((u) => u.baseVersion === null).length - deletes.length
        if (total > MEDIA_LIMITS.assets) throw new Rejected(422, `La biblioteca admite hasta ${MEDIA_LIMITS.assets} archivos.`)
        removed.push(...deletes.map((d) => d.id))
        return repo.applyMedia(tx, s.tenantId, clean, new Map([...prev].map(([id, p]) => [id, p.version])))
      })
      for (const id of removed) await files.remove(s.tenantId, id)
      return { versions }
    } catch (err) {
      return fail(reply, err)
    }
  })
}
