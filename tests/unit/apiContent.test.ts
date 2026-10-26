// API local, etapa 2 (ADR 0023): categorías, tags y noticias en PostgreSQL (PGlite), con control de
// versión y los permisos del panel controlados en el servidor.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { applyResult, diffCollection, syncedState } from '../../src/lib/sync'
import type { StoredNote } from '../../src/features/contenidos/types'
import type { Category } from '../../src/features/taxonomy/types'
import { startTestApi } from '../helpers/apiApp'

describe('sincronización (diferencias)', () => {
  it('manda solo lo nuevo, lo cambiado y lo borrado, con la versión que se editó', () => {
    const a = { id: 'a', v: 1 }
    const b = { id: 'b', v: 1 }
    const state = syncedState([a, b], { a: 3, b: 7 })
    const changes = diffCollection(state, [{ id: 'a', v: 2 }, { id: 'c', v: 1 }])
    expect(changes).toEqual({ upserts: [{ item: { id: 'a', v: 2 }, baseVersion: 3 }, { item: { id: 'c', v: 1 }, baseVersion: null }], deletes: [{ id: 'b', baseVersion: 7 }] })
    const next = applyResult(state, changes, { versions: { a: 4, c: 1 } })
    expect(diffCollection(next, [{ id: 'a', v: 2 }, { id: 'c', v: 1 }])).toEqual({ upserts: [], deletes: [] })
    expect(next.byId.get('a')?.version).toBe(4)
  })
})

describe('API: categorías, tags y noticias', () => {
  let t: Awaited<ReturnType<typeof startTestApi>>
  let owner = ''
  let redactor = '' // Martín Ocampo: redactor, solo Economía (cat-002), sin publicar
  beforeAll(async () => {
    t = await startTestApi()
    owner = await t.ownerSession()
    redactor = await t.sessionFor(owner, 'usr-martin-ocampo', 'martin.ocampo@demo.example')
  }, 60_000)
  afterAll(async () => t?.close())

  const loadNotes = async (cookie = owner) => (await t.req('GET', '/api/notes', { cookie })).json() as { notes: StoredNote[]; versions: Record<string, number> }
  const patchNotes = (cookie: string, body: unknown) => t.req('PATCH', '/api/notes', { cookie, body })

  it('sin sesión no se leen; la primera vez carga los de ejemplo, una sola vez', async () => {
    expect((await t.req('GET', '/api/notes')).statusCode).toBe(401)
    const tax = (await t.req('GET', '/api/taxonomy', { cookie: owner })).json()
    expect(tax.categories.length).toBeGreaterThan(3)
    const { notes } = await loadNotes()
    expect(notes.length).toBeGreaterThan(10)
    // Borrar todas no vuelve a cargar las de ejemplo.
    const all = await loadNotes()
    expect((await patchNotes(owner, { upserts: [], deletes: all.notes.map((n) => ({ id: n.id, baseVersion: all.versions[n.id] })) })).statusCode).toBe(200)
    expect((await loadNotes()).notes).toHaveLength(0)
    // Restaurar las de ejemplo.
    expect((await t.req('POST', '/api/notes/reset-demo', { cookie: redactor })).statusCode).toBe(403)
    const reset = (await t.req('POST', '/api/notes/reset-demo', { cookie: owner })).json()
    expect(reset.notes.length).toBe(notes.length)
  })

  it('guarda con la versión editada y rechaza la desactualizada (conflicto, no pisa)', async () => {
    const { notes, versions } = await loadNotes()
    const n = notes[0]
    const edited = { ...n, title: `${n.title} (editada)` }
    const ok = await patchNotes(owner, { upserts: [{ item: edited, baseVersion: versions[n.id] }], deletes: [] })
    expect(ok.statusCode).toBe(200)
    expect(ok.json().versions[n.id]).toBe(versions[n.id] + 1)
    // Otra persona con la versión vieja.
    const stale = await patchNotes(owner, { upserts: [{ item: { ...n, title: 'Pisada' }, baseVersion: versions[n.id] }], deletes: [] })
    expect(stale.statusCode).toBe(409)
    expect(stale.json().conflicts).toEqual([n.id])
    expect((await loadNotes()).notes.find((x) => x.id === n.id)?.title).toBe(edited.title)
  })

  it('valida slug único y referencias', async () => {
    const { notes, versions } = await loadNotes()
    const [a, b] = notes
    const dup = await patchNotes(owner, { upserts: [{ item: { ...a, slug: b.slug }, baseVersion: versions[a.id] }], deletes: [] })
    expect(dup.statusCode).toBe(422)
    expect(dup.json().error).toMatch(/slug/)
    const badCat = await patchNotes(owner, { upserts: [{ item: { ...a, categoryId: 'no-existe' }, baseVersion: versions[a.id] }], deletes: [] })
    expect(badCat.json().error).toMatch(/sección/)
  })

  it('aplica los permisos del panel en el servidor (redactor: lo propio, su sección, sin publicar)', async () => {
    const { notes, versions } = await loadNotes()
    const base = notes.find((n) => n.authorId === 'usr-martin-ocampo')!
    const draft: StoredNote = { ...base, id: 'nota-prueba-redactor', slug: 'nota-prueba-redactor', status: 'borrador', categoryId: 'cat-002', authorId: 'usr-martin-ocampo' }
    expect((await patchNotes(redactor, { upserts: [{ item: draft, baseVersion: null }], deletes: [] })).statusCode).toBe(200)
    // Otra sección.
    const other = await patchNotes(redactor, { upserts: [{ item: { ...draft, id: 'nota-prueba-2', slug: 'nota-prueba-2', categoryId: 'cat-001' }, baseVersion: null }], deletes: [] })
    expect(other.statusCode).toBe(403)
    // Publicar sin permiso.
    const v = (await loadNotes()).versions[draft.id]
    expect((await patchNotes(redactor, { upserts: [{ item: { ...draft, status: 'publicada' }, baseVersion: v }], deletes: [] })).statusCode).toBe(403)
    // Nota de otra persona.
    const foreign = notes.find((n) => n.authorId !== 'usr-martin-ocampo' && n.categoryId === 'cat-002') ?? notes.find((n) => n.authorId !== 'usr-martin-ocampo')!
    expect((await patchNotes(redactor, { upserts: [{ item: { ...foreign, title: 'Cambio ajeno' }, baseVersion: versions[foreign.id] }], deletes: [] })).statusCode).toBe(403)
    // Eliminar sin permiso.
    expect((await patchNotes(redactor, { upserts: [], deletes: [{ id: draft.id, baseVersion: v }] })).statusCode).toBe(403)
  })

  it('categorías: permiso, slug único y no eliminar con noticias (después de reasignarlas, sí)', async () => {
    const tax = (await t.req('GET', '/api/taxonomy', { cookie: owner })).json() as { categories: Category[]; versions: { categories: Record<string, number> } }
    const nueva: Category = { ...tax.categories[0], id: 'cat-prueba', name: 'Prueba', slug: 'prueba', parentId: null }
    const add = (cookie: string, c: Category) => t.req('PATCH', '/api/taxonomy', { cookie, body: { categories: { upserts: [{ item: c, baseVersion: null }], deletes: [] }, tags: { upserts: [], deletes: [] }, review: null } })
    expect((await add(redactor, nueva)).statusCode).toBe(403)
    expect((await add(owner, { ...nueva, id: 'cat-prueba-2', name: 'Otra', slug: tax.categories[0].slug })).statusCode).toBe(422)
    const created = await add(owner, nueva)
    expect(created.statusCode).toBe(200)

    // Una noticia en la categoría nueva bloquea eliminarla.
    const { notes, versions } = await loadNotes()
    const n = notes[0]
    await patchNotes(owner, { upserts: [{ item: { ...n, categoryId: 'cat-prueba' }, baseVersion: versions[n.id] }], deletes: [] })
    const del = () => t.req('PATCH', '/api/taxonomy', { cookie: owner, body: { categories: { upserts: [], deletes: [{ id: 'cat-prueba', baseVersion: created.json().versions.categories['cat-prueba'] }] }, tags: { upserts: [], deletes: [] }, review: null } })
    expect((await del()).statusCode).toBe(409)
    const after = await loadNotes()
    await patchNotes(owner, { upserts: [{ item: { ...after.notes.find((x) => x.id === n.id)!, categoryId: tax.categories[0].id }, baseVersion: after.versions[n.id] }], deletes: [] })
    expect((await del()).statusCode).toBe(200)
  })
})
