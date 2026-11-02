// Proveedor PayPal (spec de usuarios, paywall y suscripciones, §7.1 a §7.4). Habla con la API de
// Suscripciones v1. Las credenciales van SOLO en variables de entorno del servidor y nunca se exponen
// (§7.2): acá no se leen del navegador ni se devuelven en ninguna respuesta.
//
// Sin `PAYPAL_CLIENT_ID` y `PAYPAL_CLIENT_SECRET` este proveedor no se usa: en su lugar corre el
// simulado. La respuesta de este archivo NO está verificada contra sandbox: falta hacerlo con las
// credenciales reales antes de habilitar ventas (§7.6).
import { config } from '../config'
import { EVENT_STATUS, fromProviderEvent } from './events'
import type { CreateSubscriptionInput, CreatedSubscription, PaymentProvider, ProviderEvent, ProviderSubscriptionState, WebhookRequest } from './provider'

/** Estados que informa PayPal para una suscripción, traducidos a los nuestros. */
const STATUS: Record<string, ProviderSubscriptionState['status']> = {
  APPROVAL_PENDING: 'pending',
  APPROVED: 'pending',
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired',
}

export class PayPalProvider implements PaymentProvider {
  readonly id = 'paypal' as const
  readonly label = config.paypal.environment === 'live' ? 'PayPal (producción)' : 'PayPal (sandbox)'
  readonly configured = Boolean(config.paypal.clientId && config.paypal.clientSecret)
  /** Se pide una vez y se reutiliza: el token dura unas horas. */
  private token: { value: string; expiresAt: number } | null = null

  private get base() {
    return config.paypal.environment === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com'
  }

  /** Token de aplicación. Se renueva solo cuando vence; nunca se guarda ni se registra. */
  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now() + 60_000) return this.token.value
    const auth = Buffer.from(`${config.paypal.clientId}:${config.paypal.clientSecret}`).toString('base64')
    const res = await fetch(`${this.base}/v1/oauth2/token`, {
      method: 'POST',
      headers: { authorization: `Basic ${auth}`, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    })
    if (!res.ok) throw new Error(`PayPal rechazó las credenciales (${res.status}).`)
    const body = (await res.json()) as { access_token?: string; expires_in?: number }
    if (!body.access_token) throw new Error('PayPal no devolvió un token de acceso.')
    this.token = { value: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 }
    return this.token.value
  }

  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await this.accessToken()
    const res = await fetch(`${this.base}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(init.headers ?? {}) },
    })
    if (!res.ok) throw new Error(`PayPal respondió ${res.status} en ${path}.`)
    return res.status === 204 ? (undefined as T) : ((await res.json()) as T)
  }

  /** Crea la suscripción en PayPal con el plan ya configurado (§7.3, paso 4). */
  async createSubscription(input: CreateSubscriptionInput): Promise<CreatedSubscription> {
    const body = {
      plan_id: input.plan.providerPlanId,
      // `custom_id` vuelve en los webhooks: sirve para reconocer nuestra suscripción.
      custom_id: input.reference,
      ...(input.readerEmail ? { subscriber: { email_address: input.readerEmail } } : {}),
      application_context: {
        brand_name: config.appName,
        user_action: 'SUBSCRIBE_NOW',
        return_url: input.returnUrl,
        cancel_url: input.cancelUrl,
      },
    }
    const sub = await this.call<{ id?: string; links?: { rel?: string; href?: string }[] }>('/v1/billing/subscriptions', { method: 'POST', body: JSON.stringify(body) })
    const approvalUrl = sub.links?.find((l) => l.rel === 'approve')?.href ?? ''
    if (!sub.id || !approvalUrl) throw new Error('PayPal no devolvió la dirección de aprobación.')
    return { providerSubscriptionId: sub.id, approvalUrl }
  }

  async getSubscription(providerSubscriptionId: string): Promise<ProviderSubscriptionState | null> {
    const sub = await this.call<{ status?: string; start_time?: string; billing_info?: { next_billing_time?: string } }>(`/v1/billing/subscriptions/${encodeURIComponent(providerSubscriptionId)}`)
    if (!sub.status) return null
    return {
      status: STATUS[sub.status] ?? 'pending',
      currentPeriodStart: sub.start_time ?? '',
      currentPeriodEnd: sub.billing_info?.next_billing_time ?? '',
      cancelAtPeriodEnd: sub.status === 'CANCELLED',
    }
  }

  /**
   * Cancelación en PayPal. PayPal cancela de inmediato; el período ya abonado sigue vigente y el
   * acceso se conserva hasta su fin (§7.5), que es lo que decide el estado local.
   */
  async cancelSubscription(providerSubscriptionId: string, atPeriodEnd: boolean): Promise<void> {
    await this.call(`/v1/billing/subscriptions/${encodeURIComponent(providerSubscriptionId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason: atPeriodEnd ? 'El lector canceló: sigue hasta el fin del período abonado.' : 'Cancelación inmediata.' }),
    })
  }

  /** Verificación oficial de la firma de la notificación (§7.4). */
  async verifyWebhook(request: WebhookRequest): Promise<boolean> {
    const header = (name: string) => {
      const v = request.headers[name]
      return typeof v === 'string' ? v : Array.isArray(v) ? (v[0] ?? '') : ''
    }
    if (!config.paypal.webhookId) return false
    let event: unknown
    try {
      event = JSON.parse(request.rawBody)
    } catch {
      return false
    }
    const body = {
      auth_algo: header('paypal-auth-algo'),
      cert_url: header('paypal-cert-url'),
      transmission_id: header('paypal-transmission-id'),
      transmission_sig: header('paypal-transmission-sig'),
      transmission_time: header('paypal-transmission-time'),
      webhook_id: config.paypal.webhookId,
      webhook_event: event,
    }
    try {
      const result = await this.call<{ verification_status?: string }>('/v1/notifications/verify-webhook-signature', { method: 'POST', body: JSON.stringify(body) })
      return result.verification_status === 'SUCCESS'
    } catch {
      // Si PayPal no puede verificar, se rechaza: mejor no procesar que procesar algo dudoso.
      return false
    }
  }

  processWebhookEvent(raw: unknown): ProviderEvent | null {
    return fromProviderEvent(raw)
  }
}

/** Nombres de evento que se registran en PayPal; solo lo usamos para documentar la suscripción. */
export const PAYPAL_EVENT_TYPES = Object.keys(EVENT_STATUS)
