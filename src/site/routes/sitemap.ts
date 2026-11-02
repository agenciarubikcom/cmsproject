// `sitemap.xml`: índice de mapas del sitio. Siempre incluye el sitemap general y suma los sitemaps de RSS
// que estén activos, para poder prender y apagar qué se envía a Search Console sin tocar robots.txt.
import { rssSitemapEnabled, rssSitemapPath, sectionSitemapEntries, tagSitemapEntries, authorSitemapEntries } from '../rss'
import { noteActivityAt } from '../../features/contenidos/liveblog'
import { siteBase, sitemapIndexXml } from '../seo'
import { siteData, siteSettings } from '../siteData.server'

export async function loader() {
  const site = await siteData()
  const settings = siteSettings()
  const entries = [
    { path: '/sitemaps/sitio.xml', lastmod: site.generatedAt },
    ...(rssSitemapEnabled(settings, 'main')
      ? [
          {
            path: rssSitemapPath('main'),
            lastmod: site.notes
              .map((note) => noteActivityAt(note))
              .filter(Boolean)
              .reduce<string | undefined>((latest, value) => (!latest || Date.parse(value) > Date.parse(latest) ? value : latest), undefined),
          },
        ]
      : []),
    ...(rssSitemapEnabled(settings, 'sections') && sectionSitemapEntries(site).length > 0 ? [{ path: rssSitemapPath('sections') }] : []),
    ...(rssSitemapEnabled(settings, 'tags') && tagSitemapEntries(site).length > 0 ? [{ path: rssSitemapPath('tags') }] : []),
    ...(rssSitemapEnabled(settings, 'authors') && authorSitemapEntries(site).length > 0 ? [{ path: rssSitemapPath('authors') }] : []),
  ]
  return new Response(sitemapIndexXml(siteBase(settings), entries), { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' } })
}
