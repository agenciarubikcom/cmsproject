// `/<sección>/<slug>`: una noticia publicada (ADR 0026). Si la sección de la dirección no es la de la
// nota (cambió de sección) o es una dirección de la versión anterior (`/nota/<slug>`), redirige con 301
// a la actual. 404 si no existe o no está publicada.
import { data, redirect, useLoaderData, useParams, type LoaderFunctionArgs, type MetaFunction } from 'react-router'
import { isRestricted } from '../../features/contenidos/paywall'
import { notePath } from '../../features/general/site/surface'
import { NoteView } from '../pages'
import { noteMeta } from '../seo'
import { fetchNoteContent, siteData, siteSettings } from '../siteData.server'

export async function loader({ params, request }: LoaderFunctionArgs) {
  const site = await siteData()
  const note = site.notes.find((n) => n.slug === params.slug)
  if (!note) throw data(null, { status: 404 })
  const canonical = notePath(note, site.categories)
  // Con los parámetros, no con request.url: al navegar en el navegador el pedido es `<ruta>.data`, y
  // compararlo con la canónica redirigiría a la misma nota una y otra vez.
  const requested = params.section ? `/${params.section}/${params.slug}` : `/nota/${params.slug}`
  if (requested !== canonical) throw redirect(canonical, 301)
  // El cuerpo (completo o su vista previa) sale del paywall de la API, con la cookie del lector (§8.4).
  const content = await fetchNoteContent(note.slug, request.headers.get('cookie'))
  return { slug: note.slug, content, meta: noteMeta(siteSettings(), { note, categories: site.categories, users: site.users, media: site.media, restricted: isRestricted(note) }) }
}

export const meta: MetaFunction<typeof loader> = ({ data: d }) => d?.meta ?? []

export default function NoteRoute() {
  const { slug = '' } = useParams()
  const data = useLoaderData<typeof loader>()
  return <NoteView slug={slug} content={data?.content} />
}
