// `/cuenta`: la cuenta del lector (§4). No se indexa ni se guarda en caché: son datos de la persona.
import type { HeadersFunction, MetaFunction } from 'react-router'
import { AccountView } from '../cuentaViews'
import { pageMeta } from '../seo'
import { siteData, siteSettings } from '../siteData.server'

export async function loader() {
  await siteData()
  return { meta: pageMeta(siteSettings(), { title: 'Mi cuenta', path: '/cuenta', noindex: true }) }
}

export const headers: HeadersFunction = () => ({ 'Cache-Control': 'no-store' })

export const meta: MetaFunction<typeof loader> = ({ data: d }) => d?.meta ?? []

export default function CuentaRoute() {
  return <AccountView />
}
