// Contrato de proveedores de pago (spec de usuarios, paywall y suscripciones, §7.1). Es lo único que el
// resto del sistema conoce: el paywall NUNCA habla con PayPal (§14), solo mira el estado de la
// suscripción, que cambia con eventos verificados que pasan por acá.
// La implementación real es PayPal; la simulada permite probar el ciclo completo sin credenciales.
import type { PaymentProviderId, SubscriptionPlan, SubscriptionStatus, TransactionStatus } from '../../src/features/suscripciones/types'

/** Datos que hacen falta para abrir una suscripción en el proveedor (§7.3, pasos 3 y 4). */
export interface CreateSubscriptionInput {
  /** Suscripción local (`subscriptions.id`), para poder volver desde el proveedor. */
  reference: string
  plan: SubscriptionPlan
  readerEmail: string
  /** A dónde vuelve el navegador cuando el lector termina en el proveedor. */
  returnUrl: string
  cancelUrl: string
}

export interface CreatedSubscription {
  providerSubscriptionId: string
  /**
   * Dirección de aprobación del proveedor. Es a donde va el navegador; volver de ahí NO activa nada
   * (§7.3): el acceso se concede solo cuando llega y se verifica el webhook.
   */
  approvalUrl: string
}

/** Estado tal como lo informa el proveedor (se usa para conciliar cuando un evento trae datos parciales). */
export interface ProviderSubscriptionState {
  status: SubscriptionStatus
  currentPeriodStart: string
  currentPeriodEnd: string
  cancelAtPeriodEnd: boolean
}

/** Notificación entrante, tal como llegó (cuerpo crudo + cabeceras), para poder verificarla. */
export interface WebhookRequest {
  headers: Record<string, string | string[] | undefined>
  rawBody: string
}

/** Evento ya normalizado: lo que el servicio de suscripciones necesita para actualizar el estado local. */
export interface ProviderEvent {
  /** Identificador único del evento (clave de idempotencia, §7.4). */
  id: string
  /** Nombre tal como lo manda el proveedor (por ejemplo, `BILLING.SUBSCRIPTION.ACTIVATED`). */
  type: string
  providerSubscriptionId: string
  occurredAt: string
  /** Cambio de estado a aplicar; null si el evento no cambia el estado (por ejemplo, una actualización). */
  status: SubscriptionStatus | null
  /** Datos del cobro, si el evento es un pago. */
  payment: { id: string; amount: number; currency: string; status: TransactionStatus } | null
  /** true = la cancelación es al terminar el período ya abonado (§7.5). */
  cancelAtPeriodEnd: boolean
  /** Período informado por el proveedor; '' si el evento no lo trae. */
  periodStart: string
  periodEnd: string
}

export interface PaymentProvider {
  readonly id: PaymentProviderId
  /** Nombre para mostrar en el panel. */
  readonly label: string
  /** ¿Está configurado con credenciales? El simulado siempre lo está. */
  readonly configured: boolean
  createSubscription(input: CreateSubscriptionInput): Promise<CreatedSubscription>
  getSubscription(providerSubscriptionId: string): Promise<ProviderSubscriptionState | null>
  cancelSubscription(providerSubscriptionId: string, atPeriodEnd: boolean): Promise<void>
  /** Verifica la autenticidad de la notificación con el mecanismo oficial (§7.4). */
  verifyWebhook(request: WebhookRequest): Promise<boolean>
  /** Normaliza el evento; null si no nos interesa (queda registrado como ignorado). */
  processWebhookEvent(raw: unknown): ProviderEvent | null
}
