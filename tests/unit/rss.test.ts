import { describe, expect, it } from 'vitest'
import { createDemoContenidos } from '../../src/features/contenidos/mockData'
import { createDefaultSettings } from '../../src/features/general/defaults'
import { createDemoTaxonomy } from '../../src/features/taxonomy/demo'
import { createDemoUsers } from '../../src/features/usuarios/demo'
import type { PublicSiteData } from '../../src/lib/publicSite'
import { archiveFeedMeta, authorFeedMeta, authorSitemapEntries, mainFeedMeta, mainFeedSitemapEntries, rssArchivePath, rssEnabled, rssPath, rssSitemapEnabled, rssSitemapPath, rssXml, sectionFeedMeta, sectionSitemapEntries, tagFeedMeta, tagSitemapEntries, RSS_LIMIT } from '../../src/site/rss'
import { sitemapIndexXml } from '../../src/site/seo'

function demoSite(): PublicSiteData {
  const taxonomy = createDemoTaxonomy()
  return {
    generatedAt: '2026-10-31T12:00:00.000Z',
    notes: createDemoContenidos().notes.filter((note) => note.status === 'publicada'),
    users: createDemoUsers(),
    categories: taxonomy.categories,
    tags: taxonomy.tags,
    media: [],
    docs: {},
  }
}

describe('RSS del sitio', () => {
  it('arma las rutas de feeds y sitemaps', () => {
    expect(rssPath('main')).toBe('/rss.xml')
    expect(rssPath('sections', 'ciudad')).toBe('/rss/seccion/ciudad.xml')
    expect(rssPath('tags', 'lectura')).toBe('/rss/tag/lectura.xml')
    expect(rssPath('authors', 'ana-perez')).toBe('/rss/autor/ana-perez.xml')
    expect(rssSitemapPath('main')).toBe('/sitemaps/rss.xml')
    expect(rssSitemapPath('sections')).toBe('/sitemaps/rss-secciones.xml')
    expect(rssSitemapPath('sections', 'ciudad')).toBe('/sitemaps/rss/seccion/ciudad.xml')
  })

  it('respeta qué feeds y sitemaps están activos', () => {
    const settings = createDefaultSettings()
    expect(rssEnabled(settings, 'main')).toBe(true)
    expect(rssSitemapEnabled(settings, 'main')).toBe(true)
    expect(rssEnabled(settings, 'tags')).toBe(false)
    expect(rssSitemapEnabled(settings, 'tags')).toBe(false)
  })

  it('arma feeds por sitio, sección, tag y autor con notas publicadas', () => {
    const site = demoSite()
    const settings = createDefaultSettings()
    expect(mainFeedMeta(settings, site).notes.length).toBeGreaterThan(5)
    expect(sectionFeedMeta(settings, site, 'ciudad')?.notes.length).toBeGreaterThan(0)
    expect(tagFeedMeta(settings, site, 'lectura')?.notes.length).toBeGreaterThan(0)
    expect(authorFeedMeta(settings, site, 'lucia-ferraro-demo')?.notes.length).toBeGreaterThan(0)
  })

  it('genera XML RSS y sitemaps índice válidos a nivel básico', () => {
    const site = demoSite()
    const settings = createDefaultSettings()
    settings.seo.canonicalBase = 'https://diario.example'
    const xml = rssXml('https://diario.example', settings, site, mainFeedMeta(settings, site))
    expect(xml).toContain('<rss version="2.0"')
    expect(xml).toContain('<atom:link href="https://diario.example/rss.xml" rel="self" type="application/rss+xml" />')
    expect(xml).toContain('<link>https://diario.example/')
    expect(xml).toContain('<item>')
    const index = sitemapIndexXml('https://diario.example', [{ path: '/sitemaps/sitio.xml' }, { path: '/sitemaps/rss.xml' }])
    expect(index).toContain('<sitemapindex')
    expect(index).toContain('<loc>https://diario.example/sitemaps/rss.xml</loc>')
  })

  it('genera entradas de sitemap para los feeds derivados', () => {
    const site = demoSite()
    expect(mainFeedSitemapEntries(site).length).toBeGreaterThan(5)
    expect(sectionSitemapEntries(site).some((entry) => entry.slug === 'ciudad')).toBe(true)
    expect(tagSitemapEntries(site).some((entry) => entry.slug === 'lectura')).toBe(true)
    expect(authorSitemapEntries(site).some((entry) => entry.slug === 'lucia-ferraro-demo')).toBe(true)
  })

  it('arma las rutas de los feeds de archivo por mes', () => {
    expect(rssArchivePath('main', '2026-03')).toBe('/rss/2026/03.xml')
    expect(rssArchivePath('sections', '2026-03', 'ciudad')).toBe('/rss/seccion/ciudad/2026/03.xml')
    expect(rssArchivePath('tags', '2026-03', 'lectura')).toBe('/rss/tag/lectura/2026/03.xml')
    expect(rssArchivePath('authors', '2026-03', 'ana-perez')).toBe('/rss/autor/ana-perez/2026/03.xml')
  })

  it('publica todas las notas del mes en el feed de archivo y encadena los meses vecinos', () => {
    const site = demoSite()
    const settings = createDefaultSettings()

    const octubre = archiveFeedMeta(settings, site, 'main', '2026-10')
    expect(octubre?.path).toBe('/rss/2026/10.xml')
    expect(octubre?.notes.length).toBeGreaterThan(0)
    expect(octubre?.notes.every((note) => note.date.startsWith('2026-10'))).toBe(true)
    expect(octubre?.notes.length).toBe(site.notes.filter((note) => note.date.startsWith('2026-10')).length)
    expect(octubre?.prevArchive).toBe('/rss/2026/09.xml')
    expect(octubre?.nextArchive).toBe('/rss.xml')

    const septiembre = archiveFeedMeta(settings, site, 'main', '2026-09')
    expect(septiembre?.notes.length).toBeGreaterThan(0)
    expect(septiembre?.prevArchive).toBeUndefined()
    expect(septiembre?.nextArchive).toBe('/rss/2026/10.xml')
  })

  it('no publica meses sin notas ni meses inválidos', () => {
    const site = demoSite()
    const settings = createDefaultSettings()
    expect(archiveFeedMeta(settings, site, 'main', '2025-01')).toBeNull()
    expect(archiveFeedMeta(settings, site, 'main', '2026-1')).toBeNull()
    expect(archiveFeedMeta(settings, site, 'sections', '2026-10', 'no-existe')).toBeNull()
    expect(archiveFeedMeta(settings, site, 'tags', '2026-10', 'lectura')?.path).toBe('/rss/tag/lectura/2026/10.xml')
  })

  it('enlaza el feed con el archivo del mes donde termina cuando quedan notas afuera', () => {
    const site = demoSite()
    const settings = createDefaultSettings()
    const extra = Array.from({ length: 60 }, (_, i) => ({ ...site.notes[0], id: `extra-${i}`, date: `2026-10-${String((i % 27) + 1).padStart(2, '0')}T10:00:00.000Z` }))
    const many: PublicSiteData = { ...site, notes: [...site.notes, ...extra] }

    const main = mainFeedMeta(settings, many)
    expect(main.notes.length).toBe(RSS_LIMIT)
    expect(main.prevArchive).toBe('/rss/2026/10.xml')

    const xml = rssXml('https://diario.example', settings, site, archiveFeedMeta(settings, site, 'main', '2026-09')!)
    expect(xml).toContain('rel="next-archive"')
    expect(xml).toContain('<atom:link href="https://diario.example/rss/2026/09.xml" rel="self" type="application/rss+xml" />')
    expect(xml).not.toContain('rel="prev-archive"')
  })
})
