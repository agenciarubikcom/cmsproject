// Sitio dibujado en el servidor (ADR 0026): metadatos para buscadores y redes, direcciones, y que el
// sitio completo (todos los stores) se dibuje en el servidor sin quedar en «Cargando…».
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { PublicSiteData } from '../../src/lib/publicSite'
import { createDefaultSettings } from '../../src/features/general/defaults'
import { createDemoContenidos } from '../../src/features/contenidos/mockData'
import type { NoteContent } from '../../src/features/contenidos/paywall'
import { createDemoTaxonomy } from '../../src/features/taxonomy/demo'
import { validateCategory } from '../../src/features/taxonomy/model'
import { noteMeta, pageMeta, shareImage, siteBase, sitemapXml } from '../../src/site/seo'

const settings = () => {
  const s = createDefaultSettings()
  s.seo.canonicalBase = 'https://diario.example/'
  s.identity.name = 'Diario'
  return s
}

describe('metadatos del sitio', () => {
  it('base canónica: General › SEO, si no la dirección del sitio, si no la local', () => {
    expect(siteBase(settings())).toBe('https://diario.example')
    const s = createDefaultSettings()
    s.seo.canonicalBase = ''
    s.info.siteUrl = 'https://otro.example/'
    expect(siteBase(s)).toBe('https://otro.example')
    s.info.siteUrl = 'no es una url'
    expect(siteBase(s)).toBe('http://localhost:5175')
  })

  it('imagen para compartir: biblioteca o https; nunca data URI', () => {
    const media = [{ id: 'med-1' }]
    expect(shareImage('media:med-1', 'https://d.example', media)).toBe('https://d.example/api/public/media/med-1/file?w=1280')
    expect(shareImage('media:no-esta', 'https://d.example', media)).toBeNull()
    expect(shareImage('https://cdn.example/a.jpg', 'https://d.example')).toBe('https://cdn.example/a.jpg')
    expect(shareImage('data:image/png;base64,AAAA', 'https://d.example')).toBeNull()
  })

  it('una nota: título con la plantilla, canónica en /<sección>/<slug>, Open Graph de artículo y NewsArticle', () => {
    const tax = createDemoTaxonomy()
    const note = { ...createDemoContenidos().notes[0], image: 'media:med-1' }
    const category = tax.categories.find((c) => c.id === note.categoryId)!
    const meta = noteMeta(settings(), { note, categories: tax.categories, users: [{ id: note.authorId, name: 'Ana Pérez' } as never], media: [{ id: 'med-1' }] })
    const find = (k: string) => meta.find((m) => (m as Record<string, unknown>).property === k || (m as Record<string, unknown>).name === k) as Record<string, string> | undefined
    expect(meta[0]).toEqual({ title: settings().seo.titleTemplate.replace('%sitio', settings().seo.shareSiteName || 'Diario').replace('%s', note.seo.title || note.title) })
    expect(meta.find((m) => (m as Record<string, unknown>).rel === 'canonical')).toEqual({ tagName: 'link', rel: 'canonical', href: `https://diario.example/${category.slug}/${note.slug}` })
    expect(find('og:type')?.content).toBe('article')
    expect(find('og:image')?.content).toBe('https://diario.example/api/public/media/med-1/file?w=1280')
    expect(find('twitter:card')?.content).toBe('summary_large_image')
    expect(find('author')?.content).toBe('Ana Pérez')
    const ld = (meta.find((m) => 'script:ld+json' in m) as { 'script:ld+json': Record<string, unknown> })['script:ld+json']
    expect(ld).toMatchObject({ '@type': 'NewsArticle', headline: note.title, articleSection: category.name, author: [{ '@type': 'Person', name: 'Ana Pérez' }] })
  })

  it('páginas que no existen: sin indexar', () => {
    expect(pageMeta(settings(), { title: 'X', path: '/x', noindex: true })).toContainEqual({ name: 'robots', content: 'noindex' })
  })

  it('sitemap con direcciones absolutas y escapadas', () => {
    const xml = sitemapXml('https://d.example', [{ path: '/' }, { path: '/economia/a&b', lastmod: '2026-10-25' }])
    expect(xml).toContain('<loc>https://d.example/</loc>')
    expect(xml).toContain('<loc>https://d.example/economia/a&amp;b</loc><lastmod>2026-10-25</lastmod>')
  })

  it('una categoría no puede usar una dirección del sitio', () => {
    const c = { ...createDemoTaxonomy().categories[0], slug: 'seccion' }
    expect(validateCategory(c, [c]).slug).toMatch(/la usa el sitio/)
  })
})

describe('dibujo en el servidor', () => {
  beforeAll(() => vi.stubEnv('VITE_STORAGE', 'public'))
  afterAll(() => vi.unstubAllEnvs())

  it('todos los stores arrancan con lo publicado: la página sale completa, sin «Cargando…»', async () => {
    vi.resetModules()
    const { SiteProviders } = await import('../../src/site/SiteProviders')
    const { NoteView } = await import('../../src/site/pages')
    const tax = createDemoTaxonomy()
    const notes = createDemoContenidos().notes.filter((n) => n.status === 'publicada')
    const site: PublicSiteData = { generatedAt: '', notes, users: [], categories: tax.categories, tags: tax.tags, media: [], docs: {} }
    const html = renderToString(
      <MemoryRouter>
        <SiteProviders site={site}>
          <NoteView slug={notes[0].slug} content={null} />
        </SiteProviders>
      </MemoryRouter>,
    )
    expect(html).not.toContain('Cargando')
    expect(html).toContain('data-testid="site-note"')
    expect(html).toContain(notes[0].title.replace(/"/g, '&quot;').slice(0, 30))
  }, 30_000) // Recarga todos los módulos del sitio: con todas las pruebas en paralelo, puede pasar de 5 s.
})

describe('hidratación sin diferencias', () => {
  it('las fechas salen en la zona del medio y con espacios comunes (servidor y navegador iguales)', async () => {
    const { formatInSiteZone, setSiteTimeZone } = await import('../../src/lib/dates')
    const d = new Date('2026-10-12T16:18:00Z')
    setSiteTimeZone('America/Montevideo')
    const text = formatInSiteZone(d, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
    expect(text).not.toMatch(/[  ]/)
    expect(text).toMatch(/01:18/)
    setSiteTimeZone('UTC')
    expect(formatInSiteZone(d, { hour: '2-digit', minute: '2-digit', hour12: false })).toBe('16:18')
    setSiteTimeZone('No/Existe')
    expect(() => formatInSiteZone(d, { hour: '2-digit' })).not.toThrow()
    setSiteTimeZone(undefined)
  })

  it('una nota en su dirección no redirige (tampoco al pedir sus datos al navegar, `<ruta>.data`)', async () => {
    vi.resetModules()
    const tax = createDemoTaxonomy()
    const note = createDemoContenidos().notes.find((n) => n.status === 'publicada')!
    const site = { generatedAt: '', notes: [note], users: [], categories: tax.categories, tags: [], media: [], docs: {} }
    vi.doMock('../../src/site/siteData.server', () => ({ siteData: async () => site, siteSettings: () => createDefaultSettings(), fetchNoteContent: async () => null }))
    const { loader } = await import('../../src/site/routes/note')
    const section = tax.categories.find((c) => c.id === note.categoryId)!.slug
    const args = (path: string, params: Record<string, string>) => ({ request: new Request(`http://x${path}`), params, context: {} }) as never
    await expect(loader(args(`/${section}/${note.slug}.data`, { section, slug: note.slug }))).resolves.toMatchObject({ slug: note.slug })
    const moved = await loader(args(`/otra/${note.slug}`, { section: 'otra', slug: note.slug })).catch((r: Response) => r)
    expect((moved as Response).status).toBe(301)
    expect((moved as Response).headers.get('Location')).toBe(`/${section}/${note.slug}`)
    const legacy = await loader(args(`/nota/${note.slug}`, { slug: note.slug })).catch((r: Response) => r)
    expect((legacy as Response).status).toBe(301)
    vi.doUnmock('../../src/site/siteData.server')
  })
})

describe('datos por página', () => {
  beforeAll(() => vi.stubEnv('VITE_STORAGE', 'public'))
  afterAll(() => vi.unstubAllEnvs())

  it('al navegador viajan las notas sin cuerpo ni bloques; la nota que se ve recibe el suyo de su ruta', async () => {
    vi.resetModules()
    const { browserSite } = await import('../../src/site/siteData.server')
    const { SiteProviders } = await import('../../src/site/SiteProviders')
    const { NoteView } = await import('../../src/site/pages')
    const { plainText } = await import('../../src/features/contenidos/selectors')
    const tax = createDemoTaxonomy()
    const notes = createDemoContenidos().notes.filter((n) => n.status === 'publicada')
    const full: PublicSiteData = { generatedAt: '', notes, users: [], categories: tax.categories, tags: tax.tags, media: [{ id: 'med-1', name: 'interno', sha256: 'abc', tags: ['x'] } as never], docs: {} }
    const light = browserSite(full)
    expect(browserSite(full)).toBe(light)
    expect(light.notes.every((n) => plainText(n.body) === '' && n.embeds === undefined)).toBe(true)
    expect(light.media[0]).toMatchObject({ id: 'med-1', name: '', sha256: '', tags: [] })
    expect(full.notes[0].body).not.toBe(light.notes[0].body)
    // Las últimas palabras del cuerpo (las primeras suelen repetir la bajada). Sin signos: el HTML los escapa.
    const words = plainText(notes[0].body).trim().split(/\s+/).slice(-6, -1).join(' ')
    const render = (content: NoteContent | null = null) =>
      renderToString(
        <MemoryRouter>
          <SiteProviders site={light}>
            <NoteView slug={notes[0].slug} content={content} />
          </SiteProviders>
        </MemoryRouter>,
      )
    expect(render()).not.toContain(words)
    expect(render({ slug: notes[0].slug, granted: true, reason: '', access: 'free', message: '', body: notes[0].body, embeds: [] })).toContain(words)
  }, 30_000)

  it('sin acceso: se ve la vista previa y el aviso del muro; con acceso, no hay aviso', async () => {
    vi.resetModules()
    const { SiteProviders } = await import('../../src/site/SiteProviders')
    const { NoteView } = await import('../../src/site/pages')
    const tax = createDemoTaxonomy()
    const notes = createDemoContenidos().notes.filter((n) => n.status === 'publicada')
    const light: PublicSiteData = { generatedAt: '', notes: notes.map((n) => ({ ...n, body: { type: 'doc', content: [] } })), users: [], categories: tax.categories, tags: tax.tags, media: [], docs: {} }
    const render = (content: NoteContent) =>
      renderToString(
        <MemoryRouter>
          <SiteProviders site={light}>
            <NoteView slug={notes[0].slug} content={content} />
          </SiteProviders>
        </MemoryRouter>,
      )
    const preview: NoteContent = { slug: notes[0].slug, granted: false, reason: 'sesion', access: 'subscription', message: '', body: notes[0].body, embeds: [] }
    const html = render(preview)
    expect(html).toContain('data-testid="paywall"')
    expect(html).toContain('data-testid="paywall-login"')
    expect(html).toContain('data-testid="paywall-plans"')
    expect(render({ ...preview, granted: true, reason: '', access: 'free' })).not.toContain('data-testid="paywall"')
  }, 30_000)
})
