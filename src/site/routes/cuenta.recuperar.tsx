// `/cuenta/recuperar` (pedir el enlace) y `/cuenta/recuperar?token=` (elegir la contraseña nueva, §4.3).
// El token no se incluye en la canónica ni se guarda en caché: se usa una sola vez y vence.
import { useLoaderData, type HeadersFunction, type LoaderFunctionArgs, type MetaFunction } from 'react-router'
import { RecoverView } from '../cuentaViews'
import { pageMeta } from '../seo'
import { siteData, siteSettings } from '../siteData.server'

export async function loader({ request }: LoaderFunctionArgs) {
  await siteData()
  const token = new URL(request.url).searchParams.get('token') ?? ''
  return { token, meta: pageMeta(siteSettings(), { title: 'Recuperar tu contraseña', path: '/cuenta/recuperar', noindex: true }) }
}

export const headers: HeadersFunction = () => ({ 'Cache-Control': 'no-store' })

export const meta: MetaFunction<typeof loader> = ({ data: d }) => d?.meta ?? []

export default function CuentaRecuperarRoute() {
  const { token } = useLoaderData<typeof loader>()
  return <RecoverView token={token} />
}
