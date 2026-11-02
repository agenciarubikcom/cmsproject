import { mainFeedMeta, rssEnabled, rssXml } from '../rss'
import { siteBase } from '../seo'
import { siteData, siteSettings } from '../siteData.server'
import { notFound, XML_HEADERS } from './rss.shared'

export async function loader() {
  const site = await siteData()
  const settings = siteSettings()
  if (!rssEnabled(settings, 'main')) notFound()
  return new Response(rssXml(siteBase(settings), settings, site, mainFeedMeta(settings, site)), { headers: XML_HEADERS })
}
