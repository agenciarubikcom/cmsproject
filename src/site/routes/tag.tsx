// `/tag/<slug>`: las noticias publicadas de un tag (ADR 0030). 404 si no existe, está inactivo, no tiene
// noticias o la página pedida no existe.
import { data, useLoaderData, useParams, type LoaderFunctionArgs, type MetaFunction } from 'react-router'
import { tagHref } from '../../features/general/site/surface'
import { notesForTag, paginate, pageParam } from '../listings'
import { TagView } from '../listingViews'
import { pageMeta } from '../seo'
import { siteData, siteSettings } from '../siteData.server'

export async function loader({ params, request }: LoaderFunctionArgs) {
  const site = await siteData()
  const tag = site.tags.find((t) => t.slug === params.slug && t.active)
  const notes = tag ? notesForTag(site.notes, tag.id) : []
  const page = pageParam(request.url)
  if (!tag || notes.length === 0 || page > paginate(notes, page).pages) throw data(null, { status: 404 })
  const path = page > 1 ? `${tagHref(tag)}?pagina=${page}` : tagHref(tag)
  return { page, meta: pageMeta(siteSettings(), { title: page > 1 ? `${tag.name} (página ${page})` : tag.name, description: tag.description || `Noticias sobre ${tag.name}.`, path }) }
}

export const meta: MetaFunction<typeof loader> = ({ data: d }) => d?.meta ?? []

export default function TagRoute() {
  const { slug = '' } = useParams()
  const { page } = useLoaderData<typeof loader>()
  return <TagView slug={slug} page={page} />
}
