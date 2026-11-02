import type { LoaderFunctionArgs } from 'react-router'
import { archiveFeedMeta, rssEnabled, rssXml, type RssScope } from '../rss'
import { siteBase } from '../seo'
import { siteData, siteSettings } from '../siteData.server'
import { notFound, XML_HEADERS } from './rss.shared'

/**
 * Feeds de archivo por mes (`/rss/2026/03.xml`, `/rss/seccion/<sección>/2026/03.xml`, etc.): cada uno
 * publica todas las notas de ese mes en el alcance y encadena con los meses vecinos. El alcance sale de
 * qué parámetro trajo la ruta, que las registra por separado con nombres distintos.
 */
function scopeOf(params: LoaderFunctionArgs['params']): { scope: RssScope; slug?: string } {
  if (params.section) return { scope: 'sections', slug: params.section }
  if (params.tag) return { scope: 'tags', slug: params.tag }
  if (params.author) return { scope: 'authors', slug: params.author }
  return { scope: 'main' }
}

export async function loader({ params }: LoaderFunctionArgs) {
  const site = await siteData()
  const settings = siteSettings()
  const { scope, slug } = scopeOf(params)
  if (!rssEnabled(settings, scope)) notFound()
  const feed = archiveFeedMeta(settings, site, scope, `${params.year ?? ''}-${params.month ?? ''}`, slug)
  if (!feed) notFound()
  return new Response(rssXml(siteBase(settings), settings, site, feed), { headers: XML_HEADERS })
}
