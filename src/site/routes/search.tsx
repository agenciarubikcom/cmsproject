// `/buscar?q=`: búsqueda en las noticias publicadas (ADR 0030). Corre en el servidor, con el cuerpo de
// cada nota (que no viaja al navegador), y devuelve solo los ids en orden. No se indexa.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from 'react-router'
import { searchHref } from '../../features/general/site/surface'
import { MAX_QUERY, pageParam, searchNotes } from '../listings'
import { SearchView } from '../listingViews'
import { pageMeta } from '../seo'
import { siteData, siteSettings } from '../siteData.server'

export async function loader({ request }: LoaderFunctionArgs) {
  const site = await siteData()
  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, MAX_QUERY)
  const category = new Map(site.categories.map((c) => [c.id, c.name]))
  const tag = new Map(site.tags.map((t) => [t.id, t.name]))
  const author = new Map(site.users.map((u) => [u.id, u.name]))
  const ids = searchNotes(site.notes, q, { category: (id) => category.get(id) ?? '', tags: (ids) => ids.map((id) => tag.get(id) ?? ''), author: (id) => author.get(id) ?? '' })
  return { q, ids, page: pageParam(request.url), meta: pageMeta(siteSettings(), { title: q ? `Búsqueda: ${q}` : 'Buscar', path: q ? searchHref(q) : '/buscar', noindex: true }) }
}

export const meta: MetaFunction<typeof loader> = ({ data: d }) => d?.meta ?? []

export default function SearchRoute() {
  const { q, ids, page } = useLoaderData<typeof loader>()
  return <SearchView q={q} ids={ids} page={page} />
}
