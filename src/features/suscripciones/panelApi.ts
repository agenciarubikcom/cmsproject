// Datos del módulo «Suscripciones» del panel (spec de usuarios, paywall y suscripciones, §5 a §7).
// Solo lo que ve la administración: nunca baja datos de tarjetas ni secretos del proveedor.
import { api, type ApiResult } from '../../lib/api'
import type { PlanInput } from './model'
import type {
  PaymentProviderId,
  PaymentTransaction,
  Subscription,
  SubscriptionPlan,
  WebhookEvent,
  WebhookStatus,
} from './types'

/** Qué proveedor está activo: `simulado` mientras no haya credenciales reales (§7.2). */
export interface ProviderInfo {
  id: PaymentProviderId
  label: string
  configured: boolean
}

/** Suscripción con el lector y el plan ya resueltos, para poder reconocerla en la lista. */
export interface SubscriptionRow extends Subscription {
  readerName: string
  readerEmail: string
  planName: string
}

/** Movimiento del proveedor con su lector, para conciliar (§5). */
export interface PaymentRow extends PaymentTransaction {
  readerName: string
  readerEmail: string
}

export interface PlansData {
  plans: SubscriptionPlan[]
  provider: ProviderInfo
}

export interface SubscriptionsData {
  plans: SubscriptionPlan[]
  provider: ProviderInfo
  subscriptions: SubscriptionRow[]
}

export interface PaymentsData {
  payments: PaymentRow[]
}

export interface WebhooksData {
  events: WebhookEvent[]
  stats: Record<WebhookStatus, number>
  provider: ProviderInfo
}

/** Si la API no está, se ve como un error más de la pantalla en vez de romperla. */
async function safe<T>(run: () => Promise<ApiResult<T>>): Promise<ApiResult<T>> {
  try {
    return await run()
  } catch (err) {
    return { ok: false, status: 0, error: err instanceof Error ? err.message : 'No se pudo conectar con la API local.' }
  }
}

export const loadPlans = (): Promise<ApiResult<PlansData>> => safe(() => api<PlansData>('GET', '/api/subscriptions/plans'))

export const loadSubscriptions = (): Promise<ApiResult<SubscriptionsData>> => safe(() => api<SubscriptionsData>('GET', '/api/subscriptions'))

export const loadPayments = (): Promise<ApiResult<PaymentsData>> => safe(() => api<PaymentsData>('GET', '/api/subscriptions/payments'))

export const loadWebhooks = (): Promise<ApiResult<WebhooksData>> => safe(() => api<WebhooksData>('GET', '/api/subscriptions/webhooks'))

export const createPlan = (plan: PlanInput): Promise<ApiResult<{ plan: SubscriptionPlan }>> =>
  safe(() => api<{ plan: SubscriptionPlan }>('POST', '/api/subscriptions/plans', plan))

export const updatePlan = (id: string, plan: PlanInput): Promise<ApiResult<{ plan: SubscriptionPlan }>> =>
  safe(() => api<{ plan: SubscriptionPlan }>('PUT', `/api/subscriptions/plans/${id}`, plan))

export const removePlan = (id: string): Promise<ApiResult<{ ok: boolean }>> => safe(() => api<{ ok: boolean }>('DELETE', `/api/subscriptions/plans/${id}`))

/** Reprocesa un evento que quedó fallido (§7.4): se vuelve a aplicar por el mismo camino. */
export const retryWebhook = (id: string): Promise<ApiResult<{ ok: boolean }>> => safe(() => api<{ ok: boolean }>('POST', `/api/subscriptions/webhooks/${id}/retry`))
