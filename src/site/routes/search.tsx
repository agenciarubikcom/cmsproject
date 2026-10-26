// `/buscar?q=`: búsqueda en las noticias publicadas (ADR 0030 y 0032). La hace la API con la búsqueda de
// texto de PostgreSQL en español (la misma que usan los periodistas en el panel, solo con lo publicado)
// y devuelve los ids en orden de relevancia. No se indexa.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from 'react-router'
import { MAX_SEARCH, searchTerms } from '../../features/contenidos/search'
import { searchHref } from '../../features/general/site/surface'
import { pageParam } from '../listings'
import { SearchView } from '../listingViews'
import { pageMeta } from '../seo'
import { siteData, siteSettings } from '../siteData.server'

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
const API_URL = env.API_URL ?? 'http://127.0.0.1:3001'

async function searchIds(q: string): Promise<string[]> {
  if (searchTerms(q).length === 0) return []
  const res = await fetch(`${API_URL}/api/public/search?q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`La API respondió ${res.status}`)
  return ((await res.json()) as { ids: string[] }).ids
}

export async function loader({ request }: LoaderFunctionArgs) {
  await siteData()
  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, MAX_SEARCH)
  const ids = await searchIds(q)
  return { q, ids, page: pageParam(request.url), meta: pageMeta(siteSettings(), { title: q ? `Búsqueda: ${q}` : 'Buscar', path: q ? searchHref(q) : '/buscar', noindex: true }) }
}

export const meta: MetaFunction<typeof loader> = ({ data: d }) => d?.meta ?? []

export default function SearchRoute() {
  const { q, ids, page } = useLoaderData<typeof loader>()
  return <SearchView q={q} ids={ids} page={page} />
}
