// Rutas de las métricas (ADR 0038).
// - POST /api/public/hit: una página vista del sitio (sin sesión ni cookies). No cuenta robots ni
//   precargas; tope por dirección. La dirección y el navegador solo forman la huella del día (no se guardan).
// - GET /api/metrics y /api/metrics/notes: el resumen y las vistas por nota, con el permiso «Métricas».
import { createHash, randomBytes } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { isbot } from 'isbot'
import { accessFor, can } from '../../src/features/usuarios/access'
import type { RequireSession } from '../content/routes'
import { loadTaxonomy } from '../content/repo'
import type { Db } from '../db/client'
import { documents } from '../db/schema'
import { defaultTenant } from '../users/repo'
import { dayIn, deviceKind, PAGE_KINDS, REF_ID, referrerKind, type PageKind } from './classify'
import { metricsSummary, noteViews, purgeMetrics, recordHit } from './repo'

/** Visitas por dirección y minuto (una persona leyendo no llega; un script, sí). */
const HIT_LIMIT = 120

export function registerMetricsRoutes(app: FastifyInstance, db: Db, requireSession: RequireSession) {
  const tenant = defaultTenant().id

  // Zona horaria del medio (General › Identidad): el «día» de las métricas es el del medio.
  let zone = { value: 'America/Montevideo', at: 0 }
  const timeZone = async () => {
    if (Date.now() - zone.at < 300_000) return zone.value
    const [row] = await db.select({ data: documents.data }).from(documents).where(and(eq(documents.tenantId, tenant), eq(documents.module, 'general')))
    const tz = (row?.data as { identity?: { timezone?: unknown } } | undefined)?.identity?.timezone
    zone = { value: typeof tz === 'string' && tz ? tz : zone.value, at: Date.now() }
    return zone.value
  }

  // Valor secreto del día para la huella de los visitantes: cambia cada día y no se guarda en ningún lado.
  let salt = { day: '', value: '' }
  let lastPurge = ''
  const hits = new Map<string, { minute: number; count: number }>()

  app.post('/api/public/hit', { bodyLimit: 4096 }, async (req, reply) => {
    void reply.code(204)
    const ua = req.headers['user-agent'] ?? ''
    // Robots y precargas del navegador no son lectores.
    if (!ua || isbot(ua) || req.headers['sec-purpose'] || req.headers.purpose === 'prefetch') return reply.send()
    const minute = Math.floor(Date.now() / 60_000)
    const h = hits.get(req.ip)
    const n = h && h.minute === minute ? h.count + 1 : 1
    hits.set(req.ip, { minute, count: n })
    if (hits.size > 10_000) hits.clear()
    if (n > HIT_LIMIT) return reply.send()
    let body: unknown = req.body
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body)
      } catch {
        return reply.send()
      }
    }
    const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
    const kind = (PAGE_KINDS as readonly string[]).includes(String(b.kind)) ? (b.kind as PageKind) : 'otra'
    const refId = typeof b.refId === 'string' && REF_ID.test(b.refId) ? b.refId : ''
    let siteHost = ''
    try {
      siteHost = new URL(String(req.headers.origin ?? '')).hostname
    } catch {
      /* sin origen: no se puede saber si la página anterior era del sitio */
    }
    const day = dayIn(await timeZone())
    if (salt.day !== day) salt = { day, value: randomBytes(32).toString('hex') }
    const visitor = req.ip ? createHash('sha256').update(`${salt.value}|${req.ip}|${ua}`).digest('hex').slice(0, 32) : null
    try {
      await recordHit(db, tenant, { day, kind, refId, referrer: referrerKind(b.referrer, siteHost), device: deviceKind(ua), visitor })
      if (lastPurge !== day) {
        lastPurge = day
        await purgeMetrics(db, day)
      }
    } catch {
      /* una visita que no se pudo contar no rompe nada */
    }
    return reply.send()
  })

  const allowed = async (req: FastifyRequest, reply: Parameters<RequireSession>[1]) => {
    const s = await requireSession(req, reply)
    if (!s) return null
    const access = accessFor(s.user, s.data, (await loadTaxonomy(db, s.tenantId)).categories)
    if (!can(access, 'metricas.ver')) {
      void reply.code(403).send({ error: 'Tu perfil no permite ver las métricas.' })
      return null
    }
    return s
  }
  const daysBack = (n: number, today: string) => new Date(Date.parse(`${today}T00:00:00Z`) - (n - 1) * 86_400_000).toISOString().slice(0, 10)
  const rangeOf = (raw: unknown) => ([7, 30, 90] as const).find((n) => n === Number(raw)) ?? 30

  app.get('/api/metrics', async (req, reply) => {
    const s = await allowed(req, reply)
    if (!s) return
    const today = dayIn(await timeZone())
    reply.header('Cache-Control', 'no-store')
    return metricsSummary(db, s.tenantId, daysBack(rangeOf((req.query as { dias?: unknown } | null)?.dias), today), today)
  })

  app.get('/api/metrics/notes', async (req, reply) => {
    const s = await allowed(req, reply)
    if (!s) return
    const today = dayIn(await timeZone())
    reply.header('Cache-Control', 'no-store')
    return { days: 30, views: await noteViews(db, s.tenantId, daysBack(30, today)) }
  })
}
