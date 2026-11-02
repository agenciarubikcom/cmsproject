// `/cuenta/pago?ref=`: la pantalla del pago simulado (§7.2). Solo existe mientras no haya credenciales
// del medio de pago real; la referencia es la suscripción local que hay que resolver. No se indexa.
import { useLoaderData, type HeadersFunction, type LoaderFunctionArgs, type MetaFunction } from 'react-router'
import { SimulatedPaymentView } from '../cuentaViews'
import { pageMeta } from '../seo'
import { siteData, siteSettings } from '../siteData.server'

export async function loader({ request }: LoaderFunctionArgs) {
  await siteData()
  const reference = new URL(request.url).searchParams.get('ref') ?? ''
  return { reference, meta: pageMeta(siteSettings(), { title: 'Pago simulado', path: '/cuenta/pago', noindex: true }) }
}

export const headers: HeadersFunction = () => ({ 'Cache-Control': 'no-store' })

export const meta: MetaFunction<typeof loader> = ({ data: d }) => d?.meta ?? []

export default function CuentaPagoRoute() {
  const { reference } = useLoaderData<typeof loader>()
  return <SimulatedPaymentView reference={reference} />
}
