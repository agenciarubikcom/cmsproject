// Rutas de planes, suscripciones, pagos y webhooks (spec de usuarios, paywall y suscripciones, §5 a §7).
// Tres públicos distintos, con controles distintos:
// - `/api/public/plans`: el catálogo, sin sesión (solo lo que se puede comprar).
// - `/api/readers/...`: la cuenta del lector (su propia suscripción y sus movimientos).
// - `/api/subscriptions/...`: el panel de administración, con el permiso «Suscripciones».
// - `/api/webhooks/paypal`: lo llama el proveedor, no el navegador: se verifica la firma (§7.4).
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { accessFor, can } from '../../src/features/usuarios/access'
import { normalizePlanInput, validatePlan } from '../../src/features/suscripciones/model'
import type { SubscriptionPlan } from '../../src/features/suscripciones/types'
import { uid } from '../../src/lib/ids'
import { config } from '../config'
import { loadTaxonomy } from '../content/repo'
import type { RequireSession } from '../content/routes'
import type { Db } from '../db/client'
import * as readersRepo from '../lectores/repo'
import { readerSession } from '../lectores/session'
import { isSimulated } from '../pagos'
import type { PaymentProvider } from '../pagos'
import { defaultTenant } from '../users/repo'
import * as repo from './repo'
import { cancelMySubscription, handleWebhook, ingestEvent, mySubscription, publicPlans, retryWebhook, startSubscription } from './service'

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const body = (raw: unknown) => (raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {})

/** Límite del cuerpo del webhook: los eventos de PayPal son chicos. */
const WEBHOOK_BODY_LIMIT = 262_144

export function registerSubscriptionRoutes(app: FastifyInstance, db: Db, requireSession: RequireSession, provider: PaymentProvider) {
  const tenant = defaultTenant().id
  const session = readerSession(db)

  // --- Catálogo público (§6): solo los planes activos, sin datos internos del proveedor ---
  app.get('/api/public/plans', async () => ({ plans: await publicPlans(db, tenant) }))

  // --- La suscripción del lector (§7.3 y §7.5) ---

  app.get('/api/readers/subscription', async (req, reply) => {
    const reader = await session.readerOf(req)
    if (!reader) {
      session.clearCookie(reply)
      return reply.code(401).send({ error: 'Iniciá sesión de nuevo.' })
    }
    return { subscription: await mySubscription(db, tenant, reader.id) }
  })

  app.post('/api/readers/subscription', async (req, reply) => {
    const reader = await session.readerOf(req)
    if (!reader) {
      session.clearCookie(reply)
      return reply.code(401).send({ error: 'Iniciá sesión de nuevo.' })
    }
    const plan = await repo.findPlan(db, tenant, str(body(req.body).planId))
    if (!plan) return reply.code(404).send({ error: 'Ese plan no existe.' })
    const result = await startSubscription(db, tenant, reader, plan, provider, config.siteUrl)
    if ('error' in result) return reply.code(result.status).send({ error: result.error })
    return { approvalUrl: result.approvalUrl }
  })

  app.post('/api/readers/subscription/cancel', async (req, reply) => {
    const reader = await session.readerOf(req)
    if (!reader) {
      session.clearCookie(reply)
      return reply.code(401).send({ error: 'Iniciá sesión de nuevo.' })
    }
    const result = await cancelMySubscription(db, tenant, reader.id, provider)
    if (result.error) return reply.code(409).send({ error: result.error })
    return { ok: true }
  })

  /** Movimientos del propio lector: sirve de comprobante en su cuenta (§5). */
  app.get('/api/readers/payments', async (req, reply) => {
    const reader = await session.readerOf(req)
    if (!reader) {
      session.clearCookie(reply)
      return reply.code(401).send({ error: 'Iniciá sesión de nuevo.' })
    }
    return { payments: await repo.listTransactionsByReader(db, tenant, reader.id) }
  })

  // --- Simulador de pago (§7.2): solo existe en desarrollo, cuando no hay credenciales reales ---
  app.post('/api/readers/subscription/simulado', async (req, reply) => {
    if (!isSimulated(provider)) return reply.code(404).send({ error: 'No encontrado.' })
    const reader = await session.readerOf(req)
    if (!reader) {
      session.clearCookie(reply)
      return reply.code(401).send({ error: 'Iniciá sesión de nuevo.' })
    }
    const b = body(req.body)
    const reference = str(b.reference)
    const sub = await repo.findSubscription(db, tenant, reference)
    // Solo se puede resolver la propia: la referencia no sirve para tocar la suscripción de otro.
    if (!sub || sub.readerId !== reader.id) return reply.code(404).send({ error: 'Esa suscripción no existe.' })
    const events = str(b.decision) === 'rechazar' ? provider.decline(reference) : provider.approve(reference)
    // Los eventos entran por el MISMO camino que un webhook real: verificación incluida.
    for (const event of events) await ingestEvent(db, tenant, provider, event)
    return { ok: true }
  })

  // --- Webhook del proveedor (§7.4) ---
  // Necesita el cuerpo crudo para verificar la firma, así que este alcance guarda el texto tal cual
  // llegó en vez de interpretarlo. El navegador nunca llama acá.
  void app.register(async (scope) => {
    scope.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, payload, done) => done(null, payload))
    scope.post('/api/webhooks/paypal', { bodyLimit: WEBHOOK_BODY_LIMIT }, async (req, reply) => {
      const raw = typeof req.body === 'string' ? req.body : ''
      const result = await handleWebhook(db, tenant, provider, { headers: req.headers, rawBody: raw })
      if (result.status !== 200) return reply.code(result.status).send({ error: result.error })
      return { ok: true }
    })
  })

  // --- Administración (panel), con el permiso «Suscripciones» ---
  const allowed = async (req: FastifyRequest, reply: FastifyReply) => {
    const s = await requireSession(req, reply)
    if (!s) return null
    const access = accessFor(s.user, s.data, (await loadTaxonomy(db, s.tenantId)).categories)
    if (!can(access, 'suscripciones.gestionar')) {
      void reply.code(403).send({ error: 'Tu perfil no permite administrar suscripciones.' })
      return null
    }
    return s
  }

  app.get('/api/subscriptions/plans', async (req, reply) => {
    const s = await allowed(req, reply)
    if (!s) return
    return { plans: await repo.listPlans(db, s.tenantId), provider: { id: provider.id, label: provider.label, configured: provider.configured } }
  })

  app.post('/api/subscriptions/plans', async (req, reply) => {
    const s = await allowed(req, reply)
    if (!s) return
    const input = normalizePlanInput(req.body)
    const errors = validatePlan(input, await repo.planSlugsInUse(db, s.tenantId))
    if (Object.keys(errors).length) return reply.code(422).send({ errors })
    const at = new Date().toISOString()
    const plan: SubscriptionPlan = { id: uid('plan'), ...input, createdAt: at, updatedAt: at }
    await repo.insertPlan(db, s.tenantId, plan)
    return { plan }
  })

  app.put('/api/subscriptions/plans/:id', async (req, reply) => {
    const s = await allowed(req, reply)
    if (!s) return
    const id = (req.params as { id: string }).id
    const current = await repo.findPlan(db, s.tenantId, id)
    if (!current) return reply.code(404).send({ error: 'Ese plan ya no existe.' })
    const input = normalizePlanInput(req.body)
    const errors = validatePlan(input, await repo.planSlugsInUse(db, s.tenantId, id))
    if (Object.keys(errors).length) return reply.code(422).send({ errors })
    const plan: SubscriptionPlan = { ...current, ...input, updatedAt: new Date().toISOString() }
    await repo.updatePlan(db, s.tenantId, plan)
    return { plan }
  })

  app.delete('/api/subscriptions/plans/:id', async (req, reply) => {
    const s = await allowed(req, reply)
    if (!s) return
    const id = (req.params as { id: string }).id
    const current = await repo.findPlan(db, s.tenantId, id)
    if (!current) return reply.code(404).send({ error: 'Ese plan ya no existe.' })
    // Con historial no se borra: se desactiva, para no perder la trazabilidad (§10).
    if (await repo.planInUse(db, s.tenantId, id)) return reply.code(409).send({ error: 'Ese plan tiene suscripciones: desactivalo en lugar de borrarlo.' })
    await repo.deletePlan(db, s.tenantId, id)
    return { ok: true }
  })

  /** Suscripciones del medio, con el nombre y el mail del lector para poder reconocerlas. */
  app.get('/api/subscriptions', async (req, reply) => {
    const s = await allowed(req, reply)
    if (!s) return
    const [subs, plans] = await Promise.all([repo.listSubscriptions(db, s.tenantId), repo.listPlans(db, s.tenantId)])
    const readers = await readersRepo.listByIds(db, s.tenantId, [...new Set(subs.map((x) => x.readerId))])
    const byReader = new Map(readers.map((r) => [r.id, r]))
    const byPlan = new Map(plans.map((p) => [p.id, p]))
    return {
      plans,
      provider: { id: provider.id, label: provider.label, configured: provider.configured },
      subscriptions: subs.map((x) => {
        const reader = byReader.get(x.readerId)
        const plan = byPlan.get(x.planId)
        return {
          ...x,
          readerName: reader ? `${reader.firstName} ${reader.lastName}`.trim() : '',
          readerEmail: reader?.email ?? '',
          planName: plan?.name ?? '',
        }
      }),
    }
  })

  /** Movimientos del proveedor, para conciliar (§5). */
  app.get('/api/subscriptions/payments', async (req, reply) => {
    const s = await allowed(req, reply)
    if (!s) return
    const payments = await repo.listTransactions(db, s.tenantId)
    const readers = await readersRepo.listByIds(db, s.tenantId, [...new Set(payments.map((p) => p.readerId))])
    const byReader = new Map(readers.map((r) => [r.id, r]))
    return {
      payments: payments.map((p) => {
        const reader = byReader.get(p.readerId)
        return { ...p, readerName: reader ? `${reader.firstName} ${reader.lastName}`.trim() : '', readerEmail: reader?.email ?? '' }
      }),
    }
  })

  /** Eventos recibidos y su estado, para ver qué pasó y reintentar lo que falló (§7.4). */
  app.get('/api/subscriptions/webhooks', async (req, reply) => {
    const s = await allowed(req, reply)
    if (!s) return
    const events = await repo.listWebhookEvents(db, s.tenantId)
    const stats = { received: 0, processed: 0, failed: 0, ignored: 0 }
    for (const e of events) stats[e.processingStatus] += 1
    return { events, stats, provider: { id: provider.id, label: provider.label, configured: provider.configured } }
  })

  app.post('/api/subscriptions/webhooks/:id/retry', async (req, reply) => {
    const s = await allowed(req, reply)
    if (!s) return
    const result = await retryWebhook(db, s.tenantId, provider, (req.params as { id: string }).id)
    if (result.error) return reply.code(409).send({ error: result.error })
    return { ok: true }
  })
}
