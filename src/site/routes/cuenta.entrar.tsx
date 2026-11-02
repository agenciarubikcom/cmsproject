// `/cuenta/entrar`: ingreso del lector (§4.2). No se indexa.
import type { HeadersFunction, MetaFunction } from 'react-router'
import { LoginView } from '../cuentaViews'
import { pageMeta } from '../seo'
import { siteData, siteSettings } from '../siteData.server'

export async function loader() {
  await siteData()
  return { meta: pageMeta(siteSettings(), { title: 'Iniciá sesión', path: '/cuenta/entrar', noindex: true }) }
}

export const headers: HeadersFunction = () => ({ 'Cache-Control': 'no-store' })

export const meta: MetaFunction<typeof loader> = ({ data: d }) => d?.meta ?? []

export default function CuentaEntrarRoute() {
  return <LoginView />
}
