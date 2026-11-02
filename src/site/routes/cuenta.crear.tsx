// `/cuenta/crear`: alta de lector (§4.1). No se indexa.
import type { HeadersFunction, MetaFunction } from 'react-router'
import { RegisterView } from '../cuentaViews'
import { pageMeta } from '../seo'
import { siteData, siteSettings } from '../siteData.server'

export async function loader() {
  await siteData()
  return { meta: pageMeta(siteSettings(), { title: 'Creá tu cuenta', path: '/cuenta/crear', noindex: true }) }
}

export const headers: HeadersFunction = () => ({ 'Cache-Control': 'no-store' })

export const meta: MetaFunction<typeof loader> = ({ data: d }) => d?.meta ?? []

export default function CuentaCrearRoute() {
  return <RegisterView />
}
