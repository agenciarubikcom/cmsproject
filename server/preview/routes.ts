// Vista previa de notas sin publicar (ADR 0031). Quien puede editar una nota crea un enlace para verla
// en el sitio con su diseño real, sin publicarla; quien tenga el enlace la ve, sin entrar al panel.
// - El token (256 bits) se muestra una sola vez; en la base queda su SHA-256, como en las sesiones.
// - Vence a las 48 horas y se puede revocar (todos los de la nota). Si la nota se borra, se borra con ella.
// - Lo que se entrega es la nota tal como está guardada y su firma (sin mail ni acceso).
import { and, eq, gt, isNull } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import type { StoredNote } from '../../src/features/contenidos/types'
import { accessFor, editNoteProblem } from '../../src/features/usuarios/access'
import { newSessionToken, sessionId } from '../auth/security'
import type { RequireSession, SessionLike } from '../content/routes'
import * as content from '../content/repo'
import type { Db } from '../db/client'
import { previewLinks } from '../db/schema'
import { publicAuthor } from '../public/routes'
import { defaultTenant, loadUsersData } from '../users/repo'

export const PREVIEW_HOURS = 48
const TOKEN = /^[A-Za-z0-9_-]{43}$/

const noteIdOf = (params: unknown) => String((params as { id?: unknown } | null)?.id ?? '')

export function registerPreviewRoutes(app: FastifyInstance, db: Db, requireSession: RequireSession) {
  /** La nota, si la sesión la puede editar (el mismo permiso que guardarla). */
  async function editable(s: SessionLike, id: string): Promise<{ note: StoredNote } | { code: number; error: string }> {
    const note = (await content.notesByIds(db, s.tenantId, [id])).get(id)?.note
    if (!note) return { code: 404, error: 'La nota no existe.' }
    const access = accessFor(s.user, s.data, (await content.loadTaxonomy(db, s.tenantId)).categories)
    const problem = editNoteProblem(access, note)
    return problem ? { code: 403, error: problem } : { note }
  }

  app.post('/api/notes/:id/preview-links', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    const r = await editable(s, noteIdOf(req.params))
    if ('error' in r) return reply.code(r.code).send({ error: r.error })
    const { token, id } = newSessionToken()
    const expiresAt = new Date(Date.now() + PREVIEW_HOURS * 3_600_000)
    await db.insert(previewLinks).values({ id, tenantId: s.tenantId, noteId: r.note.id, createdBy: s.user.id, expiresAt })
    reply.header('Cache-Control', 'no-store')
    return { token, expiresAt: expiresAt.toISOString() }
  })

  /** Revoca todos los enlaces vigentes de la nota. */
  app.delete('/api/notes/:id/preview-links', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    const r = await editable(s, noteIdOf(req.params))
    if ('error' in r) return reply.code(r.code).send({ error: r.error })
    const revoked = await db
      .update(previewLinks)
      .set({ revokedAt: new Date() })
      .where(and(eq(previewLinks.tenantId, s.tenantId), eq(previewLinks.noteId, r.note.id), isNull(previewLinks.revokedAt), gt(previewLinks.expiresAt, new Date())))
      .returning({ id: previewLinks.id })
    return { revoked: revoked.length }
  })

  /** Sin sesión: la nota de un enlace vigente. Cualquier otro caso, el mismo 404 (no se distingue por qué). */
  app.get('/api/public/preview/:token', async (req, reply) => {
    reply.header('Cache-Control', 'no-store')
    reply.header('X-Robots-Tag', 'noindex, nofollow')
    const token = String((req.params as { token?: unknown } | null)?.token ?? '')
    const missing = () => reply.code(404).send({ error: 'El enlace de vista previa no existe, venció o fue revocado.' })
    if (!TOKEN.test(token)) return missing()
    const tenant = defaultTenant().id
    const [link] = await db
      .select()
      .from(previewLinks)
      .where(and(eq(previewLinks.id, sessionId(token)), eq(previewLinks.tenantId, tenant), isNull(previewLinks.revokedAt), gt(previewLinks.expiresAt, new Date())))
    if (!link) return missing()
    const note = (await content.notesByIds(db, tenant, [link.noteId])).get(link.noteId)?.note
    if (!note) return missing()
    const user = (await loadUsersData(db, tenant)).users.find((u) => u.id === note.authorId)
    return { note, author: user ? publicAuthor(user) : null, expiresAt: link.expiresAt.toISOString() }
  })
}
