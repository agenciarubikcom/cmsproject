// `/autor/<slug>`: las noticias publicadas de una firma, con su plantilla de Diseño de secciones (ADR 0030
// y 0035). Solo firmas de noticias publicadas (la API pública no entrega otras) y sin mail ni datos de
// acceso (`publicAuthor`). 404 si no existe o no tiene noticias.
import { data, useParams, type LoaderFunctionArgs, type MetaFunction } from 'react-router'
import { authorHref, authorSlug } from '../../features/general/site/surface'
import { notesForAuthor } from '../listings'
import { AuthorView } from '../listingViews'
import { pageMeta } from '../seo'
import { siteData, siteSettings } from '../siteData.server'

export async function loader({ params }: LoaderFunctionArgs) {
  const site = await siteData()
  const author = site.users.find((u) => authorSlug(u, site.users) === params.slug)
  if (!author || notesForAuthor(site.notes, author.id).length === 0) throw data(null, { status: 404 })
  return { meta: pageMeta(siteSettings(), { title: author.name, description: author.bio || `Noticias de ${author.name}.`, path: authorHref(author, site.users) }) }
}

export const meta: MetaFunction<typeof loader> = ({ data: d }) => d?.meta ?? []

export default function AuthorRoute() {
  const { slug = '' } = useParams()
  return <AuthorView slug={slug} />
}
