// Sitio público (ADR 0025): la API pública entrega solo lo publicado y nada sensible; los enlaces
// escritos a mano en General solo navegan si son seguros.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { publicPortada } from '../../server/public/routes'
import { notePath, safeSiteHref, sectionHref } from '../../src/features/general/site/surface'
import type { StoredNote } from '../../src/features/contenidos/types'
import { startTestApi } from '../helpers/apiApp'

describe('enlaces del sitio', () => {
  it('direcciones de notas y secciones', () => {
    const cats = [{ id: 'c1', slug: 'economia' }]
    expect(notePath({ slug: 'una-nota', categoryId: 'c1' }, cats)).toBe('/economia/una-nota')
    expect(notePath({ slug: 'sin-seccion', categoryId: '' }, cats)).toBe('/nota/sin-seccion')
    expect(sectionHref({ slug: 'economia' })).toBe('/seccion/economia')
  })

  it('los enlaces escritos a mano solo navegan si son rutas del sitio o http(s)', () => {
    expect(safeSiteHref('/contacto')).toEqual({ href: '/contacto', external: false })
    expect(safeSiteHref('https://ejemplo.com/a')).toEqual({ href: 'https://ejemplo.com/a', external: true })
    expect(safeSiteHref('javascript:alert(1)')).toBeNull()
    expect(safeSiteHref('//otro.example.com')).toBeNull()
    expect(safeSiteHref('/\\otro.example.com')).toBeNull()
    expect(safeSiteHref('mailto:a@b.c')).toBeNull()
  })

  it('Portada pública sin las ubicaciones de noticias no publicadas (y sus textos propios)', () => {
    const doc = { pages: [{ id: 'p', assignments: { o1: [{ noteId: 'pub' }, { noteId: 'borrador', tituloPortada: 'Primicia' }] } }] }
    expect(publicPortada(doc, new Set(['pub']))).toEqual({ pages: [{ id: 'p', assignments: { o1: [{ noteId: 'pub' }] } }] })
  })
})

describe('API pública', () => {
  let t: Awaited<ReturnType<typeof startTestApi>>
  let owner = ''
  beforeAll(async () => {
    t = await startTestApi()
    owner = await t.ownerSession()
  }, 60_000)
  afterAll(async () => t?.close())

  it('sin sesión: solo noticias publicadas, firmas sin mail ni acceso, y los documentos', async () => {
    // Una noticia en borrador, para comprobar que no sale.
    const { notes, versions } = (await t.req('GET', '/api/notes', { cookie: owner })).json() as { notes: StoredNote[]; versions: Record<string, number> }
    const n = notes.find((x) => x.status === 'publicada')!
    await t.req('PATCH', '/api/notes', { cookie: owner, body: { upserts: [{ item: { ...n, status: 'borrador' }, baseVersion: versions[n.id] }], deletes: [] } })
    await t.req('PATCH', '/api/documents/menus', { cookie: owner, body: { meta: { schemaVersion: 1, assignments: {} }, changes: [], savedAt: null, baseVersion: 0 } })

    const res = await t.req('GET', '/api/public/site')
    expect(res.statusCode).toBe(200)
    const site = res.json() as { notes: StoredNote[]; users: { email: string; role: string }[]; docs: Record<string, unknown>; media: unknown[] }
    expect(site.notes.length).toBeGreaterThan(0)
    expect(site.notes.every((x) => x.status === 'publicada' || (x.status === 'programada' && Date.parse(x.date) <= Date.now()))).toBe(true)
    expect(site.notes.some((x) => x.id === n.id)).toBe(false)
    expect(site.users.length).toBeGreaterThan(0)
    expect(site.users.every((u) => u.email === '' && u.role === 'colaborador')).toBe(true)
    expect(Object.keys(site.docs)).toEqual(['menus'])
    expect(JSON.stringify(site)).not.toMatch(/argon2|cms_session|\$argon/)
  })

  it('archivos públicos: solo los de la biblioteca, servidos con sandbox', async () => {
    const site = (await t.req('GET', '/api/public/site')).json() as { media: { id: string }[] }
    const file = await t.req('GET', `/api/public/media/${site.media[0].id}/file`)
    expect(file.statusCode).toBe(200)
    expect(file.headers['content-security-policy']).toMatch(/sandbox/)
    expect((await t.req('GET', '/api/public/media/no-existe/file')).statusCode).toBe(404)
    expect((await t.req('GET', '/api/public/media/..%2Fsecreto/file')).statusCode).toBe(400)
  })

  it('el resto de la API sigue pidiendo sesión', async () => {
    expect((await t.req('GET', '/api/notes')).statusCode).toBe(401)
    expect((await t.req('GET', '/api/documents')).statusCode).toBe(401)
  })
})
