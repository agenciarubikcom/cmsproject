// `/` (la Home) y `/<página>`: páginas armadas en Portada (ADR 0026). 404 si no existe.
import { data, useParams, type LoaderFunctionArgs, type MetaFunction } from 'react-router'
import { PortadaView } from '../pages'
import { pageMeta } from '../seo'
import { portadaPages, siteData, siteSettings } from '../siteData.server'

export async function loader({ params }: LoaderFunctionArgs) {
  await siteData()
  const slug = params.slug ?? 'home'
  const page = portadaPages().find((p) => p.slug === slug)
  if (!page) throw data(null, { status: 404 })
  const settings = siteSettings()
  return { slug, meta: pageMeta(settings, { title: slug === 'home' ? '' : page.name, path: slug === 'home' ? '/' : `/${slug}` }) }
}

export const meta: MetaFunction<typeof loader> = ({ data: d }) => d?.meta ?? []

export default function PortadaRoute() {
  const { slug = 'home' } = useParams()
  return <PortadaView slug={slug} />
}
