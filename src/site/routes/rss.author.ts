import type { LoaderFunctionArgs } from 'react-router'
import { authorFeedMeta, rssEnabled, rssXml } from '../rss'
import { siteBase } from '../seo'
import { siteData, siteSettings } from '../siteData.server'
import { notFound, XML_HEADERS } from './rss.shared'

export async function loader({ params }: LoaderFunctionArgs) {
  const site = await siteData()
  const settings = siteSettings()
  if (!rssEnabled(settings, 'authors')) notFound()
  const feed = authorFeedMeta(settings, site, params.slug ?? '')
  if (!feed) notFound()
  return new Response(rssXml(siteBase(settings), settings, site, feed), { headers: XML_HEADERS })
}
