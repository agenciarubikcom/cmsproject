// API local (ADR 0023, etapa 1): inicio de sesión real y usuarios, contra un PostgreSQL de verdad
// (PGlite, dentro del proceso) con las migraciones de la app. Las contraseñas se generan en cada corrida.
import { PGlite } from '@electric-sql/pglite'
import { randomBytes } from 'node:crypto'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../../server/app'
import { hashPassword, LoginLimiter, newSessionToken, originAllowed, sessionId, verifyPassword } from '../../server/auth/security'
import type { Db } from '../../server/db/client'
import * as schema from '../../server/db/schema'
import { MIGRATIONS_DIR } from '../../server/scripts/migrate'

const pass = () => `Prueba${randomBytes(6).toString('hex')}9`
const OWNER = { id: 'usr-editor-demo', email: 'editor@demo.example' }
const ORIGIN = 'http://localhost:5173'

describe('seguridad (funciones)', () => {
  it('Argon2id: verifica la correcta y rechaza la incorrecta o un hash roto', async () => {
    const p = pass()
    const h = await hashPassword(p)
    expect(h.startsWith('$argon2id$')).toBe(true)
    expect(await verifyPassword(h, p)).toBe(true)
    expect(await verifyPassword(h, `${p}x`)).toBe(false)
    expect(await verifyPassword('no-es-un-hash', p)).toBe(false)
  })

  it('la base guarda el SHA-256 del token, nunca el token', () => {
    const { token, id } = newSessionToken()
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(id).toBe(sessionId(token))
    expect(id).not.toContain(token)
  })

  it('solo acepta cambios desde el panel', () => {
    const allowed = [ORIGIN]
    expect(originAllowed('POST', ORIGIN, allowed)).toBe(true)
    expect(originAllowed('POST', 'https://otro.example', allowed)).toBe(false)
    expect(originAllowed('GET', 'https://otro.example', allowed)).toBe(true)
  })

  it('bloquea 30 segundos después de 5 intentos fallidos', () => {
    const l = new LoginLimiter()
    for (let i = 0; i < 5; i++) l.fail('k', 1000)
    expect(l.waitSeconds('k', 1000)).toBe(30)
    expect(l.waitSeconds('k', 31_001)).toBe(0)
  })
})

describe('API: acceso y usuarios', () => {
  let client: PGlite
  let app: ReturnType<typeof buildApp>
  const ownerPassword = pass()

  beforeAll(async () => {
    client = new PGlite()
    const db = drizzle(client, { schema })
    await migrate(db, { migrationsFolder: MIGRATIONS_DIR })
    app = buildApp(db as unknown as Db)
    await app.ready()
  }, 60_000)

  afterAll(async () => {
    await app?.close()
    await client?.close()
  })

  const req = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, opts: { body?: unknown; cookie?: string; origin?: string } = {}) =>
    app.inject({ method, url, payload: opts.body as object | undefined, headers: { ...(opts.cookie ? { cookie: opts.cookie } : {}), origin: opts.origin ?? ORIGIN } })
  const cookieOf = (res: Awaited<ReturnType<typeof req>>) => {
    const c = res.cookies.find((x) => x.name === 'cms_session')
    return c ? `cms_session=${c.value}` : ''
  }

  it('responde la salud con la base', async () => {
    expect((await req('GET', '/api/health')).json()).toEqual({ ok: true, db: true })
  })

  it('primer uso: carga los usuarios de ejemplo y pide configurar el acceso del propietario', async () => {
    const state = (await req('GET', '/api/auth/state')).json()
    expect(state.status).toBe('setup')
    expect(state.setupCandidates.map((u: { id: string }) => u.id)).toContain(OWNER.id)
    // Sin sesión no se ven los usuarios.
    expect((await req('GET', '/api/users')).statusCode).toBe(401)
  })

  it('configura el acceso con una contraseña válida; la cookie es HttpOnly y SameSite=Lax', async () => {
    expect((await req('POST', '/api/auth/setup', { body: { userId: OWNER.id, password: 'corta1' } })).statusCode).toBe(422)
    const res = await req('POST', '/api/auth/setup', { body: { userId: OWNER.id, password: ownerPassword } })
    expect(res.statusCode).toBe(200)
    const c = res.cookies.find((x) => x.name === 'cms_session')!
    expect(c.httpOnly).toBe(true)
    expect(c.sameSite).toBe('Lax')
    // Ya no se puede volver a configurar.
    expect((await req('POST', '/api/auth/setup', { body: { userId: OWNER.id, password: pass() } })).statusCode).toBe(409)
  })

  it('inicia sesión: mismo mensaje para mail inexistente y contraseña incorrecta; rechaza otro origen', async () => {
    const bad1 = await req('POST', '/api/auth/login', { body: { email: OWNER.email, password: 'Incorrecta123' } })
    const bad2 = await req('POST', '/api/auth/login', { body: { email: 'nadie@demo.example', password: 'Incorrecta123' } })
    expect(bad1.statusCode).toBe(401)
    expect(bad1.json()).toEqual(bad2.json())
    expect((await req('POST', '/api/auth/login', { body: { email: OWNER.email, password: ownerPassword }, origin: 'https://otro.example' })).statusCode).toBe(403)
    const ok = await req('POST', '/api/auth/login', { body: { email: OWNER.email, password: ownerPassword } })
    expect(ok.statusCode).toBe(200)
    const state = (await req('GET', '/api/auth/state', { cookie: cookieOf(ok) })).json()
    expect(state).toMatchObject({ status: 'in', user: { id: OWNER.id } })
  })

  it('administra usuarios con las reglas del panel y controla los permisos en el servidor', async () => {
    const owner = cookieOf(await req('POST', '/api/auth/login', { body: { email: OWNER.email, password: ownerPassword } }))
    const list = (await req('GET', '/api/users', { cookie: owner })).json()
    expect(list.users.length).toBeGreaterThan(3)
    expect(list.withPassword).toEqual([OWNER.id])

    // Validación compartida: mail repetido.
    const lucia = list.users.find((u: { id: string }) => u.id === 'usr-lucia-ferraro')
    const dup = await req('PUT', '/api/users/usr-lucia-ferraro', { cookie: owner, body: { ...lucia, email: OWNER.email } })
    expect(dup.statusCode).toBe(422)
    expect(dup.json().errors.email).toBeTruthy()

    // Contraseña provisoria para Lucía (editora): entra y solo puede cambiarla.
    const temp = pass()
    expect((await req('POST', '/api/users/usr-lucia-ferraro/password', { cookie: owner, body: { password: temp } })).statusCode).toBe(200)
    const luciaCookie = cookieOf(await req('POST', '/api/auth/login', { body: { email: lucia.email, password: temp } }))
    expect((await req('GET', '/api/auth/state', { cookie: luciaCookie })).json()).toMatchObject({ status: 'in', mustChange: true })
    expect((await req('GET', '/api/users', { cookie: luciaCookie })).statusCode).toBe(403)
    const mine = pass()
    expect((await req('POST', '/api/auth/password', { cookie: luciaCookie, body: { current: temp, next: mine } })).statusCode).toBe(200)

    // Una editora no administra usuarios: el servidor lo rechaza aunque la interfaz lo ocultara.
    expect((await req('GET', '/api/users', { cookie: luciaCookie })).statusCode).toBe(200)
    expect((await req('DELETE', '/api/users/usr-sofia-lujan', { cookie: luciaCookie })).statusCode).toBe(403)
    expect((await req('PUT', '/api/roles/editor', { cookie: luciaCookie, body: { permissions: ['usuarios.gestionar'] } })).statusCode).toBe(403)
    expect((await req('PUT', '/api/users/usr-lucia-ferraro', { cookie: luciaCookie, body: { ...lucia, role: 'administrador' } })).statusCode).toBe(403)
    // Sus propios datos sí.
    expect((await req('PUT', '/api/users/usr-lucia-ferraro', { cookie: luciaCookie, body: { ...lucia, bio: 'Editora de Ciudad.' } })).statusCode).toBe(200)

    // Perfiles: el propietario no se toca; los demás, sí.
    expect((await req('PUT', '/api/roles/propietario', { cookie: owner, body: { permissions: [] } })).statusCode).toBe(403)
    expect((await req('PUT', '/api/roles/redactor', { cookie: owner, body: { permissions: ['contenidos.crear', 'inventado'] } })).statusCode).toBe(200)
    expect((await req('GET', '/api/users', { cookie: owner })).json().roles.redactor).toEqual(['contenidos.crear'])
  })

  it('al bloquear a alguien o quitarle la contraseña, su sesión deja de valer', async () => {
    const owner = cookieOf(await req('POST', '/api/auth/login', { body: { email: OWNER.email, password: ownerPassword } }))
    const temp = pass()
    await req('POST', '/api/users/usr-tomas-rivero/password', { cookie: owner, body: { password: temp } })
    const tomas = cookieOf(await req('POST', '/api/auth/login', { body: { email: 'tomas.rivero@demo.example', password: temp } }))
    expect((await req('GET', '/api/auth/state', { cookie: tomas })).json().status).toBe('in')
    await req('POST', '/api/users/usr-tomas-rivero/password', { cookie: owner, body: { password: '' } })
    expect((await req('GET', '/api/auth/state', { cookie: tomas })).json().status).toBe('anon')
  })

  it('cerrar sesión borra la sesión del servidor', async () => {
    const owner = cookieOf(await req('POST', '/api/auth/login', { body: { email: OWNER.email, password: ownerPassword } }))
    await req('POST', '/api/auth/logout', { cookie: owner })
    expect((await req('GET', '/api/users', { cookie: owner })).statusCode).toBe(401)
  })
})
