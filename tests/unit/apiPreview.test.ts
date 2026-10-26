// Vista previa de notas sin publicar con enlace (ADR 0031): solo quien puede editar la nota crea el
// enlace; con él, cualquiera la ve (sin mail del autor); vence, se revoca y se borra con la nota.
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { previewLinks } from '../../server/db/schema'
import type { StoredNote } from '../../src/features/contenidos/types'
import { startTestApi } from '../helpers/apiApp'

describe('API: enlaces de vista previa', () => {
  let t: Awaited<ReturnType<typeof startTestApi>>
  let owner = ''
  let redactor = ''
  let draft: StoredNote
  let versions: Record<string, number> = {}
  beforeAll(async () => {
    t = await startTestApi()
    owner = await t.ownerSession()
    redactor = await t.sessionFor(owner, 'usr-martin-ocampo', 'martin.ocampo@demo.example')
    const r = (await t.req('GET', '/api/notes', { cookie: owner })).json() as { notes: StoredNote[]; versions: Record<string, number> }
    versions = r.versions
    // Una nota en borrador, firmada por otra persona (el redactor solo edita las suyas).
    draft = r.notes.find((n) => n.status === 'borrador' && n.authorId !== 'usr-martin-ocampo') ?? r.notes.find((n) => n.authorId !== 'usr-martin-ocampo')!
  }, 60_000)
  afterAll(async () => t?.close())

  const create = (cookie: string, id = draft.id) => t.req('POST', `/api/notes/${id}/preview-links`, { cookie })
  const view = (token: string) => t.req('GET', `/api/public/preview/${token}`)

  it('solo quien puede editar la nota crea el enlace', async () => {
    expect((await t.req('POST', `/api/notes/${draft.id}/preview-links`)).statusCode).toBe(401)
    expect((await create(redactor)).statusCode).toBe(403)
    expect((await create(owner, 'no-existe')).statusCode).toBe(404)
    const r = await create(owner)
    expect(r.statusCode).toBe(200)
    const { token, expiresAt } = r.json() as { token: string; expiresAt: string }
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(Date.parse(expiresAt) - Date.now()).toBeGreaterThan(47 * 3_600_000)
    // En la base queda solo el hash del token.
    const [row] = await t.db.select().from(previewLinks)
    expect(row.id).not.toBe(token)
    expect(row.id).toMatch(/^[a-f0-9]{64}$/)
  })

  it('con el enlace, cualquiera ve la nota guardada (sin publicar y sin datos de acceso del autor)', async () => {
    const { token } = (await create(owner)).json() as { token: string }
    const r = await view(token)
    expect(r.statusCode).toBe(200)
    expect(r.headers['cache-control']).toBe('no-store')
    expect(r.headers['x-robots-tag']).toContain('noindex')
    const body = r.json() as { note: StoredNote; author: { email: string } | null }
    expect(body.note.id).toBe(draft.id)
    if (body.author) expect(body.author.email).toBe('')
    expect((await view('x'.repeat(43))).statusCode).toBe(404)
    expect((await view('corto')).statusCode).toBe(404)
  })

  it('revocar y vencer: el enlace deja de abrir la nota', async () => {
    const { token } = (await create(owner)).json() as { token: string }
    expect((await t.req('DELETE', `/api/notes/${draft.id}/preview-links`, { cookie: redactor })).statusCode).toBe(403)
    const revoked = (await t.req('DELETE', `/api/notes/${draft.id}/preview-links`, { cookie: owner })).json() as { revoked: number }
    expect(revoked.revoked).toBeGreaterThanOrEqual(1)
    expect((await view(token)).statusCode).toBe(404)
    const fresh = (await create(owner)).json() as { token: string }
    await t.db.execute(sql`update preview_links set expires_at = now() - interval '1 minute' where revoked_at is null`)
    expect((await view(fresh.token)).statusCode).toBe(404)
  })

  it('si la nota se borra, sus enlaces también', async () => {
    await create(owner)
    expect((await t.db.select().from(previewLinks).where(eq(previewLinks.noteId, draft.id))).length).toBeGreaterThan(0)
    expect((await t.req('PATCH', '/api/notes', { cookie: owner, body: { upserts: [], deletes: [{ id: draft.id, baseVersion: versions[draft.id] }] } })).statusCode).toBe(200)
    expect((await t.db.select().from(previewLinks).where(eq(previewLinks.noteId, draft.id))).length).toBe(0)
  })
})
