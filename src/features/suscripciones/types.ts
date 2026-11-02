// Planes y suscripciones (spec de usuarios, paywall y suscripciones, §5 a §7). Son la parte comercial:
// el catálogo de planes, la suscripción de cada lector y el registro de pagos y eventos.
// El paywall (etapa 3) no consulta al proveedor de pagos: consulta el estado de la suscripción, que
// solo cambia con eventos verificados del proveedor (§14).

/** Frecuencia de cobro. Se guardan los intervalos que existen hoy; se pueden sumar más. */
export type BillingInterval = 'month' | 'year'

/**
 * Estado de la suscripción. Los valores locales reflejan eventos verificados del proveedor: una
 * redirección exitosa del navegador NO activa nada (§7.3).
 * - pending: creada, falta la confirmación del proveedor.
 * - active: el proveedor confirmó y el período está vigente.
 * - past_due: el último cobro falló; se aplica la política de gracia (§7.5).
 * - suspended: el proveedor la suspendió (por ejemplo, por falta de pago).
 * - cancelled: se canceló; el acceso sigue hasta el fin del período ya abonado.
 * - expired: venció sin renovarse.
 */
export type SubscriptionStatus = 'pending' | 'active' | 'past_due' | 'suspended' | 'cancelled' | 'expired'

/** Proveedor de pago. `simulado` es el que se usa en desarrollo, sin credenciales reales (§7.2). */
export type PaymentProviderId = 'paypal' | 'simulado'

export type TransactionStatus = 'pending' | 'completed' | 'failed' | 'refunded'

/** Estado del procesamiento de un webhook (§7.4): se puede reprocesar lo que quedó en `failed`. */
export type WebhookStatus = 'received' | 'processed' | 'failed' | 'ignored'

export interface SubscriptionPlan {
  id: string
  /** Nombre comercial visible en el sitio. */
  name: string
  /** Identificador legible para la dirección pública; único por medio. */
  slug: string
  description: string
  /** Precio en la unidad mínima de la moneda (centavos): nunca decimales en punto flotante. */
  price: number
  /** Moneda ISO 4217, en mayúsculas (USD, UYU, EUR). */
  currency: string
  billingInterval: BillingInterval
  /** Cada cuántos intervalos se cobra: 1 = todos los meses, 3 = trimestral. */
  billingIntervalCount: number
  /** Beneficios visibles en la página de planes. */
  benefits: string[]
  /** Identificador del plan en el proveedor; '' = todavía sin sincronizar. */
  providerPlanId: string
  isActive: boolean
  /** Orden de presentación en el sitio y en el panel. */
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface Subscription {
  id: string
  readerId: string
  planId: string
  provider: PaymentProviderId
  /** Identificador de la suscripción en el proveedor; '' mientras no se haya creado. */
  providerSubscriptionId: string
  status: SubscriptionStatus
  /** ISO 8601 del período vigente; '' si todavía no empezó. */
  currentPeriodStart: string
  currentPeriodEnd: string
  /** true = se cancela al terminar el período ya abonado (§7.5). */
  cancelAtPeriodEnd: boolean
  /** ISO 8601 de la cancelación; '' si no se canceló. */
  cancelledAt: string
  createdAt: string
  updatedAt: string
}

/** Movimiento de dinero del proveedor, para auditoría y conciliación (§5). Sin datos de tarjetas. */
export interface PaymentTransaction {
  id: string
  readerId: string
  /** '' cuando el movimiento todavía no se pudo asociar a una suscripción. */
  subscriptionId: string
  provider: PaymentProviderId
  /** Identificador del movimiento en el proveedor. */
  providerTransactionId: string
  /** Importe en la unidad mínima de la moneda. */
  amount: number
  currency: string
  status: TransactionStatus
  /** Tipo de evento que originó el movimiento (por ejemplo, `PAYMENT.SALE.COMPLETED`). */
  eventType: string
  /** Identificador del evento del proveedor: es la clave de idempotencia. */
  providerEventId: string
  occurredAt: string
  createdAt: string
}

/** Webhook recibido del proveedor, con su estado de procesamiento (§7.4 y §5). */
export interface WebhookEvent {
  id: string
  provider: PaymentProviderId
  providerEventId: string
  eventType: string
  receivedAt: string
  /** '' mientras no se haya terminado de procesar. */
  processedAt: string
  processingStatus: WebhookStatus
  /** Payload mínimo necesario, sin secretos ni datos de tarjetas. */
  payload: unknown
  /** Motivo del fallo, sin secretos. */
  errorMessage: string
}

/** Lo que ve el lector de su propia suscripción (sin identificadores internos del proveedor). */
export interface SubscriptionPublic {
  id: string
  plan: SubscriptionPlan
  status: SubscriptionStatus
  currentPeriodStart: string
  currentPeriodEnd: string
  cancelAtPeriodEnd: boolean
  cancelledAt: string
  createdAt: string
}

export const PLAN_LIMITS = {
  name: 80,
  slug: 60,
  description: 300,
  benefits: 6,
  benefit: 120,
  currency: 3,
  /**
   * Tope del precio en la unidad mínima (centavos): unos 21 millones de unidades, el máximo de un
   * entero de 32 bits. Deja margen de sobra y evita desbordar la columna.
   */
  price: 2_000_000_000,
  intervalCount: 12,
} as const

export const SUBSCRIPTION_STATUSES: SubscriptionStatus[] = ['pending', 'active', 'past_due', 'suspended', 'cancelled', 'expired']
