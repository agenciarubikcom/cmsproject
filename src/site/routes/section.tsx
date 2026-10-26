// `/seccion/<categoría>`: la página de una sección con su plantilla (ADR 0026). 404 si no existe o está inactiva.
import { data, useParams, type LoaderFunctionArgs, type MetaFunction } from 'react-router'
import { sectionHref } from '../../features/general/site/surface'
import { SectionView } from '../pages'
import { pageMeta } from '../seo'
import { siteData, siteSettings } from '../siteData.server'

export async function loader({ params }: LoaderFunctionArgs) {
  const site = await siteData()
  const category = site.categories.find((c) => c.slug === params.slug && c.active)
  if (!category) throw data(null, { status: 404 })
  return { meta: pageMeta(siteSettings(), { title: category.seoTitle || category.name, description: category.seoDescription || category.description, path: sectionHref(category) }) }
}

export const meta: MetaFunction<typeof loader> = ({ data: d }) => d?.meta ?? []

export default function SectionRoute() {
  const { slug = '' } = useParams()
  return <SectionView slug={slug} />
}
