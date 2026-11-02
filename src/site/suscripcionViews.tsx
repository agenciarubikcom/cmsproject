// Página pública de planes (spec de usuarios, paywall y suscripciones, §6): el catálogo que puede ver
// cualquier visitante y desde donde se contrata. Se dibuja en el servidor con los planes que trae la
// ruta, y el botón de contratar habla con la API por el mismo origen (el servidor del sitio reenvía
// `/api/readers/*`, así la cookie de sesión del lector es HttpOnly).
// Contratar exige sesión: sin ella se manda al ingreso. Volver de la aprobación NO activa nada (§7.3).
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { SiteFooter } from '../features/general/site/SiteChrome'
import { useSettings } from '../features/general/settingsStoreContext'
import { SiteMenuHeader } from '../features/menus/SiteMenuHeader'
import { billingLabel, formatPrice, type PublicPlan } from '../features/suscripciones/model'
import { api } from '../lib/api'
import { SiteFrame } from './pages'

export function PlansView({ plans, cancelled }: { plans: PublicPlan[]; cancelled: boolean }) {
  const { saved: settings } = useSettings()
  const navigate = useNavigate()
  const [busy, setBusy] = useState('')
  const [alert, setAlert] = useState('')

  async function start(planId: string) {
    setBusy(planId)
    setAlert('')
    try {
      const r = await api<{ approvalUrl: string }>('POST', '/api/readers/subscription', { planId })
      if (r.ok) {
        // A la aprobación del proveedor (o al pago simulado, en desarrollo). Volver de ahí no concede
        // acceso: eso pasa cuando llega y se verifica la confirmación del proveedor (§7.3).
        window.location.assign(r.data.approvalUrl)
        return
      }
      if (r.status === 401) {
        void navigate('/cuenta/entrar')
        return
      }
      setAlert(r.error)
    } catch {
      setAlert('No pudimos conectarnos. Probá de nuevo en un momento.')
    }
    setBusy('')
  }

  return (
    <SiteFrame>
      <SiteMenuHeader pageType="pagina" settings={settings} />
      <main className="py-8" style={{ paddingInline: 'var(--site-margin)' }} data-testid="site-plans">
        <header className="mb-6 max-w-prose border-b-2 border-site-text pb-4">
          <p className="font-site-meta text-xs font-bold tracking-wider text-site-accent uppercase">Suscripciones</p>
          <h1 className="font-site-heading text-3xl font-bold text-site-text">Sumate al sitio</h1>
          <p className="mt-2 font-site-summary text-site-text-secondary">Elegí un plan y seguí las coberturas completas. Podés darte de baja cuando quieras.</p>
        </header>

        {cancelled && (
          <p className="mb-6 max-w-prose rounded border border-site-border px-3 py-2 font-site-summary text-sm text-site-text-secondary" data-testid="plans-cancelled">
            No se completó el pago. Podés intentarlo de nuevo cuando quieras.
          </p>
        )}

        {plans.length === 0 ? (
          <p className="font-site-summary text-site-text-secondary" data-testid="plans-empty">
            Todavía no hay planes disponibles. Volvé a mirar en unos días.
          </p>
        ) : (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <li key={plan.id} className="flex flex-col rounded border border-site-border bg-site-card p-5" data-testid={`plan-card-${plan.slug}`}>
                <h2 className="font-site-heading text-xl font-bold text-site-text">{plan.name}</h2>
                <p className="mt-3 font-site-heading text-2xl font-bold text-site-text">{formatPrice(plan.price, plan.currency)}</p>
                <p className="font-site-meta text-xs font-semibold tracking-wide text-site-text-secondary uppercase">{billingLabel(plan)}</p>
                {plan.description && <p className="mt-3 font-site-summary text-sm text-site-text-secondary">{plan.description}</p>}
                {plan.benefits.length > 0 && (
                  <ul className="mt-4 flex-1 list-disc space-y-1 pl-5 font-site-summary text-sm text-site-text">
                    {plan.benefits.map((benefit) => (
                      <li key={benefit}>{benefit}</li>
                    ))}
                  </ul>
                )}
                <button
                  type="button"
                  onClick={() => void start(plan.id)}
                  disabled={busy !== ''}
                  className="mt-5 cursor-pointer rounded bg-site-primary px-4 py-2 font-site-meta text-sm font-semibold text-site-bg disabled:opacity-60"
                  data-testid={`plan-start-${plan.slug}`}
                >
                  {busy === plan.id ? 'Un momento…' : 'Suscribirme'}
                </button>
              </li>
            ))}
          </ul>
        )}

        {alert && (
          <p role="alert" className="mt-6 max-w-prose rounded border border-site-error px-3 py-2 font-site-summary text-sm text-site-error" data-testid="plans-alert">
            {alert}
          </p>
        )}
      </main>
      <SiteFooter settings={settings} />
    </SiteFrame>
  )
}
