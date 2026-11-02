// Traducción de eventos del proveedor a lo que entiende el servicio de suscripciones (spec, §7.4).
// Los nombres de evento son los oficiales de PayPal Subscriptions: no se inventan ni se suponen.
// El proveedor simulado emite eventos con esta misma forma, así el camino que se prueba en desarrollo
// es exactamente el mismo que va a correr en producción.
import type { SubscriptionStatus, TransactionStatus } from '../../src/features/suscripciones/types'
import type { ProviderEvent } from './provider'

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})

/** Eventos que el sistema sabe interpretar. Cualquier otro queda registrado como ignorado. */
export const EVENT_STATUS: Record<string, SubscriptionStatus | null> = {
  'BILLING.SUBSCRIPTION.CREATED': 'pending',
  'BILLING.SUBSCRIPTION.ACTIVATED': 'active',
  // Cambios comerciales (por ejemplo, de plan): el estado no cambia solo por esto.
  'BILLING.SUBSCRIPTION.UPDATED': null,
  'BILLING.SUBSCRIPTION.PAYMENT.FAILED': 'past_due',
  'BILLING.SUBSCRIPTION.SUSPENDED': 'suspended',
  'BILLING.SUBSCRIPTION.CANCELLED': 'cancelled',
  'BILLING.SUBSCRIPTION.EXPIRED': 'expired',
  // El cobro salió bien: la suscripción sigue vigente y se renueva el período.
  'PAYMENT.SALE.COMPLETED': 'active',
  'PAYMENT.SALE.REFUNDED': null,
}

/** Un importe como el que manda PayPal ("9.99") a la unidad mínima (999). Nunca decimales sueltos. */
export function amountToMinor(total: unknown): number {
  const n = Number(str(total))
  return Number.isFinite(n) ? Math.round(n * 100) : 0
}

/** Identidad del evento (identificador y tipo) tal como llegó. Sirve para registrarlo aunque no lo
 * sepamos interpretar, y para que la idempotencia funcione también con los que se ignoran (§7.4). */
export function eventIdentity(raw: unknown): { id: string; type: string } {
  const e = obj(raw)
  return { id: str(e.id), type: str(e.event_type) }
}

/** Convierte el cuerpo crudo de la notificación en un evento normalizado, o null si no lo manejamos. */
export function fromProviderEvent(raw: unknown): ProviderEvent | null {
  const e = obj(raw)
  const type = str(e.event_type)
  if (!(type in EVENT_STATUS)) return null
  const resource = obj(e.resource)
  // En los eventos de cobro, la suscripción viaja en `billing_agreement_id`; en los de suscripción, el
  // propio recurso es la suscripción.
  const providerSubscriptionId = str(resource.billing_agreement_id) || str(resource.id)
  if (!providerSubscriptionId) return null
  const billing = obj(resource.billing_info)
  const amount = obj(resource.amount)
  const isPayment = type.startsWith('PAYMENT.SALE.')
  const paymentStatus: TransactionStatus | null = type === 'PAYMENT.SALE.COMPLETED' ? 'completed' : type === 'PAYMENT.SALE.REFUNDED' ? 'refunded' : type === 'BILLING.SUBSCRIPTION.PAYMENT.FAILED' ? 'failed' : null
  return {
    id: str(e.id),
    type,
    providerSubscriptionId,
    occurredAt: str(e.create_time) || str(resource.create_time) || new Date().toISOString(),
    status: EVENT_STATUS[type],
    payment: paymentStatus
      ? { id: isPayment ? str(resource.id) : '', amount: amountToMinor(amount.total), currency: str(amount.currency).toUpperCase(), status: paymentStatus }
      : null,
    // Una cancelación mantiene el acceso hasta el final del período ya abonado (§7.5).
    cancelAtPeriodEnd: type === 'BILLING.SUBSCRIPTION.CANCELLED',
    periodStart: str(resource.start_time),
    periodEnd: str(billing.next_billing_time),
  }
}
