import type { LoaderFunctionArgs } from 'react-router'
import { namedFeedSitemapEntries, rssSitemapEnabled, sectionFeed } from '../rss'
import { siteBase, sitemapXml } from '../seo'
import { siteData, siteSettings } from '../siteData.server'
import { notFound, XML_HEADERS } from './rss.shared'

export async function loader({ params }: LoaderFunctionArgs) {
  const site = await siteData()
  const settings = siteSettings()
  if (!rssSitemapEnabled(settings, 'sections')) notFound()
  const feed = sectionFeed(site, params.slug ?? '')
  if (!feed) notFound()
  return new Response(sitemapXml(siteBase(settings), namedFeedSitemapEntries(feed.notes, site)), { headers: XML_HEADERS })
}
