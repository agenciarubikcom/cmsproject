// `/cuenta/suscripcion`: Mi suscripción (§9). Es la vuelta del medio de pago (§7.3): no se indexa ni se
// guarda en caché, porque muestra datos de la persona y el estado puede haber cambiado.
import type { HeadersFunction, MetaFunction } from 'react-router'
import { MySubscriptionView } from '../cuentaViews'
import { pageMeta } from '../seo'
import { siteData, siteSettings } from '../siteData.server'

export async function loader() {
  await siteData()
  return { meta: pageMeta(siteSettings(), { title: 'Mi suscripción', path: '/cuenta/suscripcion', noindex: true }) }
}

export const headers: HeadersFunction = () => ({ 'Cache-Control': 'no-store' })

export const meta: MetaFunction<typeof loader> = ({ data: d }) => d?.meta ?? []

export default function CuentaSuscripcionRoute() {
  return <MySubscriptionView />
}
