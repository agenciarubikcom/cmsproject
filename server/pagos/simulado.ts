// Proveedor de pago simulado (spec de usuarios, paywall y suscripciones, §7.2): permite recorrer el
// ciclo completo de una suscripción sin credenciales reales de PayPal. Emite notificaciones con la
// MISMA forma que PayPal, así el camino que se prueba en desarrollo es el que va a correr en
// producción: crear → aprobar → webhook verificado → activar.
//
// Vive en memoria (como el buzón de desarrollo): se vacía al reiniciar la API. Nunca se usa con
// credenciales de PayPal configuradas.
import { randomBytes } from 'node:crypto'
import { periodEnd } from '../../src/features/suscripciones/model'
import type { SubscriptionPlan } from '../../src/features/suscripciones/types'
import type { CreateSubscriptionInput, CreatedSubscription, PaymentProvider, ProviderSubscriptionState, WebhookRequest } from './provider'
import { fromProviderEvent } from './events'
import type { ProviderEvent } from './provider'

const iso = (ms: number) => new Date(ms).toISOString()
const id = (prefix: string) => `${prefix}-${randomBytes(9).toString('hex').toUpperCase()}`

interface SimulatedSubscription {
  reference: string
  plan: SubscriptionPlan
  providerSubscriptionId: string
  state: ProviderSubscriptionState
}

/** Dirección local donde se aprueba o rechaza el pago simulado. */
export const SIMULATED_APPROVAL_PATH = '/cuenta/pago'

export class SimulatedProvider implements PaymentProvider {
  readonly id = 'simulado' as const
  readonly label = 'Pago simulado (desarrollo)'
  readonly configured = true
  private readonly byId = new Map<string, SimulatedSubscription>()
  private readonly byReference = new Map<string, SimulatedSubscription>()
  private readonly siteUrl: string

  constructor(siteUrl: string) {
    this.siteUrl = siteUrl
  }

  async createSubscription(input: CreateSubscriptionInput): Promise<CreatedSubscription> {
    const providerSubscriptionId = id('I-SIM')
    const sub: SimulatedSubscription = {
      reference: input.reference,
      plan: input.plan,
      providerSubscriptionId,
      state: { status: 'pending', currentPeriodStart: '', currentPeriodEnd: '', cancelAtPeriodEnd: false },
    }
    this.byId.set(providerSubscriptionId, sub)
    this.byReference.set(input.reference, sub)
    // La vuelta trae nuestra referencia, no la del proveedor: la dirección de aprobación es del sitio.
    return { providerSubscriptionId, approvalUrl: `${this.siteUrl}${SIMULATED_APPROVAL_PATH}?ref=${encodeURIComponent(input.reference)}` }
  }

  async getSubscription(providerSubscriptionId: string): Promise<ProviderSubscriptionState | null> {
    return this.byId.get(providerSubscriptionId)?.state ?? null
  }

  async cancelSubscription(providerSubscriptionId: string, atPeriodEnd: boolean): Promise<void> {
    const sub = this.byId.get(providerSubscriptionId)
    if (!sub) return
    sub.state = { ...sub.state, status: atPeriodEnd ? 'cancelled' : 'expired', cancelAtPeriodEnd: atPeriodEnd }
  }

  /** Sin firma real que valides: el simulador no sale de esta máquina. */
  async verifyWebhook(_request: WebhookRequest): Promise<boolean> {
    return true
  }

  processWebhookEvent(raw: unknown): ProviderEvent | null {
    return fromProviderEvent(raw)
  }

  /**
   * Aprueba el pago simulado y devuelve las notificaciones que mandaría PayPal: primero la activación
   * de la suscripción y después el cobro. Quien llama las pasa por el mismo camino que un webhook real.
   */
  approve(reference: string): unknown[] {
    const sub = this.byReference.get(reference)
    if (!sub) return []
    const start = Date.now()
    const end = periodEnd(iso(start), sub.plan)
    sub.state = { status: 'active', currentPeriodStart: iso(start), currentPeriodEnd: end, cancelAtPeriodEnd: false }
    return [
      {
        id: id('WH'),
        event_type: 'BILLING.SUBSCRIPTION.ACTIVATED',
        create_time: iso(start),
        resource_type: 'subscription',
        resource: { id: sub.providerSubscriptionId, status: 'ACTIVE', start_time: iso(start), billing_info: { next_billing_time: end } },
      },
      {
        id: id('WH'),
        event_type: 'PAYMENT.SALE.COMPLETED',
        create_time: iso(start),
        resource_type: 'sale',
        resource: {
          id: id('SALE'),
          billing_agreement_id: sub.providerSubscriptionId,
          create_time: iso(start),
          amount: { total: (sub.plan.price / 100).toFixed(2), currency: sub.plan.currency },
        },
      },
    ]
  }

  /** Rechaza el pago: la suscripción queda con el cobro fallido y se aplica la política de gracia (§7.5). */
  decline(reference: string): unknown[] {
    const sub = this.byReference.get(reference)
    if (!sub) return []
    const start = Date.now()
    sub.state = { status: 'past_due', currentPeriodStart: iso(start), currentPeriodEnd: periodEnd(iso(start), sub.plan), cancelAtPeriodEnd: false }
    return [
      {
        id: id('WH'),
        event_type: 'BILLING.SUBSCRIPTION.PAYMENT.FAILED',
        create_time: iso(start),
        resource_type: 'subscription',
        resource: { id: sub.providerSubscriptionId, status: 'APPROVAL_PENDING', start_time: iso(start) },
      },
    ]
  }

  /** Cancela desde el simulador, para probar la baja desde el área personal. */
  cancel(reference: string): unknown[] {
    const sub = this.byReference.get(reference)
    if (!sub) return []
    sub.state = { ...sub.state, status: 'cancelled', cancelAtPeriodEnd: true }
    return [
      {
        id: id('WH'),
        event_type: 'BILLING.SUBSCRIPTION.CANCELLED',
        create_time: iso(Date.now()),
        resource_type: 'subscription',
        resource: { id: sub.providerSubscriptionId, status: 'CANCELLED' },
      },
    ]
  }
}
