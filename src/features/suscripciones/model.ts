// Reglas puras de planes y suscripciones (spec de usuarios, paywall y suscripciones, §6, §7 y §14).
// Sin React ni base de datos: las comparten la API, el panel y el sitio. Los precios se manejan en la
// unidad mínima de la moneda (centavos) y nunca en decimales de punto flotante.
import {
  PLAN_LIMITS,
  SUBSCRIPTION_STATUSES,
  type BillingInterval,
  type Subscription,
  type SubscriptionPlan,
  type SubscriptionStatus,
  type TransactionStatus,
} from './types'

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const CURRENCY = /^[A-Z]{3}$/
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const ID = /^[A-Za-z0-9_-]{1,64}$/

export const SUBSCRIPTION_ID = ID

/** ¿Es un identificador con la forma que usamos? */
export const isPlanId = (v: unknown): v is string => typeof v === 'string' && ID.test(v)

/** Estado guardado, con `pending` por defecto si no se reconoce. */
export const subscriptionStatus = (v: unknown): SubscriptionStatus =>
  SUBSCRIPTION_STATUSES.includes(v as SubscriptionStatus) ? (v as SubscriptionStatus) : 'pending'

// --- Precio y frecuencia ---

const CURRENCY_FORMAT: Record<string, { locale: string; decimals: number }> = {
  USD: { locale: 'es-UY', decimals: 2 },
  UYU: { locale: 'es-UY', decimals: 2 },
  EUR: { locale: 'es-ES', decimals: 2 },
  ARS: { locale: 'es-AR', decimals: 2 },
  BRL: { locale: 'pt-BR', decimals: 2 },
}

/** Precio formateado para mostrar (`USD 9,99`). Sin moneda conocida, se muestra el código y el importe. */
export function formatPrice(price: number, currency: string): string {
  const fmt = CURRENCY_FORMAT[currency]
  if (!fmt) return `${currency} ${(price / 100).toFixed(2)}`
  return new Intl.NumberFormat(fmt.locale, { style: 'currency', currency, minimumFractionDigits: fmt.decimals }).format(price / 100)
}

/** Cómo se lee la frecuencia: “por mes”, “cada 3 meses”, “por año”. */
export function billingLabel(plan: Pick<SubscriptionPlan, 'billingInterval' | 'billingIntervalCount'>): string {
  const n = plan.billingIntervalCount
  const unit = plan.billingInterval === 'year' ? 'año' : 'mes'
  if (n <= 1) return plan.billingInterval === 'year' ? 'por año' : 'por mes'
  return `cada ${n} ${unit === 'año' ? 'años' : 'meses'}`
}

/** Lo que se muestra debajo del precio: “por mes”, “cada 3 meses”, “por año”. */
export const priceLabel = (plan: Pick<SubscriptionPlan, 'price' | 'currency' | 'billingInterval' | 'billingIntervalCount'>) =>
  `${formatPrice(plan.price, plan.currency)} ${billingLabel(plan)}`

// --- Períodos ---

/**
 * Fin del período que empieza en `from`: se suma la frecuencia del plan. Si el día no existe en el mes
 * de destino (31 de enero más un mes), se toma el último del mes, como hace el propio proveedor.
 */
export function periodEnd(from: string, plan: Pick<SubscriptionPlan, 'billingInterval' | 'billingIntervalCount'>): string {
  const start = new Date(from)
  const months = (plan.billingInterval === 'year' ? 12 : 1) * Math.max(1, plan.billingIntervalCount)
  const year = start.getUTCFullYear()
  const month = start.getUTCMonth()
  const day = start.getUTCDate()
  const target = new Date(Date.UTC(year, month + months, 1, start.getUTCHours(), start.getUTCMinutes(), start.getUTCSeconds()))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(day, lastDay))
  return target.toISOString()
}

/** Estados en los que el lector conserva el acceso mientras el período siga vigente (§7.5). */
const KEEPS_ACCESS: SubscriptionStatus[] = ['active', 'past_due', 'cancelled']

/**
 * Hasta cuándo conserva el acceso esta suscripción, en ISO; '' si no da acceso. Un pago fallido
 * (`past_due`) mantiene el acceso solo durante la gracia configurada, nunca indefinidamente (§7.5).
 */
export function accessUntil(sub: Pick<Subscription, 'status' | 'currentPeriodEnd'>, graceDays: number): string {
  if (!sub.currentPeriodEnd || !KEEPS_ACCESS.includes(sub.status)) return ''
  const end = Date.parse(sub.currentPeriodEnd)
  if (Number.isNaN(end)) return ''
  return new Date(sub.status === 'past_due' ? end + Math.max(0, graceDays) * 86_400_000 : end).toISOString()
}

/** ¿La suscripción da acceso a contenido de suscriptores ahora? (la usa el paywall, §8.3) */
export function subscriptionGrantsAccess(sub: Pick<Subscription, 'status' | 'currentPeriodEnd'>, now: string, graceDays: number): boolean {
  const until = accessUntil(sub, graceDays)
  return Boolean(until) && Date.parse(until) > Date.parse(now)
}

// --- Etiquetas ---

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  pending: 'Pendiente de confirmación',
  active: 'Activa',
  past_due: 'Pago fallido',
  suspended: 'Suspendida',
  cancelled: 'Cancelada',
  expired: 'Vencida',
}

/** Cómo se lee un movimiento de dinero, igual en el panel y en la cuenta del lector (§5 y §9). */
export const TRANSACTION_STATUS_LABEL: Record<TransactionStatus, string> = {
  pending: 'Pendiente',
  completed: 'Acreditado',
  failed: 'Rechazado',
  refunded: 'Devuelto',
}

// --- Normalización y validación de planes ---

export interface PlanInput {
  name: string
  slug: string
  description: string
  price: number
  currency: string
  billingInterval: BillingInterval
  billingIntervalCount: number
  benefits: string[]
  providerPlanId: string
  isActive: boolean
  sortOrder: number
}

export type PlanErrors = Partial<Record<'name' | 'slug' | 'price' | 'currency' | 'billingIntervalCount' | 'benefits', string>>

/** Normaliza lo que llegó del navegador al alta o edición de un plan, sin campos de más. */
export function normalizePlanInput(raw: unknown): PlanInput {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const benefits = Array.isArray(r.benefits)
    ? r.benefits.map((b) => str(b, PLAN_LIMITS.benefit)).filter(Boolean).slice(0, PLAN_LIMITS.benefits)
    : []
  return {
    name: str(r.name, PLAN_LIMITS.name),
    slug: str(r.slug, PLAN_LIMITS.slug).toLowerCase(),
    description: str(r.description, PLAN_LIMITS.description),
    price: Number.isFinite(Number(r.price)) ? Math.round(Number(r.price)) : 0,
    currency: str(r.currency, PLAN_LIMITS.currency).toUpperCase(),
    billingInterval: r.billingInterval === 'year' ? 'year' : 'month',
    billingIntervalCount: Number.isFinite(Number(r.billingIntervalCount)) ? Math.round(Number(r.billingIntervalCount)) : 1,
    benefits,
    providerPlanId: str(r.providerPlanId, 80),
    isActive: r.isActive !== false,
    sortOrder: Number.isFinite(Number(r.sortOrder)) ? Math.round(Number(r.sortOrder)) : 0,
  }
}

/** Genera una dirección legible a partir del nombre, para no obligar a escribirla (§6). */
export function slugFromName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, PLAN_LIMITS.slug)
}

/** Valida el plan (§6): nombre, dirección única, precio positivo y moneda de tres letras. */
export function validatePlan(plan: PlanInput, existingSlugs: ReadonlySet<string>): PlanErrors {
  const e: PlanErrors = {}
  if (!plan.name) e.name = 'Poné un nombre comercial.'
  if (!plan.slug) e.slug = 'Poné una dirección legible.'
  else if (!SLUG.test(plan.slug)) e.slug = 'Solo minúsculas, números y guiones.'
  else if (existingSlugs.has(plan.slug)) e.slug = 'Ya hay un plan con esa dirección.'
  if (!Number.isInteger(plan.price) || plan.price <= 0) e.price = 'Poné un precio mayor que cero (en centavos).'
  else if (plan.price > PLAN_LIMITS.price) e.price = 'Ese precio es demasiado alto.'
  if (!CURRENCY.test(plan.currency)) e.currency = 'Usá el código de tres letras (USD, UYU, EUR).'
  if (!Number.isInteger(plan.billingIntervalCount) || plan.billingIntervalCount < 1 || plan.billingIntervalCount > PLAN_LIMITS.intervalCount)
    e.billingIntervalCount = `Entre 1 y ${PLAN_LIMITS.intervalCount}.`
  if (plan.benefits.length > PLAN_LIMITS.benefits) e.benefits = `Hasta ${PLAN_LIMITS.benefits} beneficios.`
  return e
}

/** Normaliza una fila o un objeto crudo a `SubscriptionPlan`. Devuelve null si no hay id válido. */
export function normalizePlan(raw: unknown, now: string): SubscriptionPlan | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!isPlanId(r.id)) return null
  const input = normalizePlanInput(r)
  return {
    id: r.id,
    ...input,
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : now,
  }
}

/** ¿Se puede contratar? Un plan inactivo no se puede comprar, aunque se conozca su dirección (§6). */
export const planIsPurchasable = (plan: Pick<SubscriptionPlan, 'isActive'>) => plan.isActive

/**
 * Lo que el sitio muestra de un plan: los datos comerciales, sin nada interno del proveedor (§6). Es la
 * forma del catálogo público (`/api/public/plans`), compartida por la API y las páginas del sitio.
 */
export type PublicPlan = Pick<SubscriptionPlan, 'id' | 'slug' | 'name' | 'description' | 'price' | 'currency' | 'billingInterval' | 'billingIntervalCount' | 'benefits'>

/** Orden de presentación: primero los activos, después por `sortOrder` y nombre. */
export function comparePlans(a: SubscriptionPlan, b: SubscriptionPlan): number {
  if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
  if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder
  return a.name.localeCompare(b.name, 'es')
}
