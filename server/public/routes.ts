// API pública del sitio (ADR 0025): solo lectura, sin sesión. Entrega lo que el sitio necesita para
// dibujarse y nada más:
// - noticias publicadas (o programadas cuya fecha ya pasó), nunca borradores ni en revisión;
// - de las personas, solo id, nombre y bio de quien firma una noticia publicada (sin mail, perfil ni acceso);
// - categorías, tags, la biblioteca de archivos y los documentos del sitio (Portada, plantillas,
//   módulos, menús, banners y General, que no guarda credenciales).
import type { FastifyInstance } from 'fastify'
import { isLive } from '../../src/features/contenidos/selectors'
import type { Note, StoredNote } from '../../src/features/contenidos/types'
import type { CmsUser } from '../../src/features/usuarios/types'
import * as content from '../content/repo'
import type { Db } from '../db/client'
import { loadDocuments } from '../documents/repo'
import { siteVersion } from './version'
import { searchTerms } from '../../src/features/contenidos/search'
import * as mediaRepo from '../media/repo'
import { defaultTenant, loadUsersData } from '../users/repo'

/** Firma pública: lo mínimo para mostrar quién firma (con la forma de usuario que esperan las vistas). */
export function publicAuthor(u: CmsUser): CmsUser {
  return { id: u.id, name: u.name, bio: u.bio, email: '', role: 'colaborador', status: 'activo', categoryIds: [], createdAt: u.createdAt, updatedAt: u.updatedAt }
}

/** Lo que el sitio puede ver de las noticias: solo lo publicado a esta hora. */
export function publicNotes(list: StoredNote[], now = Date.now()): StoredNote[] {
  return list.filter((n) => isLive(n as Note, now))
}

/**
 * Portada sin las ubicaciones de noticias no publicadas: sus Título y Copete Portada podrían adelantar
 * contenido que todavía no salió. Lo demás (estructura, diseño) queda igual.
 */
export function publicPortada(data: unknown, liveIds: ReadonlySet<string>): unknown {
  const d = data as { pages?: { assignments?: Record<string, { noteId?: string }[]> }[] } | null
  if (!d || !Array.isArray(d.pages)) return data
  return {
    ...d,
    pages: d.pages.map((p) => ({
      ...p,
      assignments: Object.fromEntries(Object.entries(p.assignments ?? {}).map(([obj, items]) => [obj, (Array.isArray(items) ? items : []).filter((i) => typeof i?.noteId === 'string' && liveIds.has(i.noteId))])),
    })),
  }
}

export function registerPublicRoutes(app: FastifyInstance, db: Db, files: mediaRepo.MediaFiles) {
  const tenant = defaultTenant()

  /** Versión de lo publicado (ADR 0029): el sitio la consulta para saber si tiene que volver a pedir todo. */
  app.get('/api/public/version', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store')
    return { version: await siteVersion(db, tenant.id) }
  })

  /**
   * Búsqueda del sitio (ADR 0030 y 0032): la misma búsqueda en español que la del panel, pero solo con lo
   * publicado a esta hora. Devuelve los ids en orden de relevancia; el sitio ya tiene los datos de cada nota.
   */
  app.get('/api/public/search', async (req, reply) => {
    const q = String((req.query as { q?: unknown } | null)?.q ?? '')
    await content.ensureNotes(db, tenant.id)
    await content.fillSearchText(db, tenant.id)
    const ids = await content.searchNotes(db, tenant.id, searchTerms(q), 500)
    const found = await content.notesByIds(db, tenant.id, ids)
    const live = new Set(publicNotes([...found.values()].map((f) => f.note)).map((n) => n.id))
    reply.header('Cache-Control', 'no-store')
    return { ids: ids.filter((id) => live.has(id)) }
  })

  app.get('/api/public/site', async () => {
    await content.ensureTaxonomy(db, tenant.id)
    await content.ensureNotes(db, tenant.id)
    await mediaRepo.ensureMedia(db, files, tenant.id)
    const notes = publicNotes((await content.loadNotes(db, tenant.id)).notes)
    const signed = new Set(notes.map((n) => n.authorId))
    const users = (await loadUsersData(db, tenant.id)).users.filter((u) => signed.has(u.id)).map(publicAuthor)
    const { categories, tags } = await content.loadTaxonomy(db, tenant.id)
    const { assets } = await mediaRepo.loadMedia(db, tenant.id)
    const liveIds = new Set(notes.map((n) => n.id))
    // Armados (los de colecciones juntan sus ítems, ADR 0028), sin versiones: el sitio no guarda.
    const docs = Object.fromEntries(Object.entries(await loadDocuments(db, tenant.id)).map(([module, d]) => [module, { data: module === 'portada' ? publicPortada(d.data, liveIds) : d.data, savedAt: d.savedAt }]))
    return { generatedAt: new Date().toISOString(), notes, users, categories, tags, media: assets, docs }
  })

  app.get('/api/public/media/:id/file', async (req, reply) => {
    const id = String((req.params as { id?: string }).id ?? '')
    if (!mediaRepo.MEDIA_ID.test(id)) return reply.code(400).send({ error: 'Id de archivo inválido.' })
    // Solo archivos con datos en la biblioteca (no subidas a medias).
    if (!(await mediaRepo.hasAsset(db, tenant.id, id))) return reply.code(404).send({ error: 'No existe.' })
    const info = await mediaRepo.fileInfo(db, tenant.id, id)
    // Con ?w=, la versión de ese ancho en WebP (ADR 0036): el sitio pide la que necesita cada pantalla.
    const file = info ? await files.serve(tenant.id, id, info, (req.query as { w?: unknown } | null)?.w).catch(() => null) : null
    if (!info || !file) return reply.code(404).send({ error: 'No existe.' })
    reply.header('Content-Type', file.mime)
    reply.header('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; media-src 'self'; sandbox")
    // El contenido de un id no cambia nunca (ADR 0023): un día en el navegador. Si se borra, la caché de
    // Cloudflare se vacía con el cambio de versión (ADR 0029).
    reply.header('Cache-Control', 'public, max-age=86400')
    return reply.send(file.buf)
  })
}

