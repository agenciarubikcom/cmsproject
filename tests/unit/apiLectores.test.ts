// Cuentas de lector del sitio (spec de usuarios, paywall y suscripciones, etapa 1) contra un PostgreSQL
// de verdad (PGlite, dentro del proceso). Cubre los criterios de aceptación de autenticación (§16).
// Las contraseñas se generan en cada corrida; los enlaces salen del buzón de desarrollo, no de un mail.
import { eq } from 'drizzle-orm'
import { randomBytes } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { sessionId } from '../../server/auth/security'
import { readers, readerTokens } from '../../server/db/schema'
import * as repo from '../../server/lectores/repo'
import { DEMO_TENANT } from '../../src/lib/tenant'
import { startTestApi } from '../helpers/apiApp'

const pass = () => `Prueba${randomBytes(6).toString('hex')}9`
const SITE = 'http://localhost:5175'
const COOKIE = 'reader_session'

interface Mail {
  to: string
  purpose: string
  link: string
}

describe('API: cuentas de lector', () => {
  let api: Awaited<ReturnType<typeof startTestApi>>
  const account = { n: 0, seq: 0 }
  const email = () => `lector${++account.n}-${Date.now()}@ejemplo.com`

  beforeAll(async () => {
    api = await startTestApi()
  }, 60_000)

  afterAll(async () => {
    await api?.close()
  })

  /** Cada pedido sale de una dirección distinta, así el límite de intentos no ensucia otras pruebas. */
  const req = (method: 'GET' | 'POST', url: string, opts: { body?: unknown; cookie?: string; origin?: string; ip?: string } = {}) =>
    api.app.inject({
      method,
      url,
      payload: opts.body as object | undefined,
      headers: { ...(opts.cookie ? { cookie: opts.cookie } : {}), origin: opts.origin ?? SITE },
      remoteAddress: opts.ip ?? `10.0.0.${(account.seq++ % 250) + 1}`,
    })

  const alta = (mail: string, extra: Record<string, unknown> = {}) => {
    const password = pass()
    return { body: { firstName: 'Ana', lastName: 'Pérez', email: mail, password, passwordConfirm: password, acceptTerms: true, acceptPrivacy: true, marketingConsent: false, ...extra }, password }
  }

  const readerCookieOf = (res: Awaited<ReturnType<typeof req>>) => {
    const c = res.cookies.find((x) => x.name === COOKIE)
    return c ? `${COOKIE}=${c.value}` : ''
  }

  const mails = async (): Promise<Mail[]> => (await req('GET', '/api/dev/mailbox')).json().messages

  /** Los mensajes de una dirección, del más nuevo al más viejo. */
  const mailsTo = async (to: string, purpose: string) => (await mails()).filter((m) => m.to === to && m.purpose === purpose)

  const tokenOf = (m: Mail) => new URL(m.link).searchParams.get('token') ?? ''

  /** Alta + verificación: devuelve la cookie de la sesión que deja la verificación. */
  async function verified(mail: string) {
    const a = alta(mail)
    expect((await req('POST', '/api/readers/register', { body: a.body })).statusCode).toBe(200)
    const [mail1] = await mailsTo(mail, 'verify_email')
    const res = await req('POST', '/api/readers/verify-email', { body: { token: tokenOf(mail1) } })
    expect(res.statusCode).toBe(200)
    return { cookie: readerCookieOf(res), password: a.password, token: tokenOf(mail1) }
  }

  it('registro, verificación del mail y sesión', async () => {
    const mail = email()
    const a = alta(mail)
    expect((await req('POST', '/api/readers/register', { body: a.body })).statusCode).toBe(200)

    // Queda pendiente: no puede entrar hasta confirmar el mail.
    const pending = (await repo.findByEmail(api.db, DEMO_TENANT.id, mail))!.reader
    expect(pending.status).toBe('pending_verification')
    expect(pending.emailVerifiedAt).toBe('')
    expect((await req('POST', '/api/readers/login', { body: { email: mail, password: a.password } })).statusCode).toBe(403)

    // El enlace sale del buzón de desarrollo, con la dirección del sitio.
    const [sent] = await mailsTo(mail, 'verify_email')
    expect(sent.link.startsWith(`${SITE}/cuenta/verificar?token=`)).toBe(true)

    const res = await req('POST', '/api/readers/verify-email', { body: { token: tokenOf(sent) } })
    expect(res.statusCode).toBe(200)
    const cookie = res.cookies.find((x) => x.name === COOKIE)!
    expect(cookie.httpOnly).toBe(true)
    expect(cookie.sameSite).toBe('Lax')
    expect(cookie.path).toBe('/')

    const me = await req('GET', '/api/readers/me', { cookie: readerCookieOf(res) })
    expect(me.statusCode).toBe(200)
    expect(me.json().reader).toMatchObject({ email: mail, firstName: 'Ana', status: 'active' })
    expect(me.json().reader.emailVerifiedAt).not.toBe('')
    expect(JSON.stringify(me.json())).not.toContain(cookie.value)
  })

  it('no se puede registrar dos veces con el mismo mail, escrito de cualquier forma', async () => {
    const mail = email()
    const a = alta(mail)
    expect((await req('POST', '/api/readers/register', { body: a.body })).statusCode).toBe(200)
    const other = alta(mail.toUpperCase())
    const res = await req('POST', '/api/readers/register', { body: other.body })
    expect(res.statusCode).toBe(422)
    expect(res.json().errors.email).toBeTruthy()
  })

  it('exige nombre, mail, contraseña con reglas y aceptación de términos y privacidad', async () => {
    const a = alta('')
    const res = await req('POST', '/api/readers/register', {
      body: { ...a.body, firstName: '', password: 'corta1', passwordConfirm: 'otra', acceptTerms: false, acceptPrivacy: false },
    })
    expect(res.statusCode).toBe(422)
    const errors = res.json().errors
    expect(errors.firstName).toBeTruthy()
    expect(errors.email).toBeTruthy()
    expect(errors.password).toBeTruthy()
    expect(errors.acceptTerms).toBeTruthy()
    expect(errors.acceptPrivacy).toBeTruthy()
  })

  it('la contraseña se guarda solo como hash Argon2id', async () => {
    const mail = email()
    const a = alta(mail)
    await req('POST', '/api/readers/register', { body: a.body })
    const [row] = await api.db.select().from(readers).where(eq(readers.email, mail))
    expect(row.passwordHash!.startsWith('$argon2id$')).toBe(true)
    expect(row.passwordHash).not.toContain(a.password)
  })

  it('el enlace de verificación se usa una sola vez y vence', async () => {
    const mail = email()
    const a = alta(mail)
    await req('POST', '/api/readers/register', { body: a.body })
    const [sent] = await mailsTo(mail, 'verify_email')
    const token = tokenOf(sent)
    expect((await req('POST', '/api/readers/verify-email', { body: { token } })).statusCode).toBe(200)
    expect((await req('POST', '/api/readers/verify-email', { body: { token } })).statusCode).toBe(422)

    // Vencido tampoco: se adelanta el vencimiento del token en la base.
    const mail2 = email()
    await req('POST', '/api/readers/register', { body: alta(mail2).body })
    const [sent2] = await mailsTo(mail2, 'verify_email')
    const token2 = tokenOf(sent2)
    await api.db.update(readerTokens).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(readerTokens.id, sessionId(token2)))
    expect((await req('POST', '/api/readers/verify-email', { body: { token: token2 } })).statusCode).toBe(422)
  })

  it('reenvía el enlace de confirmación, sin decir si el mail tiene cuenta', async () => {
    const mail = email()
    await req('POST', '/api/readers/register', { body: alta(mail).body })
    const [first] = await mailsTo(mail, 'verify_email')

    // El mail se escribe de cualquier forma: la cuenta se busca normalizada.
    const res = await req('POST', '/api/readers/resend-verification', { body: { email: mail.toUpperCase() } })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ ok: true })

    const [second, ...anteriores] = await mailsTo(mail, 'verify_email')
    expect(anteriores).toHaveLength(1)
    expect(second.link).not.toBe(first.link)
    // Al reenviar, el enlace anterior deja de servir y el nuevo sí.
    expect((await req('POST', '/api/readers/verify-email', { body: { token: tokenOf(first) } })).statusCode).toBe(422)
    expect((await req('POST', '/api/readers/verify-email', { body: { token: tokenOf(second) } })).statusCode).toBe(200)

    // Un mail sin cuenta: la misma respuesta y ningún correo.
    const unknown = await req('POST', '/api/readers/resend-verification', { body: { email: 'nadie@ejemplo.com' } })
    expect(unknown.statusCode).toBe(200)
    expect(unknown.json()).toEqual({ ok: true })

    // A una cuenta ya confirmada no se le manda nada.
    const activa = email()
    await verified(activa)
    await req('POST', '/api/readers/resend-verification', { body: { email: activa } })
    expect(await mailsTo(activa, 'verify_email')).toHaveLength(1)
  })

  it('el ingreso no revela si el mail tiene cuenta', async () => {
    const { password } = await verified(email())
    const unknown = await req('POST', '/api/readers/login', { body: { email: 'nadie@ejemplo.com', password } })
    expect(unknown.statusCode).toBe(401)
    expect(unknown.json().error).toBe('Mail o contraseña incorrectos.')
    const wrong = await req('POST', '/api/readers/login', { body: { email: 'nadie@ejemplo.com', password: `${password}x` } })
    expect(wrong.statusCode).toBe(401)
    expect(wrong.json().error).toBe(unknown.json().error)
  })

  it('entra con la contraseña correcta y sale con logout', async () => {
    const mail = email()
    const { password } = await verified(mail)
    const res = await req('POST', '/api/readers/login', { body: { email: mail, password } })
    expect(res.statusCode).toBe(200)
    const cookie = readerCookieOf(res)
    expect((await req('GET', '/api/readers/me', { cookie })).statusCode).toBe(200)
    expect((await req('POST', '/api/readers/logout', { cookie })).statusCode).toBe(200)
    expect((await req('GET', '/api/readers/me', { cookie })).statusCode).toBe(401)
  })

  it('recupera la contraseña con un enlace de un solo uso y cierra las sesiones anteriores', async () => {
    const mail = email()
    const { cookie: before, password } = await verified(mail)

    await req('POST', '/api/readers/forgot-password', { body: { email: mail } })
    await req('POST', '/api/readers/forgot-password', { body: { email: mail } })
    const [newest, oldest] = await mailsTo(mail, 'reset_password')
    // Al pedir otro enlace, el anterior deja de servir.
    const descartada = pass()
    const viejo = await req('POST', '/api/readers/reset-password', { body: { token: tokenOf(oldest), password: descartada, passwordConfirm: descartada } })
    expect(viejo.statusCode).toBe(422)

    // La respuesta es la misma para un mail que no existe: no se puede averiguar quién está registrado.
    const unknown = await req('POST', '/api/readers/forgot-password', { body: { email: 'nadie@ejemplo.com' } })
    expect(unknown.statusCode).toBe(200)
    expect(unknown.json()).toEqual({ ok: true })

    const nueva = pass()
    const res = await req('POST', '/api/readers/reset-password', { body: { token: tokenOf(newest), password: nueva, passwordConfirm: nueva } })
    expect(res.statusCode).toBe(200)
    const cookie = readerCookieOf(res)
    // La sesión anterior queda cerrada y la contraseña vieja ya no sirve.
    expect((await req('GET', '/api/readers/me', { cookie: before })).statusCode).toBe(401)
    expect((await req('POST', '/api/readers/login', { body: { email: mail, password } })).statusCode).toBe(401)
    expect((await req('POST', '/api/readers/login', { body: { email: mail, password: nueva } })).statusCode).toBe(200)
    expect(cookie).not.toBe('')
  })

  it('un lector suspendido no entra ni sigue con la sesión que tenía', async () => {
    const mail = email()
    const { cookie, password } = await verified(mail)
    const reader = (await repo.findByEmail(api.db, DEMO_TENANT.id, mail))!.reader
    await repo.updateReader(api.db, DEMO_TENANT.id, { ...reader, status: 'suspended', updatedAt: new Date().toISOString() })
    const res = await req('POST', '/api/readers/login', { body: { email: mail, password } })
    expect(res.statusCode).toBe(403)
    expect((await req('GET', '/api/readers/me', { cookie })).statusCode).toBe(401)
  })

  it('solo acepta cambios desde el sitio', async () => {
    const res = await req('POST', '/api/readers/register', { body: alta(email()).body, origin: 'https://otro.example' })
    expect(res.statusCode).toBe(403)
  })

  it('limita los intentos de ingreso por dirección', async () => {
    const ip = '10.9.9.9'
    const body = { email: 'nadie@ejemplo.com', password: pass() }
    for (let i = 0; i < 5; i++) expect((await req('POST', '/api/readers/login', { body, ip })).statusCode).toBe(401)
    expect((await req('POST', '/api/readers/login', { body, ip })).statusCode).toBe(429)
  })
})
