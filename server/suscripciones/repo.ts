// Planes, suscripciones, pagos y webhooks en PostgreSQL (spec de usuarios, paywall y suscripciones,
// §5 a §7). Siempre filtrado por medio (`tenantId`). Las reglas puras (validar, normalizar, períodos)
// viven en features/suscripciones/model: acá solo se guarda y se lee.
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { subscriptionStatus } from '../../src/features/suscripciones/model'
import type {
  PaymentProviderId,
  PaymentTransaction,
  Subscription,
  SubscriptionPlan,
  SubscriptionStatus,
  TransactionStatus,
  WebhookEvent,
  WebhookStatus,
} from '../../src/features/suscripciones/types'
import type { Db } from '../db/client'
import { paymentTransactions, subscriptionPlans, subscriptions, webhookEvents } from '../db/schema'

const iso = (d: Date | null) => d?.toISOString() ?? ''

// --- Planes ---

const toPlan = (r: typeof subscriptionPlans.$inferSelect): SubscriptionPlan => ({
  id: r.id,
  name: r.name,
  slug: r.slug,
  description: r.description,
  price: r.price,
  currency: r.currency,
  billingInterval: r.billingInterval === 'year' ? 'year' : 'month',
  billingIntervalCount: r.billingIntervalCount,
  benefits: r.benefits,
  providerPlanId: r.providerPlanId,
  isActive: r.isActive,
  sortOrder: r.sortOrder,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
})

/** Direcciones ya usadas en el medio, para no repetirlas (la base además tiene el índice único). */
export async function planSlugsInUse(db: Db, tenantId: string, exceptId = ''): Promise<Set<string>> {
  const rows = await db.select({ slug: subscriptionPlans.slug, id: subscriptionPlans.id }).from(subscriptionPlans).where(eq(subscriptionPlans.tenantId, tenantId))
  return new Set(rows.filter((r) => r.id !== exceptId).map((r) => r.slug))
}

/** Todos los planes, activos primero y en su orden de presentación. */
export async function listPlans(db: Db, tenantId: string): Promise<SubscriptionPlan[]> {
  const rows = await db
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.tenantId, tenantId))
    .orderBy(desc(subscriptionPlans.isActive), subscriptionPlans.sortOrder, subscriptionPlans.name)
  return rows.map(toPlan)
}

/** Solo los que se pueden comprar (el sitio público no muestra los inactivos, §6). */
export async function listActivePlans(db: Db, tenantId: string): Promise<SubscriptionPlan[]> {
  const rows = await db
    .select()
    .from(subscriptionPlans)
    .where(and(eq(subscriptionPlans.tenantId, tenantId), eq(subscriptionPlans.isActive, true)))
    .orderBy(subscriptionPlans.sortOrder, subscriptionPlans.name)
  return rows.map(toPlan)
}

export async function findPlan(db: Db, tenantId: string, id: string): Promise<SubscriptionPlan | null> {
  const [row] = await db.select().from(subscriptionPlans).where(and(eq(subscriptionPlans.tenantId, tenantId), eq(subscriptionPlans.id, id)))
  return row ? toPlan(row) : null
}

export async function insertPlan(db: Db, tenantId: string, plan: SubscriptionPlan): Promise<void> {
  await db.insert(subscriptionPlans).values({ tenantId, id: plan.id, createdAt: new Date(plan.createdAt), ...planRow(plan) })
}

export async function updatePlan(db: Db, tenantId: string, plan: SubscriptionPlan): Promise<void> {
  await db
    .update(subscriptionPlans)
    .set(planRow(plan))
    .where(and(eq(subscriptionPlans.tenantId, tenantId), eq(subscriptionPlans.id, plan.id)))
}

const planRow = (p: SubscriptionPlan) => ({
  name: p.name,
  slug: p.slug,
  description: p.description,
  price: p.price,
  currency: p.currency,
  billingInterval: p.billingInterval,
  billingIntervalCount: p.billingIntervalCount,
  benefits: p.benefits,
  providerPlanId: p.providerPlanId,
  isActive: p.isActive,
  sortOrder: p.sortOrder,
  updatedAt: new Date(p.updatedAt),
})

/** ¿Hay suscripciones (de cualquier estado) que usen el plan? Las históricas cuentan (§10). */
export async function planInUse(db: Db, tenantId: string, planId: string): Promise<boolean> {
  const [row] = await db.select({ id: subscriptions.id }).from(subscriptions).where(and(eq(subscriptions.tenantId, tenantId), eq(subscriptions.planId, planId))).limit(1)
  return Boolean(row)
}

export async function deletePlan(db: Db, tenantId: string, id: string): Promise<void> {
  await db.delete(subscriptionPlans).where(and(eq(subscriptionPlans.tenantId, tenantId), eq(subscriptionPlans.id, id)))
}

// --- Suscripciones ---

const toSubscription = (r: typeof subscriptions.$inferSelect): Subscription => ({
  id: r.id,
  readerId: r.readerId,
  planId: r.planId,
  provider: r.provider as PaymentProviderId,
  providerSubscriptionId: r.providerSubscriptionId,
  status: subscriptionStatus(r.status),
  currentPeriodStart: iso(r.currentPeriodStart),
  currentPeriodEnd: iso(r.currentPeriodEnd),
  cancelAtPeriodEnd: r.cancelAtPeriodEnd,
  cancelledAt: iso(r.cancelledAt),
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
})

export async function insertSubscription(db: Db, tenantId: string, sub: Subscription): Promise<void> {
  await db.insert(subscriptions).values({ tenantId, id: sub.id, createdAt: new Date(sub.createdAt), ...subRow(sub) })
}

export async function updateSubscription(db: Db, tenantId: string, sub: Subscription): Promise<void> {
  await db
    .update(subscriptions)
    .set(subRow(sub))
    .where(and(eq(subscriptions.tenantId, tenantId), eq(subscriptions.id, sub.id)))
}

const subRow = (s: Subscription) => ({
  readerId: s.readerId,
  planId: s.planId,
  provider: s.provider,
  providerSubscriptionId: s.providerSubscriptionId,
  status: s.status,
  currentPeriodStart: s.currentPeriodStart ? new Date(s.currentPeriodStart) : null,
  currentPeriodEnd: s.currentPeriodEnd ? new Date(s.currentPeriodEnd) : null,
  cancelAtPeriodEnd: s.cancelAtPeriodEnd,
  cancelledAt: s.cancelledAt ? new Date(s.cancelledAt) : null,
  updatedAt: new Date(s.updatedAt),
})

export async function findSubscription(db: Db, tenantId: string, id: string): Promise<Subscription | null> {
  const [row] = await db.select().from(subscriptions).where(and(eq(subscriptions.tenantId, tenantId), eq(subscriptions.id, id)))
  return row ? toSubscription(row) : null
}

/** Por el identificador del proveedor, para conciliar lo que llega por webhook (§7.4). */
export async function findByProviderId(db: Db, tenantId: string, provider: PaymentProviderId, providerSubscriptionId: string): Promise<Subscription | null> {
  if (!providerSubscriptionId) return null
  const [row] = await db
    .select()
    .from(subscriptions)
    .where(and(eq(subscriptions.tenantId, tenantId), eq(subscriptions.provider, provider), eq(subscriptions.providerSubscriptionId, providerSubscriptionId)))
  return row ? toSubscription(row) : null
}

export async function listSubscriptionsByReader(db: Db, tenantId: string, readerId: string): Promise<Subscription[]> {
  const rows = await db
    .select()
    .from(subscriptions)
    .where(and(eq(subscriptions.tenantId, tenantId), eq(subscriptions.readerId, readerId)))
    .orderBy(desc(subscriptions.createdAt))
  return rows.map(toSubscription)
}

/** La suscripción que hoy da acceso: la que no está cerrada, de la más nueva a la más vieja. */
export async function findOpenSubscription(db: Db, tenantId: string, readerId: string): Promise<Subscription | null> {
  const rows = await db
    .select()
    .from(subscriptions)
    .where(and(eq(subscriptions.tenantId, tenantId), eq(subscriptions.readerId, readerId), inArray(subscriptions.status, ['pending', 'active', 'past_due', 'suspended', 'cancelled'])))
    .orderBy(desc(subscriptions.createdAt))
  const list = rows.map(toSubscription)
  // Con varias, la que da acceso ahora; si no hay, la última que existió.
  return list.find((s) => s.status === 'active' || s.status === 'past_due') ?? list.find((s) => s.status === 'cancelled') ?? list[0] ?? null
}

export async function listSubscriptions(db: Db, tenantId: string, status?: SubscriptionStatus): Promise<Subscription[]> {
  const rows = await db
    .select()
    .from(subscriptions)
    .where(status ? and(eq(subscriptions.tenantId, tenantId), eq(subscriptions.status, status)) : eq(subscriptions.tenantId, tenantId))
    .orderBy(desc(subscriptions.createdAt))
  return rows.map(toSubscription)
}

/** Suscripciones de planes que ya no existen o que se quieren desactivar en bloque (§10). */
export async function listSubscriptionsOfPlan(db: Db, tenantId: string, planId: string): Promise<number> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(subscriptions).where(and(eq(subscriptions.tenantId, tenantId), eq(subscriptions.planId, planId)))
  return row?.n ?? 0
}

// --- Pagos ---

const toTransaction = (r: typeof paymentTransactions.$inferSelect): PaymentTransaction => ({
  id: r.id,
  readerId: r.readerId,
  subscriptionId: r.subscriptionId,
  provider: r.provider as PaymentProviderId,
  providerTransactionId: r.providerTransactionId,
  amount: r.amount,
  currency: r.currency,
  status: r.status as TransactionStatus,
  eventType: r.eventType,
  providerEventId: r.providerEventId,
  occurredAt: r.occurredAt.toISOString(),
  createdAt: r.createdAt.toISOString(),
})

/**
 * Guarda el movimiento. Si ya existe uno con el mismo evento del proveedor, no hace nada: devuelve
 * false. Es la segunda barrera de idempotencia, además del registro del webhook (§7.4).
 */
export async function insertTransaction(db: Db, tenantId: string, tx: PaymentTransaction): Promise<boolean> {
  const rows = await db
    .insert(paymentTransactions)
    .values({
      tenantId,
      id: tx.id,
      readerId: tx.readerId,
      subscriptionId: tx.subscriptionId,
      provider: tx.provider,
      providerTransactionId: tx.providerTransactionId,
      amount: tx.amount,
      currency: tx.currency,
      status: tx.status,
      eventType: tx.eventType,
      providerEventId: tx.providerEventId,
      occurredAt: new Date(tx.occurredAt),
      createdAt: new Date(tx.createdAt),
    })
    .onConflictDoNothing()
    .returning({ id: paymentTransactions.id })
  return rows.length > 0
}

export async function listTransactionsByReader(db: Db, tenantId: string, readerId: string): Promise<PaymentTransaction[]> {
  const rows = await db
    .select()
    .from(paymentTransactions)
    .where(and(eq(paymentTransactions.tenantId, tenantId), eq(paymentTransactions.readerId, readerId)))
    .orderBy(desc(paymentTransactions.occurredAt))
  return rows.map(toTransaction)
}

export async function listTransactions(db: Db, tenantId: string, limit = 200): Promise<PaymentTransaction[]> {
  const rows = await db.select().from(paymentTransactions).where(eq(paymentTransactions.tenantId, tenantId)).orderBy(desc(paymentTransactions.occurredAt)).limit(limit)
  return rows.map(toTransaction)
}

// --- Webhooks ---

const toWebhookEvent = (r: typeof webhookEvents.$inferSelect): WebhookEvent => ({
  id: r.id,
  provider: r.provider as PaymentProviderId,
  providerEventId: r.providerEventId,
  eventType: r.eventType,
  receivedAt: r.receivedAt.toISOString(),
  processedAt: iso(r.processedAt),
  processingStatus: r.processingStatus as WebhookStatus,
  payload: r.payload,
  errorMessage: r.errorMessage,
})

/**
 * Registra el webhook. El índice único por proveedor + evento garantiza la idempotencia: si ya estaba,
 * devuelve null y quien llama no lo vuelve a procesar (§7.4).
 */
export async function insertWebhookEvent(
  db: Db,
  tenantId: string,
  event: { id: string; provider: PaymentProviderId; providerEventId: string; eventType: string; payload: unknown },
): Promise<WebhookEvent | null> {
  const rows = await db
    .insert(webhookEvents)
    .values({ tenantId, id: event.id, provider: event.provider, providerEventId: event.providerEventId, eventType: event.eventType, processingStatus: 'received', payload: event.payload })
    .onConflictDoNothing()
    .returning()
  return rows[0] ? toWebhookEvent(rows[0]) : null
}

export async function markWebhook(db: Db, id: string, status: WebhookStatus, errorMessage = ''): Promise<void> {
  await db
    .update(webhookEvents)
    .set({ processingStatus: status, processedAt: new Date(), errorMessage: errorMessage.slice(0, 500) })
    .where(eq(webhookEvents.id, id))
}

/** Para reintentar un evento fallido: vuelve a `received` y se procesa de nuevo (§7.4). */
export async function resetWebhook(db: Db, id: string): Promise<void> {
  await db.update(webhookEvents).set({ processingStatus: 'received', processedAt: null, errorMessage: '' }).where(eq(webhookEvents.id, id))
}

export async function listWebhookEvents(db: Db, tenantId: string, limit = 200): Promise<WebhookEvent[]> {
  const rows = await db.select().from(webhookEvents).where(eq(webhookEvents.tenantId, tenantId)).orderBy(desc(webhookEvents.receivedAt)).limit(limit)
  return rows.map(toWebhookEvent)
}

export async function findWebhookEvent(db: Db, tenantId: string, id: string): Promise<WebhookEvent | null> {
  const [row] = await db.select().from(webhookEvents).where(and(eq(webhookEvents.tenantId, tenantId), eq(webhookEvents.id, id)))
  return row ? toWebhookEvent(row) : null
}
