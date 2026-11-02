// API local del CMS (ADR 0023). Etapa 1: salud, inicio de sesión real y usuarios y perfiles.
// Etapa 2: categorías, tags y notas (server/content). Etapa 3: archivos (server/media). Etapa 4: documentos (server/documents).
// Las reglas son las mismas del panel (features/usuarios): el servidor no confía en el navegador.
import cookie from '@fastify/cookie'
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify'
import { sql } from 'drizzle-orm'
import { passwordProblem } from '../src/features/usuarios/auth'
import { createDemoUsers } from '../src/features/usuarios/demo'
import { ALL_PERMISSIONS, deleteProblem, normalizeUser, ROLE_ORDER, rolePermissions, validateUser } from '../src/features/usuarios/model'
import type { CmsUser, PermissionId, RoleId, UsersData } from '../src/features/usuarios/types'
import { dummyHash, hashPassword, LoginLimiter, newSessionToken, originAllowed, SESSION_COOKIE, sessionId, verifyPassword } from './auth/security'
import { config } from './config'
import type { Db } from './db/client'
import * as repo from './users/repo'
import { registerContentRoutes } from './content/routes'
import { registerMediaRoutes } from './media/routes'
import { registerDocumentRoutes } from './documents/routes'
import { registerPublicRoutes } from './public/routes'
import { registerPreviewRoutes } from './preview/routes'
import { recordError } from './system/monitor'
import { registerSystemRoutes } from './system/routes'
import { registerMetricsRoutes } from './metrics/routes'
import { createMailer } from './mail/mailer'
import { registerDevMailRoutes } from './mail/routes'
import { registerReaderRoutes } from './lectores/routes'
import { createPaymentProvider } from './pagos'
import type { PaymentProvider } from './pagos'
import { registerSubscriptionRoutes } from './suscripciones/routes'
import { MediaFiles } from './media/repo'

interface Session {
  id: string
  tenantId: string
  user: CmsUser
  data: UsersData
  mustChange: boolean
}

const LOGIN_FAIL = 'Mail o contraseña incorrectos.'
const str = (v: unknown) => (typeof v === 'string' ? v : '')

export function buildApp(db: Db, opts: { logger?: boolean; mediaDir?: string; backupDir?: string; paymentProvider?: PaymentProvider } = {}) {
  // La dirección del lector la manda el servidor del sitio (X-Forwarded-For, que siempre reemplaza): solo
  // se le cree si el pedido viene de esta misma máquina (ADR 0037).
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 1_048_576, trustProxy: ['127.0.0.1', '::1'] })
  const limiter = new LoginLimiter()
  const tenant = repo.defaultTenant()
  let tenantReady: Promise<void> | null = null
  const ready = () => (tenantReady ??= repo.ensureTenant(db, tenant))

  void app.register(cookie)

  // Cambios solo desde el panel (control de origen; la cookie además es SameSite=Lax).
  app.addHook('onRequest', async (req, reply) => {
    if (!originAllowed(req.method, req.headers.origin, config.allowedOrigins)) return reply.code(403).send({ error: 'Origen no permitido.' })
  })
  app.addHook('onSend', async (_req, reply) => {
    // Los datos no se guardan en caché; los archivos de la biblioteca ponen la suya.
    if (!reply.getHeader('Cache-Control')) reply.header('Cache-Control', 'no-store')
    reply.header('X-Content-Type-Options', 'nosniff')
  })

  const setCookie = (reply: FastifyReply, token: string) =>
    reply.setCookie(SESSION_COOKIE, token, { path: config.cookiePath, httpOnly: true, sameSite: 'lax', secure: config.secureCookies, maxAge: config.sessionHours * 3600 })
  // También la de antes de ADR 0033 (con `path: '/'`), para que no quede ninguna.
  const clearCookie = (reply: FastifyReply) => {
    reply.clearCookie(SESSION_COOKIE, { path: config.cookiePath })
    if (config.cookiePath !== '/') reply.clearCookie(SESSION_COOKIE, { path: '/' })
  }

  const mayLogIn = (u: CmsUser, creds: Map<string, unknown>) => Boolean(u.email) && u.status !== 'bloqueado' && creds.has(u.id)

  /** Sesión válida de quien sigue pudiendo entrar, o null. */
  async function sessionOf(req: FastifyRequest): Promise<Session | null> {
    const token = req.cookies[SESSION_COOKIE]
    if (!token) return null
    const s = await repo.findSession(db, sessionId(token))
    if (!s) return null
    const data = await repo.loadUsersData(db, s.tenantId)
    const creds = await repo.credentialMap(db, s.tenantId)
    const user = data.users.find((u) => u.id === s.userId)
    if (!user || !mayLogIn(user, creds)) return null
    return { id: s.id, tenantId: s.tenantId, user, data, mustChange: creds.get(user.id)?.mustChange ?? false }
  }

  async function requireSession(req: FastifyRequest, reply: FastifyReply): Promise<Session | null> {
    const s = await sessionOf(req)
    if (!s) {
      clearCookie(reply)
      await reply.code(401).send({ error: 'Iniciá sesión de nuevo.' })
      return null
    }
    // Con una contraseña provisoria solo se puede cambiarla (como en el panel).
    if (s.mustChange && !req.url.startsWith('/api/auth/')) {
      await reply.code(403).send({ error: 'Elegí una contraseña propia antes de seguir.' })
      return null
    }
    return s
  }

  const canManage = (s: Session) => rolePermissions(s.data.roles, s.user.role).includes('usuarios.gestionar')

  async function startSession(reply: FastifyReply, userId: string) {
    const { token, id } = newSessionToken()
    await repo.createSession(db, tenant.id, userId, id, config.sessionHours)
    setCookie(reply, token)
  }

  // --- Salud ---
  app.get('/api/health', async () => {
    await db.execute(sql`select 1`)
    return { ok: true, db: true }
  })

  // --- Inicio de sesión ---
  app.get('/api/auth/state', async (req) => {
    await ready()
    const data = await repo.loadUsersData(db, tenant.id)
    const creds = await repo.credentialMap(db, tenant.id)
    const candidates = data.users.filter((u) => u.role === 'propietario' && u.email && u.status !== 'bloqueado')
    const needsSetup = !candidates.some((u) => creds.has(u.id))
    const s = await sessionOf(req)
    if (s) return { status: 'in', user: s.user, mustChange: s.mustChange, setupCandidates: [] }
    return { status: needsSetup ? 'setup' : 'anon', user: null, mustChange: false, setupCandidates: needsSetup ? candidates : [] }
  })

  app.post('/api/auth/setup', async (req, reply) => {
    await ready()
    const body = (req.body ?? {}) as Record<string, unknown>
    const data = await repo.loadUsersData(db, tenant.id)
    const creds = await repo.credentialMap(db, tenant.id)
    const candidates = data.users.filter((u) => u.role === 'propietario' && u.email && u.status !== 'bloqueado')
    const owner = candidates.find((u) => u.id === str(body.userId))
    if (candidates.some((u) => creds.has(u.id)) || !owner) return reply.code(409).send({ error: 'El acceso ya está configurado: iniciá sesión.' })
    const password = str(body.password)
    const problem = passwordProblem(password, owner)
    if (problem) return reply.code(422).send({ error: problem })
    await repo.setCredential(db, tenant.id, owner.id, await hashPassword(password), false)
    if (owner.status !== 'activo') await repo.upsertUser(db, tenant.id, { ...owner, status: 'activo', updatedAt: new Date().toISOString() })
    await startSession(reply, owner.id)
    return { ok: true }
  })

  app.post('/api/auth/login', async (req, reply) => {
    await ready()
    const body = (req.body ?? {}) as Record<string, unknown>
    const email = str(body.email).trim().toLowerCase().slice(0, 200)
    const password = str(body.password).slice(0, 256)
    const key = `${req.ip}|${email}`
    const wait = limiter.waitSeconds(key)
    if (wait) return reply.code(429).send({ error: `Demasiados intentos. Probá de nuevo en ${wait} segundos.` })
    const data = await repo.loadUsersData(db, tenant.id)
    const creds = await repo.credentialMap(db, tenant.id)
    const user = email ? data.users.find((u) => u.email === email) : undefined
    const cred = user ? creds.get(user.id) : undefined
    // Se verifica igual aunque el mail no exista, y el mensaje es el mismo: no revela quién tiene cuenta.
    const ok = cred ? await verifyPassword(cred.hash, password) : (await verifyPassword(await dummyHash(), password), false)
    if (!ok || !user) {
      limiter.fail(key)
      return reply.code(401).send({ error: LOGIN_FAIL })
    }
    if (user.status === 'bloqueado') return reply.code(403).send({ error: 'Tu usuario está bloqueado. Hablá con quien administra el CMS.' })
    limiter.succeed(key)
    if (user.status === 'invitado') await repo.upsertUser(db, tenant.id, { ...user, status: 'activo', updatedAt: new Date().toISOString() })
    await startSession(reply, user.id)
    return { ok: true }
  })

  app.post('/api/auth/logout', async (req, reply) => {
    const token = req.cookies[SESSION_COOKIE]
    if (token) await repo.deleteSession(db, sessionId(token))
    clearCookie(reply)
    return { ok: true }
  })

  app.post('/api/auth/password', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    const body = (req.body ?? {}) as Record<string, unknown>
    const current = str(body.current)
    const next = str(body.next)
    const cred = (await repo.credentialMap(db, s.tenantId)).get(s.user.id)
    if (!cred || !(await verifyPassword(cred.hash, current))) return reply.code(422).send({ error: 'La contraseña actual no es correcta.' })
    const problem = passwordProblem(next, s.user)
    if (problem) return reply.code(422).send({ error: problem })
    if (await verifyPassword(cred.hash, next)) return reply.code(422).send({ error: 'Elegí una contraseña distinta de la actual.' })
    await repo.setCredential(db, s.tenantId, s.user.id, await hashPassword(next), false)
    await repo.deleteOtherSessions(db, s.tenantId, s.user.id, s.id)
    return { ok: true }
  })

  // --- Usuarios y perfiles ---
  app.get('/api/users', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    const creds = await repo.credentialMap(db, s.tenantId)
    return { users: s.data.users, roles: s.data.roles, review: s.data.review, withPassword: [...creds.keys()] }
  })

  app.put('/api/users/:id', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    const now = new Date().toISOString()
    const raw = (req.body ?? {}) as Record<string, unknown>
    const id = (req.params as { id: string }).id
    const u = normalizeUser({ ...raw, id }, now)
    if (!u) return reply.code(422).send({ errors: { name: 'Faltan datos del usuario.' } })
    // Se valida lo que se escribió (la normalización descartaría en silencio un mail inválido).
    const typed: CmsUser = { ...u, name: str(raw.name).trim(), email: str(raw.email).trim().toLowerCase(), photo: str(raw.photo), photoAlt: str(raw.photoAlt).trim(), bio: str(raw.bio).trim() }
    const prev = s.data.users.find((x) => x.id === id)
    // Sin permiso de administrar usuarios, solo los datos propios (no perfil, estado ni secciones).
    if (!canManage(s) && (typed.id !== s.user.id || !prev || prev.role !== typed.role || prev.status !== typed.status || prev.categoryIds.join() !== typed.categoryIds.join())) {
      return reply.code(403).send({ errors: { role: 'Tu perfil no permite cambiar estos datos.' } })
    }
    const errors = validateUser(typed, s.data.users, s.user)
    if (Object.keys(errors).length) return reply.code(422).send({ errors })
    const clean = normalizeUser({ ...typed, createdAt: prev?.createdAt ?? now, updatedAt: now }, now)!
    await repo.upsertUser(db, s.tenantId, clean)
    return { ok: true, user: clean }
  })

  app.delete('/api/users/:id', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    const user = s.data.users.find((u) => u.id === (req.params as { id: string }).id)
    if (!user) return reply.code(404).send({ error: 'Ese usuario ya no existe.' })
    if (!canManage(s)) return reply.code(403).send({ error: 'Tu perfil no permite eliminar usuarios.' })
    const problem = deleteProblem(user, s.data.users, s.user)
    if (problem) return reply.code(422).send({ error: problem })
    await repo.deleteUser(db, s.tenantId, user.id)
    return { ok: true }
  })

  app.put('/api/roles/:role', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    const role = (req.params as { role: string }).role as RoleId
    if (role === 'propietario' || !ROLE_ORDER.includes(role) || !canManage(s)) return reply.code(403).send({ error: 'No se puede cambiar ese perfil.' })
    const list = (req.body as { permissions?: unknown } | null)?.permissions
    const permissions = ALL_PERMISSIONS.filter((p) => Array.isArray(list) && list.includes(p)) as PermissionId[]
    await repo.setRole(db, s.tenantId, role, permissions)
    return { ok: true }
  })

  app.delete('/api/reviews/:id', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    if (!canManage(s)) return reply.code(403).send({ error: 'Tu perfil no permite revisar usuarios.' })
    await repo.deleteReview(db, s.tenantId, (req.params as { id: string }).id)
    return { ok: true }
  })

  /** Contraseña provisoria para otra persona; vacía = quitarle el acceso. */
  app.post('/api/users/:id/password', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    const user = s.data.users.find((u) => u.id === (req.params as { id: string }).id)
    if (!user) return reply.code(404).send({ error: 'Ese usuario ya no existe.' })
    if (!canManage(s)) return reply.code(403).send({ error: 'Tu perfil no permite cambiar contraseñas de otros.' })
    if (user.id === s.user.id) return reply.code(422).send({ error: 'Tu contraseña se cambia en Mis datos.' })
    if (user.role === 'propietario' && s.user.role !== 'propietario') return reply.code(403).send({ error: 'Solo un propietario puede cambiar el acceso de otro propietario.' })
    const password = str((req.body as { password?: unknown } | null)?.password)
    if (!password) {
      await repo.deleteCredential(db, s.tenantId, user.id)
      return { ok: true }
    }
    if (!user.email) return reply.code(422).send({ error: 'Para darle acceso, primero cargale un mail.' })
    const problem = passwordProblem(password, user)
    if (problem) return reply.code(422).send({ error: problem })
    await repo.setCredential(db, s.tenantId, user.id, await hashPassword(password), true)
    return { ok: true }
  })

  /** Agrega los autores de ejemplo que falten (los usan las notas de ejemplo). */
  app.post('/api/users/demo', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    const ids = new Set(s.data.users.map((u) => u.id))
    const emails = new Set(s.data.users.map((u) => u.email).filter(Boolean))
    for (const u of createDemoUsers().filter((x) => !ids.has(x.id))) await repo.upsertUser(db, s.tenantId, emails.has(u.email) ? { ...u, email: '' } : u)
    return { ok: true }
  })

  // --- Etapa 2: categorías, tags y notas ---
  registerContentRoutes(app, db, requireSession)
  // --- Etapa 3: archivos ---
  const mediaFiles = new MediaFiles(opts.mediaDir ?? config.mediaDir)
  registerMediaRoutes(app, db, requireSession, mediaFiles)
  // --- Etapa 4: Portada, plantillas, módulos, menús, banners y General (documentos) ---
  registerDocumentRoutes(app, db, requireSession)
  // --- Sitio público (ADR 0025): solo lectura, sin sesión, solo lo publicado ---
  registerPublicRoutes(app, db, mediaFiles)
  // --- Vista previa de notas sin publicar, con enlace (ADR 0031) ---
  registerPreviewRoutes(app, db, requireSession)
  // --- Monitoreo: estado, registro de errores y errores del navegador (ADR 0037) ---
  registerSystemRoutes(app, db, requireSession, { mediaDir: opts.mediaDir ?? config.mediaDir, backupDir: opts.backupDir ?? config.backupDir })
  // --- Métricas propias del sitio, sin cookies (ADR 0038) ---
  registerMetricsRoutes(app, db, requireSession)
  // --- Correo de la cuenta de lector: buzón de desarrollo mientras no haya servidor de correo ---
  const mailer = createMailer()
  registerDevMailRoutes(app, mailer)
  // --- Cuentas de lector del sitio (spec de usuarios, paywall y suscripciones, etapa 1) ---
  registerReaderRoutes(app, db, mailer)
  // --- Planes, suscripciones y pagos (etapa 2): con credenciales de PayPal o el simulador local ---
  const paymentProvider = opts.paymentProvider ?? createPaymentProvider()
  registerSubscriptionRoutes(app, db, requireSession, paymentProvider)

  app.setErrorHandler((err, req, reply) => {
    app.log.error(err)
    // Sin detalles internos (podrían incluir datos de la base).
    const code = (err as { statusCode?: number }).statusCode
    const client = typeof code === 'number' && code >= 400 && code < 500
    // Los errores del servidor quedan en el registro (Estado del sistema), con la ruta y no la dirección
    // exacta (que puede llevar ids).
    if (!client) void recordError(db, { source: 'api', message: err instanceof Error ? err.message : String(err), detail: err instanceof Error ? (err.stack ?? '') : '', path: `${req.method} ${req.routeOptions?.url ?? req.url}` })
    void reply.code(client ? code : 500).send({ error: client ? 'Pedido inválido.' : 'Error del servidor.' })
  })

  return app
}
