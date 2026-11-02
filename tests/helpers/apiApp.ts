// API local de prueba (ADR 0023): PostgreSQL dentro del proceso (PGlite) con las migraciones de la app.
// Las contraseñas se generan en cada corrida (nunca hay contraseñas fijas).
import { PGlite } from '@electric-sql/pglite'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { buildApp } from '../../server/app'
import { config } from '../../server/config'
import type { Db } from '../../server/db/client'
import * as schema from '../../server/db/schema'
import { SimulatedProvider } from '../../server/pagos/simulado'
import { MIGRATIONS_DIR } from '../../server/scripts/migrate'

export const ORIGIN = 'http://localhost:5173'
export const OWNER = { id: 'usr-editor-demo', email: 'editor@demo.example' }
export const newPassword = () => `Prueba${randomBytes(6).toString('hex')}9`

export async function startTestApi() {
  const client = new PGlite()
  const db = drizzle(client, { schema })
  await migrate(db, { migrationsFolder: MIGRATIONS_DIR })
  // Archivos de la biblioteca en una carpeta temporal propia de cada prueba.
  const mediaDir = mkdtempSync(join(tmpdir(), 'cms-media-'))
  // Pago simulado: las pruebas nunca salen a la red ni dependen de credenciales reales (§7.2).
  const app = buildApp(db as unknown as Db, { mediaDir, paymentProvider: new SimulatedProvider(config.siteUrl) })
  await app.ready()

  const req = (method: 'GET' | 'HEAD' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, opts: { body?: unknown; cookie?: string; origin?: string; binary?: Buffer } = {}) =>
    app.inject({
      method,
      url,
      payload: opts.binary ?? (opts.body as object | undefined),
      headers: { ...(opts.cookie ? { cookie: opts.cookie } : {}), ...(opts.binary ? { 'content-type': 'application/octet-stream' } : {}), origin: opts.origin ?? ORIGIN },
    })
  const cookieOf = (res: Awaited<ReturnType<typeof req>>) => {
    const c = res.cookies.find((x) => x.name === 'cms_session')
    return c ? `cms_session=${c.value}` : ''
  }

  /** Configura el acceso del propietario y devuelve su cookie. */
  async function ownerSession(): Promise<string> {
    const password = newPassword()
    return cookieOf(await req('POST', '/api/auth/setup', { body: { userId: OWNER.id, password } }))
  }

  /** Da acceso a otra persona (contraseña provisoria, la cambia) y devuelve su cookie. */
  async function sessionFor(owner: string, userId: string, email: string): Promise<string> {
    const temp = newPassword()
    await req('POST', `/api/users/${userId}/password`, { cookie: owner, body: { password: temp } })
    const cookie = cookieOf(await req('POST', '/api/auth/login', { body: { email, password: temp } }))
    await req('POST', '/api/auth/password', { cookie, body: { current: temp, next: newPassword() } })
    return cookie
  }

  return {
    app,
    db: db as unknown as Db,
    req,
    cookieOf,
    ownerSession,
    sessionFor,
    mediaDir,
    close: async () => {
      await app.close()
      await client.close()
      rmSync(mediaDir, { recursive: true, force: true })
    },
  }
}
