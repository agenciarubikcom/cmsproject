// Planes y suscripciones del sitio (spec de usuarios, paywall y suscripciones, §6 y §9): la página
// pública muestra el catálogo y desde ahí se contrata; la cuenta muestra la suscripción del lector, y la
// pantalla del pago simulado (§7.2) permite aprobar o rechazar. Se renderizan en el servidor, como el
// resto de las páginas públicas.
import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createDefaultSettings } from '../../src/features/general/defaults'
import { formatPrice, type PublicPlan } from '../../src/features/suscripciones/model'
import { createDemoTaxonomy } from '../../src/features/taxonomy/demo'
import type { PublicSiteData } from '../../src/lib/publicSite'

const tax = createDemoTaxonomy()
const site: PublicSiteData = { generatedAt: '', notes: [], users: [], categories: tax.categories, tags: tax.tags, media: [], docs: {} }

const plan: PublicPlan = {
  id: 'plan-mensual',
  slug: 'mensual',
  name: 'Mensual',
  description: 'Acceso completo al sitio.',
  price: 990,
  currency: 'USD',
  billingInterval: 'month',
  billingIntervalCount: 1,
  benefits: ['Todas las notas', 'Coberturas en vivo'],
}

describe('planes y suscripciones del sitio', () => {
  let render: (node: ReactNode) => string
  let planes: typeof import('../../src/site/suscripcionViews')
  let cuenta: typeof import('../../src/site/cuentaViews')

  beforeAll(async () => {
    vi.stubEnv('VITE_STORAGE', 'public')
    vi.resetModules()
    const providers = await import('../../src/site/SiteProviders')
    planes = await import('../../src/site/suscripcionViews')
    cuenta = await import('../../src/site/cuentaViews')
    render = (node) =>
      renderToString(
        <MemoryRouter>
          <providers.SiteProviders site={site}>{node}</providers.SiteProviders>
        </MemoryRouter>,
      )
  }, 60_000) // Carga los stores del sitio: con todas las pruebas en paralelo, puede pasar de 5 s.

  afterAll(() => vi.unstubAllEnvs())

  it('la página de planes muestra precio, frecuencia, beneficios y el botón para contratar', () => {
    const html = render(<planes.PlansView plans={[plan]} cancelled={false} />)
    expect(html).toContain('data-testid="site-plans"')
    expect(html).toContain('data-testid="plan-card-mensual"')
    expect(html).toContain(formatPrice(plan.price, plan.currency))
    expect(html).toContain('por mes')
    for (const benefit of plan.benefits) expect(html).toContain(benefit)
    expect(html).toContain('data-testid="plan-start-mensual"')
    expect(html).not.toContain('data-testid="plans-cancelled"')
  })

  it('avisa cuando el pago no se completó y cuando todavía no hay planes', () => {
    const cancelado = render(<planes.PlansView plans={[plan]} cancelled />)
    expect(cancelado).toContain('data-testid="plans-cancelled"')
    const vacío = render(<planes.PlansView plans={[]} cancelled={false} />)
    expect(vacío).toContain('data-testid="plans-empty"')
    expect(vacío).not.toContain('data-testid="plan-start-mensual"')
  })

  it('Mi suscripción arranca esperando al servidor y enlaza a los planes', () => {
    const html = render(<cuenta.MySubscriptionView />)
    expect(html).toContain('data-testid="cuenta-working"')
    // El estado lo resuelve el servidor con `/api/readers/subscription`: el HTML no adelanta ningún dato.
    expect(html).not.toContain('data-testid="suscripcion-status"')
  })

  it('el pago simulado ofrece aprobar o rechazar, y avisa si falta la referencia', () => {
    const html = render(<cuenta.SimulatedPaymentView reference="sub-1" />)
    expect(html).toContain('data-testid="pago-approve"')
    expect(html).toContain('data-testid="pago-decline"')
    const sinRef = render(<cuenta.SimulatedPaymentView reference="" />)
    expect(sinRef).not.toContain('data-testid="pago-approve"')
    expect(sinRef).toContain('href="/suscripcion"')
  })

  it('los planes se indexan; la suscripción del lector y el pago simulado, no', async () => {
    vi.doMock('../../src/site/siteData.server', () => ({ siteData: async () => site, siteSettings: () => createDefaultSettings() }))
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ plans: [plan] }), { headers: { 'Content-Type': 'application/json' } }))
    const catalogo = await import('../../src/site/routes/suscripcion')
    const conPlanes = await catalogo.loader({ request: new Request('http://localhost:5175/suscripcion') } as never)
    expect(conPlanes.plans).toEqual([plan])
    expect(conPlanes.meta).not.toContainEqual({ name: 'robots', content: 'noindex' })
    vi.unstubAllGlobals()

    const mia = await import('../../src/site/routes/cuenta.suscripcion')
    expect((await mia.loader()).meta).toContainEqual({ name: 'robots', content: 'noindex' })
    const pago = await import('../../src/site/routes/cuenta.pago')
    const conRef = await pago.loader({ request: new Request('http://localhost:5175/cuenta/pago?ref=sub-1') } as never)
    expect(conRef.reference).toBe('sub-1')
    expect(conRef.meta).toContainEqual({ name: 'robots', content: 'noindex' })
    vi.doUnmock('../../src/site/siteData.server')
  })
})
