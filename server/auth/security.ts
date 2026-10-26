// Seguridad del inicio de sesión (ADR 0023): contraseñas con Argon2id, tokens de sesión aleatorios
// (en la base solo su SHA-256), control de origen para los cambios y límite de intentos fallidos.
import { hash, verify } from '@node-rs/argon2'
import { createHash, randomBytes } from 'node:crypto'

/** Parámetros recomendados por OWASP para Argon2id (19 MiB, 2 pasadas, 1 hilo). */
const ARGON = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const

export const hashPassword = (password: string) => hash(password.normalize('NFC'), ARGON)

/** Compara con el hash guardado (tiempo constante en la biblioteca). Un hash roto cuenta como incorrecto. */
export async function verifyPassword(stored: string, password: string): Promise<boolean> {
  try {
    return await verify(stored, password.normalize('NFC'))
  } catch {
    return false
  }
}

/** Hash de relleno: si el mail no existe se verifica igual, para no revelar quién tiene cuenta. */
let dummy: Promise<string> | null = null
export function dummyHash(): Promise<string> {
  dummy ??= hashPassword(randomBytes(16).toString('hex'))
  return dummy
}

export const SESSION_COOKIE = 'cms_session'

/** Token para la cookie (256 bits) y el id que se guarda en la base (su SHA-256). */
export function newSessionToken(): { token: string; id: string } {
  const token = randomBytes(32).toString('base64url')
  return { token, id: sessionId(token) }
}

export const sessionId = (token: string) => createHash('sha256').update(token).digest('hex')

/**
 * Los pedidos que cambian algo tienen que venir del panel: si el navegador manda `Origin`, tiene que
 * ser uno permitido. (Con `SameSite=Lax` y cuerpos JSON esto completa la defensa contra CSRF.)
 */
export function originAllowed(method: string, origin: string | undefined, allowed: readonly string[]): boolean {
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true
  if (!origin) return true
  return allowed.includes(origin)
}

/** Límite de intentos fallidos por clave (mail o dirección): 5 seguidos → 30 segundos de espera. */
export class LoginLimiter {
  private fails = new Map<string, { count: number; until: number }>()
  private max: number
  private lockMs: number
  constructor(max = 5, lockMs = 30_000) {
    this.max = max
    this.lockMs = lockMs
  }

  /** Segundos que faltan si está bloqueada; 0 si se puede intentar. */
  waitSeconds(key: string, now = Date.now()): number {
    const f = this.fails.get(key)
    return f && f.until > now ? Math.ceil((f.until - now) / 1000) : 0
  }

  fail(key: string, now = Date.now()) {
    const f = this.fails.get(key) ?? { count: 0, until: 0 }
    f.count++
    if (f.count >= this.max) {
      f.count = 0
      f.until = now + this.lockMs
    }
    this.fails.set(key, f)
  }

  succeed(key: string) {
    this.fails.delete(key)
  }
}
