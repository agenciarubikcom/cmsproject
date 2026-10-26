// Contraseñas del prototipo (ADR 0018). Se guardan SOLO como hash PBKDF2-SHA-256 con sal propia por
// usuario (WebCrypto); la contraseña en sí no se guarda en ningún lado ni se muestra.
// ⚠️ No es seguridad real: todo vive en el navegador, cualquiera con acceso al equipo puede borrar o
// reemplazar los datos y saltear el login. El acceso real lo tiene que validar un servidor.

export const PASSWORD_RULES = { min: 8, max: 128 } as const
/** Iteraciones de PBKDF2 (recomendación OWASP 2023 para SHA-256: 600.000). */
export const PBKDF2_ITERATIONS = 600_000

export interface Credential {
  userId: string
  algo: 'pbkdf2-sha256'
  iterations: number
  /** Sal aleatoria (16 bytes) y hash (32 bytes), en base64. */
  salt: string
  hash: string
  /** Contraseña provisoria (la puso quien administra): al entrar hay que cambiarla. */
  mustChange: boolean
  updatedAt: string
}

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, 256)
  return new Uint8Array(bits)
}

export async function hashPassword(userId: string, password: string, mustChange: boolean, now = new Date().toISOString(), iterations = PBKDF2_ITERATIONS): Promise<Credential> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await derive(password, salt, iterations)
  return { userId, algo: 'pbkdf2-sha256', iterations, salt: b64(salt), hash: b64(hash), mustChange, updatedAt: now }
}

/** Compara en tiempo constante (no corta en el primer byte distinto). */
export async function verifyPassword(credential: Credential, password: string): Promise<boolean> {
  try {
    const got = await derive(password, unb64(credential.salt), credential.iterations)
    const want = unb64(credential.hash)
    if (got.length !== want.length) return false
    let diff = 0
    for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i]
    return diff === 0
  } catch {
    return false
  }
}

const COMMON = ['12345678', '123456789', 'password', 'contraseña', 'contrasena', 'qwertyui', '11111111', 'abcd1234', 'password1', 'admin123']

/** Motivo por el que la contraseña no sirve, o null. */
export function passwordProblem(password: string, ctx: { email?: string; name?: string } = {}): string | null {
  if (password.length < PASSWORD_RULES.min) return `Usá al menos ${PASSWORD_RULES.min} caracteres.`
  if (password.length > PASSWORD_RULES.max) return `Hasta ${PASSWORD_RULES.max} caracteres.`
  if (!/[A-Za-zÀ-ÿ]/.test(password) || !/[0-9]/.test(password)) return 'Combiná letras y números.'
  const low = password.toLowerCase()
  if (COMMON.includes(low)) return 'Es demasiado común: elegí otra.'
  const local = ctx.email?.split('@')[0]?.toLowerCase()
  if (local && local.length >= 4 && low.includes(local)) return 'No uses tu mail en la contraseña.'
  return null
}

export function normalizeCredential(raw: unknown): Credential | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const okB64 = (v: unknown, n: number) => typeof v === 'string' && /^[A-Za-z0-9+/]+=*$/.test(v) && v.length <= n
  if (typeof r.userId !== 'string' || r.algo !== 'pbkdf2-sha256' || !okB64(r.salt, 64) || !okB64(r.hash, 128)) return null
  const iterations = typeof r.iterations === 'number' && Number.isInteger(r.iterations) && r.iterations >= 1000 && r.iterations <= 5_000_000 ? r.iterations : null
  if (!iterations) return null
  return { userId: r.userId, algo: 'pbkdf2-sha256', iterations, salt: r.salt as string, hash: r.hash as string, mustChange: r.mustChange === true, updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : '' }
}

// --- Sesión iniciada (preferencia del navegador: no es un token ni una credencial) ---
export interface StoredSession {
  userId: string
  startedAt: string
  expiresAt: string
}
/** Duración de una sesión: 12 horas. */
export const SESSION_HOURS = 12

export function isSession(v: unknown): v is StoredSession {
  const s = v as StoredSession | null
  return Boolean(s && typeof s.userId === 'string' && typeof s.startedAt === 'string' && typeof s.expiresAt === 'string')
}

export function newSession(userId: string, now = Date.now()): StoredSession {
  return { userId, startedAt: new Date(now).toISOString(), expiresAt: new Date(now + SESSION_HOURS * 3600_000).toISOString() }
}

export function sessionAlive(s: StoredSession | null, now = Date.now()): s is StoredSession {
  return Boolean(s) && Date.parse(s!.expiresAt) > now
}

/** Adónde volver después de entrar: solo rutas internas del panel (evita redirigir a otro sitio). */
export function safeReturn(v: string | null): string {
  return v && v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\') && !v.startsWith('/login') ? v : '/'
}
