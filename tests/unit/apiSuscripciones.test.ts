// Planes, suscripciones y pagos (spec de usuarios, paywall y suscripciones, etapa 2) contra un
// PostgreSQL de verdad (PGlite, dentro del proceso). Cubre los criterios de aceptación de
// suscripciones y pagos (§16): el catálogo, el alta, la activación por webhook verificado, la
// idempotencia, el cobro fallido con gracia, la cancelación y los controles de permiso.
// El pago es el simulado: nunca se sale a la red (§7.2).
import { randomBytes } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as susRepo from '../../server/suscripciones/repo'
import { subscriptionGrantsAccess } from '../../src/features/suscripciones/model'
import type { SubscriptionPlan } from '../../src/features/suscripciones/types'
import { DEMO_TENANT } from '../../src/lib/tenant'
import { startTestApi } from '../helpers/apiApp'

const SITE = 'http://localhost:5175'
const COOKIE = 'reader_session'
const pass = () => `Prueba${randomBytes(6).toString('hex')}9`

export const planBody = (over: Record<string, unknown> = {}) => ({
  name: 'Socio digital',
  slug: `socio-${randomBytes(3).toString('hex')}`,
  description: 'Acceso completo al sitio',
  price: 990,
  currency: 'USD',
  billingInterval: 'month',
  billingIntervalCount: 1,
  benefits: ['Sin límite de notas', 'Archivo completo'],
  providerPlanId: 'P-DEMO-1',
  isActive: true,
  sortOrder: 1,
  ...over,
})

describe('API: planes, suscripciones y pagos', () => {
  let t: Awaited<ReturnType<typeof startTestApi>>
  let owner = ''
  let redactor = ''
  let plan: SubscriptionPlan
  let reader = ''
  let subscriptionId = ''

  beforeAll(async () => {
    t = await startTestApi()
    owner = await t.ownerSession()
    redactor = await t.sessionFor(owner, 'usr-martin-ocampo', 'martin.ocampo@demo.example')
  }, 60_000)

  afterAll(async () => t?.close())

  /** Alta + confirmación del mail: devuelve la cookie de sesión del lector. */
  async function nuevoLector(): Promise<string> {
    const email = `socio-${randomBytes(4).toString('hex')}@ejemplo.com`
    const password = pass()
    const body = { firstName: 'Ana', lastName: 'Pérez', email, password, passwordConfirm: password, acceptTerms: true, acceptPrivacy: true, marketingConsent: false }
    expect((await t.req('POST', '/api/readers/register', { body })).statusCode).toBe(200)
    const messages = (await t.req('GET', '/api/dev/mailbox')).json().messages as { to: string; purpose: string; link: string }[]
    const sent = messages.find((m) => m.to === email && m.purpose === 'verify_email')!
    const token = new URL(sent.link).searchParams.get('token') ?? ''
    const res = await t.req('POST', '/api/readers/verify-email', { body: { token } })
    const c = res.cookies.find((x) => x.name === COOKIE)
    return c ? `${COOKIE}=${c.value}` : ''
  }

  /** Manda un evento al webhook, tal como lo haría el proveedor. */
  const webhook = (event: unknown) =>
    t.app.inject({ method: 'POST', url: '/api/webhooks/paypal', payload: JSON.stringify(event), headers: { 'content-type': 'application/json' } })

  it('el catálogo público muestra solo los planes activos y sin datos internos', async () => {
    const alta = await t.req('POST', '/api/subscriptions/plans', { cookie: owner, body: planBody() })
    expect(alta.statusCode).toBe(200)
    plan = alta.json().plan as SubscriptionPlan

    const oculto = await t.req('POST', '/api/subscriptions/plans', { cookie: owner, body: planBody({ name: 'Plan viejo', isActive: false }) })
    expect(oculto.statusCode).toBe(200)

    const res = await t.req('GET', '/api/public/plans')
    expect(res.statusCode).toBe(200)
    const plans = res.json().plans as { slug: string }[]
    expect(plans.some((p) => p.slug === plan.slug)).toBe(true)
    expect(plans.some((p) => p.slug === oculto.json().plan.slug)).toBe(false)
    // Del plan no se filtra el identificador del proveedor ni la fecha de edición interna.
    expect(JSON.stringify(res.json())).not.toContain('providerPlanId')
    expect(JSON.stringify(res.json())).not.toContain('P-DEMO-1')
  })

  it('los planes se administran solo con permiso y se validan', async () => {
    expect((await t.req('POST', '/api/subscriptions/plans', { body: planBody() })).statusCode).toBe(401)
    expect((await t.req('POST', '/api/subscriptions/plans', { cookie: redactor, body: planBody() })).statusCode).toBe(403)
    expect((await t.req('GET', '/api/subscriptions', { cookie: redactor })).statusCode).toBe(403)

    const malo = await t.req('POST', '/api/subscriptions/plans', { cookie: owner, body: { name: '', slug: 'Mayúsculas', price: 0, currency: 'xx', billingIntervalCount: 0 } })
    expect(malo.statusCode).toBe(422)
    expect(malo.json().errors).toMatchObject({ name: expect.any(String), slug: expect.any(String), price: expect.any(String), currency: expect.any(String), billingIntervalCount: expect.any(String) })

    // La dirección es única por medio.
    expect((await t.req('POST', '/api/subscriptions/plans', { cookie: owner, body: planBody({ slug: plan.slug }) })).statusCode).toBe(422)

    // Un plan sin uso se puede borrar.
    const suelto = (await t.req('POST', '/api/subscriptions/plans', { cookie: owner, body: planBody() })).json().plan as SubscriptionPlan
    expect((await t.req('DELETE', `/api/subscriptions/plans/${suelto.id}`, { cookie: owner })).statusCode).toBe(200)
    expect(await susRepo.findPlan(t.db, DEMO_TENANT.id, suelto.id)).toBeNull()
  })

  it('contratar abre el pago y deja la suscripción pendiente', async () => {
    reader = await nuevoLector()
    expect((await t.req('POST', '/api/readers/subscription', { body: { planId: plan.id } })).statusCode).toBe(401)

    const res = await t.req('POST', '/api/readers/subscription', { cookie: reader, body: { planId: plan.id } })
    expect(res.statusCode).toBe(200)
    // El navegador va a la pantalla de pago y vuelve con la referencia local, no con datos del proveedor.
    const approvalUrl = new URL(res.json().approvalUrl as string)
    expect(approvalUrl.origin + approvalUrl.pathname).toBe(`${SITE}/cuenta/pago`)
    subscriptionId = approvalUrl.searchParams.get('ref') ?? ''
    expect(subscriptionId).not.toBe('')

    const mine = await t.req('GET', '/api/readers/subscription', { cookie: reader })
    expect(mine.statusCode).toBe(200)
    expect(mine.json().subscription).toMatchObject({ id: subscriptionId, status: 'pending', cancelAtPeriodEnd: false })
    // Todavía no hay acceso: el pago no está confirmado.
    expect(subscriptionGrantsAccess(mine.json().subscription, new Date().toISOString(), 3)).toBe(false)
  })

  it('la vuelta del navegador no activa nada: el acceso lo concede el webhook verificado', async () => {
    const sub = await susRepo.findSubscription(t.db, DEMO_TENANT.id, subscriptionId)
    expect(sub?.status).toBe('pending')

    // Otro lector no puede resolver una suscripción ajena desde el simulador.
    const ajeno = await nuevoLector()
    expect((await t.req('POST', '/api/readers/subscription/simulado', { cookie: ajeno, body: { reference: subscriptionId, decision: 'aprobar' } })).statusCode).toBe(404)

    expect((await t.req('POST', '/api/readers/subscription/simulado', { cookie: reader, body: { reference: subscriptionId, decision: 'aprobar' } })).statusCode).toBe(200)

    const mine = await t.req('GET', '/api/readers/subscription', { cookie: reader }).then((r) => r.json().subscription)
    expect(mine.status).toBe('active')
    expect(Date.parse(mine.currentPeriodEnd)).toBeGreaterThan(Date.parse(mine.currentPeriodStart))
    expect(subscriptionGrantsAccess(mine, new Date().toISOString(), 3)).toBe(true)

    const ev = await t.req('GET', '/api/subscriptions/webhooks', { cookie: owner })
    expect(ev.json().stats.processed).toBe(2)
  })

  it('con una suscripción en curso no se abre otra', async () => {
    const res = await t.req('POST', '/api/readers/subscription', { cookie: reader, body: { planId: plan.id } })
    expect(res.statusCode).toBe(409)
    expect(res.json().error).toBeTruthy()
  })

  it('un webhook repetido no se aplica dos veces ni duplica el movimiento', async () => {
    const sub = (await susRepo.findSubscription(t.db, DEMO_TENANT.id, subscriptionId))!
    const event = {
      id: 'WH-DUP-1',
      event_type: 'PAYMENT.SALE.COMPLETED',
      create_time: new Date().toISOString(),
      resource_type: 'sale',
      resource: { id: 'SALE-DUP-1', billing_agreement_id: sub.providerSubscriptionId, amount: { total: '9.90', currency: 'USD' } },
    }
    expect((await webhook(event)).statusCode).toBe(200)
    expect((await webhook(event)).statusCode).toBe(200)

    const pagos = await t.req('GET', '/api/subscriptions/payments', { cookie: owner })
    const slug = pagos.json().payments.filter((p: { providerEventId: string }) => p.providerEventId === 'WH-DUP-1')
    expect(slug).toHaveLength(1)
    expect(slug[0]).toMatchObject({ amount: 990, currency: 'USD', status: 'completed', readerEmail: expect.stringContaining('@') })
  })

  it('un cobro fallido deja la suscripción con pago pendiente y una gracia acotada', async () => {
    const sub = (await susRepo.findSubscription(t.db, DEMO_TENANT.id, subscriptionId))!
    const event = {
      id: 'WH-FAIL-1',
      event_type: 'BILLING.SUBSCRIPTION.PAYMENT.FAILED',
      create_time: new Date().toISOString(),
      resource_type: 'subscription',
      resource: { id: sub.providerSubscriptionId, status: 'APPROVAL_PENDING' },
    }
    expect((await webhook(event)).statusCode).toBe(200)

    const mine = await t.req('GET', '/api/readers/subscription', { cookie: reader }).then((r) => r.json().subscription)
    expect(mine.status).toBe('past_due')
    const ahora = new Date().toISOString()
    // Con gracia hay acceso; sin gracia y con el período ya vencido, no.
    expect(subscriptionGrantsAccess(mine, ahora, 3)).toBe(true)
    const vencido = { ...mine, currentPeriodEnd: new Date(Date.parse(ahora) - 86_400_000 * 10).toISOString() }
    expect(subscriptionGrantsAccess(vencido, ahora, 3)).toBe(false)
  })

  it('cancelar conserva el acceso hasta el fin del período ya abonado', async () => {
    const antes = await t.req('GET', '/api/readers/subscription', { cookie: reader }).then((r) => r.json().subscription)
    expect((await t.req('POST', '/api/readers/subscription/cancel', { cookie: reader })).statusCode).toBe(200)

    const despues = await t.req('GET', '/api/readers/subscription', { cookie: reader }).then((r) => r.json().subscription)
    expect(despues.status).toBe('cancelled')
    expect(despues.cancelAtPeriodEnd).toBe(true)
    expect(despues.currentPeriodEnd).toBe(antes.currentPeriodEnd)
    expect(despues.cancelledAt).not.toBe('')
    expect(subscriptionGrantsAccess(despues, new Date().toISOString(), 3)).toBe(true)

    // Cancelar de nuevo no cambia nada.
    expect((await t.req('POST', '/api/readers/subscription/cancel', { cookie: reader })).statusCode).toBe(409)
  })

  it('el evento guardado no lleva datos personales del lector', async () => {
    const guardados = (await t.req('GET', '/api/subscriptions/webhooks', { cookie: owner })).json().events as { payload: unknown }[]
    expect(guardados.length).toBeGreaterThan(0)
    expect(JSON.stringify(guardados)).not.toContain('@ejemplo.com')
  })

  it('el webhook rechaza lo que no se puede verificar y lo que no se entiende', async () => {
    // Sin firma válida: el proveedor real la verifica contra PayPal (§7.4).
    expect((await t.app.inject({ method: 'POST', url: '/api/webhooks/paypal', payload: 'no es json', headers: { 'content-type': 'application/json' } })).statusCode).toBe(400)
    const sinId = await webhook({ event_type: 'BILLING.SUBSCRIPTION.ACTIVATED', resource: { id: 'I-X' } })
    expect(sinId.statusCode).toBe(400)
  })
})
