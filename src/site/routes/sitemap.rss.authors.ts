import { authorSitemapEntries, rssSitemapEnabled, rssSitemapPath } from '../rss'
import { siteBase, sitemapIndexXml } from '../seo'
import { siteData, siteSettings } from '../siteData.server'
import { notFound, XML_HEADERS } from './rss.shared'

export async function loader() {
  const site = await siteData()
  const settings = siteSettings()
  if (!rssSitemapEnabled(settings, 'authors')) notFound()
  const entries = authorSitemapEntries(site)
  if (entries.length === 0) notFound()
  return new Response(sitemapIndexXml(siteBase(settings), entries.map((entry) => ({ path: rssSitemapPath('authors', entry.slug), lastmod: entry.lastmod }))), { headers: XML_HEADERS })
}
