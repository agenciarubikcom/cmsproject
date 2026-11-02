// Servicio de suscripciones (spec de usuarios, paywall y suscripciones, §5 a §7). Es el único lugar
// donde el ciclo de vida de una suscripción cambia: abrirla, cancelarla y aplicar los eventos
// verificados del proveedor. El paywall (etapa 3) no consulta al proveedor: consulta este estado (§14).
import { periodEnd, subscriptionGrantsAccess, type PublicPlan } from '../../src/features/suscripciones/model'
import type { PaymentTransaction, Subscription, SubscriptionPlan, SubscriptionStatus, SubscriptionPublic } from '../../src/features/suscripciones/types'
import type { Reader } from '../../src/features/lectores/types'
import { uid } from '../../src/lib/ids'
import { config } from '../config'
import type { Db } from '../db/client'
import { eventIdentity } from '../pagos/events'
import type { PaymentProvider, ProviderEvent, WebhookRequest } from '../pagos/provider'
import * as repo from './repo'

const now = () => new Date().toISOString()
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})

export const planPublic = (p: SubscriptionPlan): PublicPlan => ({
  id: p.id,
  slug: p.slug,
  name: p.name,
  description: p.description,
  price: p.price,
  currency: p.currency,
  billingInterval: p.billingInterval,
  billingIntervalCount: p.billingIntervalCount,
  benefits: p.benefits,
})

/** Catálogo del sitio: solo los planes activos y comprables (§6). */
export async function publicPlans(db: Db, tenantId: string): Promise<PublicPlan[]> {
  return (await repo.listActivePlans(db, tenantId)).map(planPublic)
}

/** La suscripción que el lector ve en su cuenta, con su plan (§7.5). */
export async function mySubscription(db: Db, tenantId: string, readerId: string): Promise<SubscriptionPublic | null> {
  const sub = await repo.findOpenSubscription(db, tenantId, readerId)
  if (!sub) return null
  const plan = await repo.findPlan(db, tenantId, sub.planId)
  if (!plan) return null
  return {
    id: sub.id,
    plan,
    status: sub.status,
    currentPeriodStart: sub.currentPeriodStart,
    currentPeriodEnd: sub.currentPeriodEnd,
    cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
    cancelledAt: sub.cancelledAt,
    createdAt: sub.createdAt,
  }
}

/** ¿El lector tiene acceso hoy por su suscripción? (la usará el paywall, §8.3) */
export async function readerHasAccess(db: Db, tenantId: string, readerId: string, at = now()): Promise<boolean> {
  const sub = await repo.findOpenSubscription(db, tenantId, readerId)
  return sub ? subscriptionGrantsAccess(sub, at, config.subscriptionGraceDays) : false
}

/**
 * ¿Puede el lector ver una nota de suscriptores? (paywall, §8.3 y §14). Con un plan concreto, además del
 * derecho vigente tiene que coincidir el plan: la nota puede pedir uno en particular.
 */
export async function readerHasAccessTo(db: Db, tenantId: string, readerId: string, planId = '', at = now()): Promise<boolean> {
  const sub = await repo.findOpenSubscription(db, tenantId, readerId)
  if (!sub || (planId && sub.planId !== planId)) return false
  return subscriptionGrantsAccess(sub, at, config.subscriptionGraceDays)
}

export type StartOutcome = { approvalUrl: string } | { error: string; status: number }

/**
 * Abre una suscripción (§7.3): primero la registra local en `pending`, después la crea en el proveedor
 * y guarda su identificador. La vuelta del navegador NO activa nada: el acceso se concede cuando llega
 * y se verifica el webhook.
 */
export async function startSubscription(db: Db, tenantId: string, reader: Reader, plan: SubscriptionPlan, provider: PaymentProvider, siteUrl: string): Promise<StartOutcome> {
  if (!plan.isActive) return { error: 'Ese plan no está disponible.', status: 409 }
  if (provider.id === 'paypal' && !plan.providerPlanId) return { error: 'Ese plan todavía no está listo para pagar. Probá más tarde.', status: 409 }
  const open = await repo.findOpenSubscription(db, tenantId, reader.id)
  if (open && (open.status === 'pending' || subscriptionGrantsAccess(open, now(), config.subscriptionGraceDays))) {
    return { error: 'Ya tenés una suscripción en curso. Podés verla en tu cuenta.', status: 409 }
  }
  const at = now()
  const base: Subscription = {
    id: uid('sub'),
    readerId: reader.id,
    planId: plan.id,
    provider: provider.id,
    providerSubscriptionId: '',
    status: 'pending',
    currentPeriodStart: '',
    currentPeriodEnd: '',
    cancelAtPeriodEnd: false,
    cancelledAt: '',
    createdAt: at,
    updatedAt: at,
  }
  await repo.insertSubscription(db, tenantId, base)
  try {
    const created = await provider.createSubscription({
      reference: base.id,
      plan,
      readerEmail: reader.email,
      returnUrl: `${siteUrl}/cuenta/suscripcion`,
      cancelUrl: `${siteUrl}/suscripcion?estado=cancelado`,
    })
    await repo.updateSubscription(db, tenantId, { ...base, providerSubscriptionId: created.providerSubscriptionId, updatedAt: now() })
    return { approvalUrl: created.approvalUrl }
  } catch {
    // No se pudo abrir en el proveedor: se descarta la local para no dejar una suscripción colgada.
    await repo.updateSubscription(db, tenantId, { ...base, status: 'expired', updatedAt: now() })
    return { error: 'No pudimos abrir el pago. Probá de nuevo en un rato.', status: 502 }
  }
}

/**
 * Baja desde el área personal (§7.5). El acceso se conserva hasta el fin del período ya abonado: por eso
 * la suscripción queda `cancelled` con `cancelAtPeriodEnd`, y el estado local es el que decide el paywall.
 */
export async function cancelMySubscription(db: Db, tenantId: string, readerId: string, provider: PaymentProvider): Promise<{ error?: string }> {
  const open = await repo.findOpenSubscription(db, tenantId, readerId)
  if (!open) return { error: 'No tenés una suscripción para cancelar.' }
  if (open.status === 'cancelled' || open.status === 'expired') return { error: 'Tu suscripción ya está dada de baja.' }
  // Todavía no existe en el proveedor (nunca se aprobó): alcanza con cerrarla acá.
  if (open.status !== 'pending' && open.providerSubscriptionId) {
    try {
      await provider.cancelSubscription(open.providerSubscriptionId, true)
    } catch {
      return { error: 'No pudimos avisarle al medio de pago. Probá de nuevo en un rato.' }
    }
  }
  const at = now()
  await repo.updateSubscription(db, tenantId, { ...open, status: 'cancelled', cancelAtPeriodEnd: true, cancelledAt: open.cancelledAt || at, updatedAt: at })
  return {}
}

// --- Eventos del proveedor (§7.4) ---

/** Estados de los que ya no se vuelve: un evento atrasado no puede resucitar una suscripción cerrada. */
const TERMINAL: SubscriptionStatus[] = ['cancelled', 'expired']

/** Lo mínimo del evento que se guarda: sin secretos ni datos de tarjetas (§5). */
function payloadToStore(raw: unknown): unknown {
  const e = obj(raw)
  const r = obj(e.resource)
  const billing = obj(r.billing_info)
  const amount = obj(r.amount)
  return {
    id: e.id ?? '',
    event_type: e.event_type ?? '',
    create_time: e.create_time ?? '',
    resource_type: e.resource_type ?? '',
    // Se conserva la forma que lee `fromProviderEvent`, para poder reprocesar el evento guardado.
    resource: {
      id: r.id ?? '',
      status: r.status ?? '',
      billing_agreement_id: r.billing_agreement_id ?? '',
      start_time: r.start_time ?? '',
      billing_info: { next_billing_time: billing.next_billing_time ?? '' },
      amount: { total: amount.total ?? '', currency: amount.currency ?? '' },
    },
  }
}

/** Aplica un evento ya verificado al estado local. Es idempotente: los repetidos no vuelven a entrar. */
async function applyEvent(db: Db, tenantId: string, provider: PaymentProvider, event: ProviderEvent): Promise<void> {
  const sub = await repo.findByProviderId(db, tenantId, provider.id, event.providerSubscriptionId)
  if (!sub) throw new Error(`No hay suscripción para ${event.providerSubscriptionId}.`)
  const plan = await repo.findPlan(db, tenantId, sub.planId)
  const at = now()
  const next: Subscription = { ...sub, updatedAt: at }

  // Cambio de estado, salvo que venga atrasado y quiera revivir algo ya cerrado.
  if (event.status && !(TERMINAL.includes(sub.status) && event.status === 'active')) next.status = event.status

  // Un cobro exitoso renueva el período. Si el evento no trae período explícito y el actual ya venció,
  // se corre hacia adelante una frecuencia del plan (es el caso de la renovación automática).
  if (event.payment?.status === 'completed' && plan) {
    const end = Date.parse(sub.currentPeriodEnd)
    if (!sub.currentPeriodEnd || !Number.isFinite(end) || end <= Date.parse(event.occurredAt)) {
      const from = Number.isFinite(end) && end > 0 ? sub.currentPeriodEnd : event.occurredAt
      next.currentPeriodStart = from
      next.currentPeriodEnd = periodEnd(from, plan)
    }
  }
  if (event.periodStart) next.currentPeriodStart = event.periodStart
  if (event.periodEnd) next.currentPeriodEnd = event.periodEnd
  if (event.cancelAtPeriodEnd) {
    next.cancelAtPeriodEnd = true
    next.cancelledAt = sub.cancelledAt || at
  }
  await repo.updateSubscription(db, tenantId, next)

  if (event.payment) {
    const tx: PaymentTransaction = {
      id: uid('pay'),
      readerId: sub.readerId,
      subscriptionId: sub.id,
      provider: provider.id,
      providerTransactionId: event.payment.id || event.id,
      amount: event.payment.amount,
      currency: event.payment.currency,
      status: event.payment.status,
      eventType: event.type,
      providerEventId: event.id,
      occurredAt: event.occurredAt,
      createdAt: at,
    }
    // Si ya estaba registrado, no se duplica: segunda barrera de idempotencia (§7.4).
    await repo.insertTransaction(db, tenantId, tx)
  }
}

export interface IngestResult {
  ok: boolean
  /** El evento ya se había procesado antes. */
  repeated?: boolean
  /** El evento llegó bien pero no lo manejamos. */
  ignored?: boolean
  error?: string
}

/** Interpreta el cuerpo y aplica el cambio, dejando el registro del webhook en su estado final. */
async function applyAndMark(db: Db, tenantId: string, provider: PaymentProvider, raw: unknown, webhookId: string): Promise<IngestResult> {
  const event = provider.processWebhookEvent(raw)
  if (!event) {
    await repo.markWebhook(db, webhookId, 'ignored')
    return { ok: true, ignored: true }
  }
  try {
    await applyEvent(db, tenantId, provider, event)
    await repo.markWebhook(db, webhookId, 'processed')
    return { ok: true }
  } catch (err) {
    await repo.markWebhook(db, webhookId, 'failed', err instanceof Error ? err.message : String(err))
    return { ok: false, error: 'No se pudo aplicar el evento.' }
  }
}

/**
 * Camino común de un evento: se registra (idempotente) y se aplica. Lo usan tanto el webhook real como
 * el simulador, así el recorrido que se prueba en desarrollo es el que corre en producción.
 */
export async function ingestEvent(db: Db, tenantId: string, provider: PaymentProvider, raw: unknown): Promise<IngestResult> {
  const { id: providerEventId, type } = eventIdentity(raw)
  if (!providerEventId) return { ok: false, error: 'Evento sin identificador.' }
  const registered = await repo.insertWebhookEvent(db, tenantId, { id: uid('wh'), provider: provider.id, providerEventId, eventType: type, payload: payloadToStore(raw) })
  // Ya estaba registrado: se responde bien y no se vuelve a aplicar (§7.4).
  if (!registered) return { ok: true, repeated: true }
  return applyAndMark(db, tenantId, provider, raw, registered.id)
}

/** Webhook entrante: se verifica la firma con el mecanismo oficial y después se procesa (§7.4). */
export async function handleWebhook(db: Db, tenantId: string, provider: PaymentProvider, request: WebhookRequest): Promise<{ status: number; error?: string }> {
  if (!(await provider.verifyWebhook(request))) return { status: 401, error: 'Firma inválida.' }
  let raw: unknown
  try {
    raw = JSON.parse(request.rawBody)
  } catch {
    return { status: 400, error: 'Cuerpo inválido.' }
  }
  // Un evento sin identificador no se puede aplicar ni recordar: es un pedido mal formado, no un fallo.
  if (!eventIdentity(raw).id) return { status: 400, error: 'Evento sin identificador.' }
  const result = await ingestEvent(db, tenantId, provider, raw)
  if (!result.ok) return { status: 500, error: result.error }
  return { status: 200 }
}

/** Reintenta un evento fallido: se vuelve a aplicar el mismo cuerpo guardado (§7.4). */
export async function retryWebhook(db: Db, tenantId: string, provider: PaymentProvider, id: string): Promise<{ error?: string }> {
  const stored = await repo.findWebhookEvent(db, tenantId, id)
  if (!stored) return { error: 'Ese evento no existe.' }
  if (stored.processingStatus !== 'failed') return { error: 'Solo se pueden reintentar los eventos fallidos.' }
  await repo.resetWebhook(db, stored.id)
  const result = await applyAndMark(db, tenantId, provider, stored.payload, stored.id)
  if (!result.ok) return { error: result.error }
  return {}
}
