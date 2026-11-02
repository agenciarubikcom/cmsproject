// Autenticación de lectores (spec de usuarios, paywall y suscripciones, §4). Prefijo `/api/readers`
// para no mezclarla con la del panel (`/api/auth`, que es del personal del CMS): son dos públicos
// distintos, con su propia cookie y su propia tabla.
// - La contraseña se guarda solo como hash Argon2id; los tokens, solo como su SHA-256 y de un solo uso.
// - El estado de la cuenta lo decide el servidor: el navegador nunca dice que un mail está verificado.
// - Los mensajes de error no permiten averiguar quién tiene cuenta (§4.2).
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { passwordProblem } from '../../src/features/usuarios/auth'
import { canReaderSignIn, normalizeEmail, normalizeRegistration, readerPublic, validateRegistration } from '../../src/features/lectores/model'
import type { Reader, ReaderTokenPurpose } from '../../src/features/lectores/types'
import { uid } from '../../src/lib/ids'
import { dummyHash, hashPassword, LoginLimiter, newSessionToken, sessionId, verifyPassword } from '../auth/security'
import { config } from '../config'
import type { Db } from '../db/client'
import type { Mailer } from '../mail/mailer'
import { passwordResetMail, verificationMail } from '../mail/messages'
import { defaultTenant, ensureTenant } from '../users/repo'
import * as repo from './repo'
import { readerSession } from './session'

const LOGIN_FAIL = 'Mail o contraseña incorrectos.'
const BAD_TOKEN = 'El enlace no sirve o venció. Pedí uno nuevo.'
/** Un token de un solo uso tiene 256 bits en base64url, como los de sesión y los de vista previa. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const body = (raw: unknown) => (raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {})

export function registerReaderRoutes(app: FastifyInstance, db: Db, mailer: Mailer) {
  const limiter = new LoginLimiter()
  // El alta y los pedidos de correo tampoco se pueden repetir sin límite (§4.1 y §13): se cuentan los
  // pedidos por dirección, no solo los fallidos. Los dos que mandan un mail comparten el mismo límite.
  const registerLimiter = new LoginLimiter()
  const mailLimiter = new LoginLimiter()
  const tenantId = defaultTenant().id
  // El medio tiene que existir antes de guardar una cuenta (las cuentas lo referencian).
  let tenantReady: Promise<void> | null = null
  const ready = () => (tenantReady ??= ensureTenant(db, defaultTenant()))

  /** Corta el pedido si la dirección viene repitiendo; deja el aviso ya enviado. */
  function tooMany(req: FastifyRequest, reply: FastifyReply, limiter: LoginLimiter): boolean {
    const wait = limiter.waitSeconds(req.ip)
    if (wait) {
      void reply.code(429).send({ error: `Demasiados pedidos. Probá de nuevo en ${wait} segundos.` })
      return true
    }
    limiter.fail(req.ip)
    return false
  }

  // La sesión (cookie, quién sigue habilitado) es la misma que usa el resto del sitio (§4.4).
  const { readerOf, startSession, clearCookie } = readerSession(db)

  /** Deja un enlace de un solo uso vigente y lo manda por correo. */
  async function sendToken(reader: Reader, purpose: ReaderTokenPurpose): Promise<void> {
    const { token, id } = newSessionToken()
    const hours = purpose === 'verify_email' ? config.verifyEmailHours : config.resetPasswordHours
    await repo.startToken(db, tenantId, reader.id, purpose, id, hours)
    const ctx = { siteUrl: config.siteUrl, from: config.mailFrom }
    await mailer.send(purpose === 'verify_email' ? verificationMail(ctx, reader.email, token, hours) : passwordResetMail(ctx, reader.email, token, hours))
  }

  // --- Alta (§4.1) ---
  app.post('/api/readers/register', async (req, reply) => {
    if (tooMany(req, reply, registerLimiter)) return
    await ready()
    const input = normalizeRegistration(req.body)
    const errors = validateRegistration(input, await repo.emailsInUse(db, tenantId))
    if (Object.keys(errors).length) return reply.code(422).send({ errors })
    const now = new Date().toISOString()
    const reader: Reader = {
      id: uid('rdr'),
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      status: 'pending_verification',
      emailVerifiedAt: '',
      marketingConsent: input.marketingConsent,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: '',
    }
    await repo.insertReader(db, tenantId, reader, await hashPassword(input.password))
    await sendToken(reader, 'verify_email')
    return { ok: true }
  })

  // --- Confirmación del mail (§4.1): pasa a `active` y deja la sesión iniciada ---
  app.post('/api/readers/verify-email', async (req, reply) => {
    const token = str(body(req.body).token)
    if (!TOKEN.test(token)) return reply.code(422).send({ error: BAD_TOKEN })
    const used = await repo.consumeToken(db, sessionId(token), 'verify_email', new Date().toISOString())
    if (!used) return reply.code(422).send({ error: BAD_TOKEN })
    const reader = await repo.findById(db, used.tenantId, used.readerId)
    if (!reader) return reply.code(422).send({ error: BAD_TOKEN })
    const now = new Date().toISOString()
    const active: Reader = { ...reader, status: 'active', emailVerifiedAt: now, updatedAt: now }
    await repo.updateReader(db, used.tenantId, active)
    await startSession(reply, used.tenantId, active.id)
    return { ok: true, reader: readerPublic(active) }
  })

  // --- Ingreso (§4.2) ---
  app.post('/api/readers/login', async (req, reply) => {
    const raw = body(req.body)
    const email = normalizeEmail(raw.email)
    const password = str(raw.password).slice(0, 256)
    const key = `${req.ip}|${email}`
    const wait = limiter.waitSeconds(key)
    if (wait) return reply.code(429).send({ error: `Demasiados intentos. Probá de nuevo en ${wait} segundos.` })
    const found = email ? await repo.findByEmail(db, tenantId, email) : null
    // Se verifica igual aunque el mail no exista, y el mensaje es el mismo: no revela quién tiene cuenta.
    const ok = found?.passwordHash ? await verifyPassword(found.passwordHash, password) : (await verifyPassword(await dummyHash(), password), false)
    if (!ok || !found) {
      limiter.fail(key)
      return reply.code(401).send({ error: LOGIN_FAIL })
    }
    limiter.succeed(key)
    if (found.reader.status === 'pending_verification') return reply.code(403).send({ error: 'Confirmá tu mail para entrar: el enlace está en el correo que te mandamos.' })
    if (!canReaderSignIn(found.reader)) return reply.code(403).send({ error: 'Esa cuenta no está habilitada. Hablá con la redacción.' })
    const now = new Date().toISOString()
    await repo.touchLogin(db, tenantId, found.reader.id, now)
    await startSession(reply, tenantId, found.reader.id)
    return { ok: true, reader: readerPublic({ ...found.reader, lastLoginAt: now }) }
  })

  app.post('/api/readers/logout', async (req, reply) => {
    const token = req.cookies[config.readerCookie]
    if (token && TOKEN.test(token)) await repo.deleteSession(db, sessionId(token))
    clearCookie(reply)
    return { ok: true }
  })

  app.get('/api/readers/me', async (req, reply) => {
    const reader = await readerOf(req)
    if (!reader) {
      clearCookie(reply)
      return reply.code(401).send({ error: 'Iniciá sesión de nuevo.' })
    }
    return { reader: readerPublic(reader) }
  })

  // --- Recuperación de contraseña (§4.3) ---
  app.post('/api/readers/forgot-password', async (req, reply) => {
    if (tooMany(req, reply, mailLimiter)) return
    const email = normalizeEmail(body(req.body).email)
    const found = email ? await repo.findByEmail(db, tenantId, email) : null
    // La respuesta es la misma haya o no cuenta: no revela quién está registrado.
    if (found && canReaderSignIn(found.reader)) await sendToken(found.reader, 'reset_password')
    return { ok: true }
  })

  // --- Reenvío del mail de confirmación (§4.1): el enlace venció o nunca llegó ---
  app.post('/api/readers/resend-verification', async (req, reply) => {
    if (tooMany(req, reply, mailLimiter)) return
    const email = normalizeEmail(body(req.body).email)
    const found = email ? await repo.findByEmail(db, tenantId, email) : null
    // Solo a una cuenta que existe y todavía no confirmó el mail; la respuesta es siempre la misma, así
    // que tampoco sirve para averiguar quién está registrado.
    if (found && found.reader.status === 'pending_verification') await sendToken(found.reader, 'verify_email')
    return { ok: true }
  })

  app.post('/api/readers/reset-password', async (req, reply) => {
    const raw = body(req.body)
    const token = str(raw.token)
    const password = str(raw.password)
    const problem = passwordProblem(password)
    if (problem) return reply.code(422).send({ error: problem })
    if (password !== str(raw.passwordConfirm)) return reply.code(422).send({ error: 'Las contraseñas no coinciden.' })
    if (!TOKEN.test(token)) return reply.code(422).send({ error: BAD_TOKEN })
    const now = new Date().toISOString()
    const used = await repo.consumeToken(db, sessionId(token), 'reset_password', now)
    if (!used) return reply.code(422).send({ error: BAD_TOKEN })
    const reader = await repo.findById(db, used.tenantId, used.readerId)
    if (!reader || !canReaderSignIn(reader)) return reply.code(422).send({ error: BAD_TOKEN })
    await repo.setPassword(db, used.tenantId, reader.id, await hashPassword(password), now)
    await repo.deleteTokens(db, used.tenantId, reader.id)
    // La sesión que queda es la de este cambio: las anteriores se cierran (§4.3).
    const sessionId2 = await startSession(reply, used.tenantId, reader.id)
    await repo.deleteOtherSessions(db, used.tenantId, reader.id, sessionId2)
    return { ok: true }
  })
}
