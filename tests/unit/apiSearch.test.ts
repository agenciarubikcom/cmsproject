// Búsqueda de notas (ADR 0032): la del panel (todos los estados, con sesión) y la del sitio (solo lo
// publicado), con la búsqueda de texto de PostgreSQL en español; el texto de búsqueda y el buscador
// como elemento de un menú.
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { matchesSearch, noteSearchText, searchTerms } from '../../src/features/contenidos/search'
import type { StoredNote } from '../../src/features/contenidos/types'
import { normalizeMenu, resolveMenu, validateMenu } from '../../src/features/menus/model'
import { startTestApi } from '../helpers/apiApp'

const body = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }) as StoredNote['body']

describe('texto de búsqueda', () => {
  it('sin acentos ni mayúsculas, título y volanta aparte', () => {
    const t = noteSearchText({ title: 'Llegó el Crucero', volanta: 'Puerto', copete: 'Bajada', body: body('Muchos pasajeros en Valdemora.'), seo: { title: 'SEO', description: '' } } as never)
    expect(t).toEqual({ title: 'llego el crucero puerto', body: 'bajada muchos pasajeros en valdemora. seo' })
    expect(searchTerms('  El  CRUCERO, «a» puerto ')).toEqual(['el', 'crucero', 'puerto'])
    expect(searchTerms('";drop table--')).toEqual(['drop', 'table'])
  })

  it('sin la API, todas las palabras en cualquier campo', () => {
    const n = { title: 'Puerto', volanta: '', copete: '', body: body('Llegan cruceros'), seo: { title: '', description: '' } } as never
    expect(matchesSearch(n, searchTerms('puerto cruceros'))).toBe(true)
    expect(matchesSearch(n, searchTerms('puerto aviones'))).toBe(false)
  })
})

describe('API: búsqueda', () => {
  let t: Awaited<ReturnType<typeof startTestApi>>
  let owner = ''
  let list: StoredNote[] = []
  let versions: Record<string, number> = {}
  beforeAll(async () => {
    t = await startTestApi()
    owner = await t.ownerSession()
    const r = (await t.req('GET', '/api/notes', { cookie: owner })).json() as { notes: StoredNote[]; versions: Record<string, number> }
    list = r.notes
    versions = r.versions
  }, 60_000)
  afterAll(async () => t?.close())

  const search = async (q: string, cookie = owner) => (await t.req('GET', `/api/notes/search?q=${encodeURIComponent(q)}`, { cookie })).json().ids as string[]

  it('el panel: con sesión, en todos los estados, por raíces en español y palabras a medio escribir', async () => {
    expect((await t.req('GET', '/api/notes/search?q=puerto')).statusCode).toBe(401)
    const draft = list.find((n) => n.status !== 'publicada')!
    const pub = list.find((n) => n.status === 'publicada')!
    // Un borrador con una palabra rara en el cuerpo, y una publicada con otra en el título.
    const save = (n: StoredNote) => t.req('PATCH', '/api/notes', { cookie: owner, body: { upserts: [{ item: n, baseVersion: versions[n.id] }], deletes: [] } })
    expect((await save({ ...draft, body: body('Los zepelines vuelven al cielo de Arenales.') })).statusCode).toBe(200)
    expect((await save({ ...pub, title: 'Llegan más zepelines' })).statusCode).toBe(200)
    expect(await search('zepelín')).toEqual(expect.arrayContaining([draft.id, pub.id]))
    // El título pesa más que el cuerpo.
    expect((await search('zepelines'))[0]).toBe(pub.id)
    expect(await search('zepel')).toEqual(expect.arrayContaining([draft.id, pub.id]))
    expect(await search('zepelines arenales')).toEqual([draft.id])
    expect(await search('a')).toEqual([])
    // El sitio: solo lo publicado.
    const site = (await t.req('GET', '/api/public/search?q=zepelines')).json().ids as string[]
    expect(site).toEqual([pub.id])
  })

  it('las notas guardadas antes de la búsqueda se completan solas', async () => {
    const n = list[2]
    await t.db.execute(sql`update notes set search_title = '', search_body = '' where id = ${n.id}`)
    const word = n.title.split(/\s+/).find((w) => w.length > 5)!
    expect(await search(word)).toContain(n.id)
  })
})

describe('buscador en un menú', () => {
  const now = '2026-10-26T10:00:00.000Z'
  const ctx = { categories: [], pages: [] }
  const menu = (items: unknown[]) => normalizeMenu({ id: 'm1', name: 'Principal', items }, now)!

  it('se guarda, se valida y se dibuja como buscador', () => {
    const m = menu([{ id: 'b1', label: '', target: { kind: 'buscador', display: 'caja', placeholder: 'Buscar noticias' }, children: [] }])
    expect(m.items[0].target).toEqual({ kind: 'buscador', display: 'caja', placeholder: 'Buscar noticias' })
    expect(validateMenu(m, ctx)).toEqual({})
    expect(resolveMenu(m, ctx)).toEqual([{ id: 'b1', label: 'Buscar', href: '/buscar', external: false, newTab: false, children: [], search: { display: 'caja', placeholder: 'Buscar noticias' } }])
    expect(menu([{ id: 'b1', label: '', target: { kind: 'buscador', display: 'otra' }, children: [] }]).items[0].target).toEqual({ kind: 'buscador', display: 'icono', placeholder: '' })
  })

  it('uno por menú y en el primer nivel', () => {
    const two = menu([
      { id: 'b1', label: '', target: { kind: 'buscador', display: 'icono' }, children: [] },
      { id: 'b2', label: '', target: { kind: 'buscador', display: 'icono' }, children: [] },
    ])
    expect(validateMenu(two, ctx).b2).toMatch(/Ya hay un buscador/)
    const nested = menu([{ id: 'r1', label: 'Más', target: { kind: 'ruta', path: '/mas' }, children: [{ id: 'b3', label: '', target: { kind: 'buscador', display: 'icono' }, children: [] }] }])
    expect(validateMenu(nested, ctx).b3).toMatch(/primer nivel/)
    expect(resolveMenu(nested, ctx)[0].children).toEqual([])
  })
})
