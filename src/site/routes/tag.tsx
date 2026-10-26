// `/tag/<slug>`: las noticias publicadas de un tag, con su plantilla de Diseño de secciones (ADR 0030 y
// 0035). 404 si no existe, está inactivo o no tiene noticias.
import { data, useParams, type LoaderFunctionArgs, type MetaFunction } from 'react-router'
import { tagHref } from '../../features/general/site/surface'
import { notesForTag } from '../listings'
import { TagView } from '../listingViews'
import { pageMeta } from '../seo'
import { siteData, siteSettings } from '../siteData.server'

export async function loader({ params }: LoaderFunctionArgs) {
  const site = await siteData()
  const tag = site.tags.find((t) => t.slug === params.slug && t.active)
  if (!tag || notesForTag(site.notes, tag.id).length === 0) throw data(null, { status: 404 })
  return { meta: pageMeta(siteSettings(), { title: tag.name, description: tag.description || `Noticias sobre ${tag.name}.`, path: tagHref(tag) }) }
}

export const meta: MetaFunction<typeof loader> = ({ data: d }) => d?.meta ?? []

export default function TagRoute() {
  const { slug = '' } = useParams()
  return <TagView slug={slug} />
}
