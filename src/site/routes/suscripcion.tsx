// `/suscripcion`: los planes que se pueden contratar (§6). Es una página pública: se indexa, y por eso
// el estado de vuelta de un pago cancelado (`?estado=cancelado`) no cambia la canónica.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from 'react-router'
import type { PublicPlan } from '../../features/suscripciones/model'
import { pageMeta } from '../seo'
import { siteData, siteSettings } from '../siteData.server'
import { PlansView } from '../suscripcionViews'

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
const API_URL = env.API_URL ?? 'http://127.0.0.1:3001'

/** El catálogo público lo arma la API: solo los planes activos y sin datos internos del proveedor (§6). */
async function fetchPlans(): Promise<PublicPlan[]> {
  const res = await fetch(`${API_URL}/api/public/plans`, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`La API respondió ${res.status}`)
  return ((await res.json()) as { plans: PublicPlan[] }).plans
}

export async function loader({ request }: LoaderFunctionArgs) {
  await siteData()
  const cancelled = new URL(request.url).searchParams.get('estado') === 'cancelado'
  const plans = await fetchPlans()
  return { plans, cancelled, meta: pageMeta(siteSettings(), { title: 'Suscripciones', path: '/suscripcion' }) }
}

export const meta: MetaFunction<typeof loader> = ({ data: d }) => d?.meta ?? []

export default function SuscripcionRoute() {
  const { plans, cancelled } = useLoaderData<typeof loader>()
  return <PlansView plans={plans} cancelled={cancelled} />
}
