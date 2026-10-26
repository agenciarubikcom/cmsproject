// `/autor/<slug>`: las noticias publicadas de una firma (ADR 0030). Solo firmas de noticias publicadas
// (la API pública no entrega otras) y sin mail ni datos de acceso (`publicAuthor`). 404 si no existe.
import { data, useLoaderData, useParams, type LoaderFunctionArgs, type MetaFunction } from 'react-router'
import { authorHref, authorSlug } from '../../features/general/site/surface'
import { notesForAuthor, paginate, pageParam } from '../listings'
import { AuthorView } from '../listingViews'
import { pageMeta } from '../seo'
import { siteData, siteSettings } from '../siteData.server'

export async function loader({ params, request }: LoaderFunctionArgs) {
  const site = await siteData()
  const author = site.users.find((u) => authorSlug(u, site.users) === params.slug)
  const notes = author ? notesForAuthor(site.notes, author.id) : []
  const page = pageParam(request.url)
  if (!author || notes.length === 0 || page > paginate(notes, page).pages) throw data(null, { status: 404 })
  const base = authorHref(author, site.users)
  return { page, meta: pageMeta(siteSettings(), { title: page > 1 ? `${author.name} (página ${page})` : author.name, description: author.bio || `Noticias de ${author.name}.`, path: page > 1 ? `${base}?pagina=${page}` : base }) }
}

export const meta: MetaFunction<typeof loader> = ({ data: d }) => d?.meta ?? []

export default function AuthorRoute() {
  const { slug = '' } = useParams()
  const { page } = useLoaderData<typeof loader>()
  return <AuthorView slug={slug} page={page} />
}
