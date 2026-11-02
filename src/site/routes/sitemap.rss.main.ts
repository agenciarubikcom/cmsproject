import { mainFeedSitemapEntries, rssSitemapEnabled } from '../rss'
import { siteBase, sitemapXml } from '../seo'
import { siteData, siteSettings } from '../siteData.server'
import { notFound, XML_HEADERS } from './rss.shared'

export async function loader() {
  const site = await siteData()
  const settings = siteSettings()
  if (!rssSitemapEnabled(settings, 'main')) notFound()
  return new Response(sitemapXml(siteBase(settings), mainFeedSitemapEntries(site)), { headers: XML_HEADERS })
}
