// Rutas del monitoreo (ADR 0037).
// - GET /api/healthz: para un monitor externo (UptimeRobot, Cloudflare). Sin sesión y sin datos internos:
//   200 si todo anda; 503 y qué falla (base caída o disco casi lleno).
// - GET /api/system/status y DELETE /api/system/errors: el estado detallado y el registro de errores, con
//   el permiso «Ver el estado del sistema».
// - POST /api/public/client-error: errores del navegador (sitio y panel), con un tope por dirección.
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { accessFor, can } from '../../src/features/usuarios/access'
import type { RequireSession } from '../content/routes'
import { loadTaxonomy } from '../content/repo'
import type { Db } from '../db/client'
import { errorEvents } from '../db/schema'
import { ERROR_LIMITS, healthProblems, recordError, systemStatus } from './monitor'

/** Errores del navegador por dirección y minuto (para que nadie llene el registro). */
const CLIENT_LIMIT = 20

export function registerSystemRoutes(app: FastifyInstance, db: Db, requireSession: RequireSession, opts: { mediaDir: string; backupDir: string }) {
  app.get('/api/healthz', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store')
    const problems = await healthProblems(db, opts.mediaDir)
    return problems.length ? reply.code(503).send({ status: 'error', problems }) : { status: 'ok' }
  })

  const allowed = async (req: FastifyRequest, reply: Parameters<RequireSession>[1]) => {
    const s = await requireSession(req, reply)
    if (!s) return null
    const access = accessFor(s.user, s.data, (await loadTaxonomy(db, s.tenantId)).categories)
    if (!can(access, 'sistema.ver')) {
      void reply.code(403).send({ error: 'Tu perfil no permite ver el estado del sistema.' })
      return null
    }
    return s
  }

  app.get('/api/system/status', async (req, reply) => {
    if (!(await allowed(req, reply))) return
    reply.header('Cache-Control', 'no-store')
    return systemStatus(db, opts)
  })

  app.delete('/api/system/errors', async (req, reply) => {
    if (!(await allowed(req, reply))) return
    await db.delete(errorEvents)
    return { ok: true }
  })

  const hits = new Map<string, { minute: number; count: number }>()
  app.post('/api/public/client-error', { bodyLimit: 8192 }, async (req, reply) => {
    const minute = Math.floor(Date.now() / 60_000)
    const h = hits.get(req.ip)
    const n = h && h.minute === minute ? h.count + 1 : 1
    hits.set(req.ip, { minute, count: n })
    if (hits.size > 5000) hits.clear()
    if (n > CLIENT_LIMIT) return reply.code(429).send({ error: 'Demasiados pedidos.' })
    // sendBeacon manda texto: se acepta JSON como objeto o como texto.
    let body = req.body as Record<string, unknown> | string | null
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body) as Record<string, unknown>
      } catch {
        body = null
      }
    }
    const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
    const source = b.source === 'panel' ? 'panel' : 'sitio'
    const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
    if (!text(b.message, ERROR_LIMITS.message)) return reply.code(204).send()
    await recordError(db, { source, message: text(b.message, ERROR_LIMITS.message), detail: text(b.detail, ERROR_LIMITS.detail), path: text(b.path, ERROR_LIMITS.path) })
    return reply.code(204).send()
  })
}
