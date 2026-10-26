// Inicio de sesión del prototipo (ADR 0018): hash de contraseñas, reglas, sesión y redirección segura.
import { describe, expect, it } from 'vitest'
import { hashPassword, isSession, newSession, normalizeCredential, passwordProblem, safeReturn, sessionAlive, verifyPassword } from '../../src/features/usuarios/auth'
import { CREDENTIALS_KEY } from '../../src/features/usuarios/credentials'
import { STORAGE_KEYS } from '../../src/lib/storageKeys'

describe('contraseñas', () => {
  it('se guarda solo un hash con sal propia y se verifica', async () => {
    const a = await hashPassword('u1', 'Clave-segura-1', false, '2026-10-14T00:00:00.000Z', 2000)
    const b = await hashPassword('u1', 'Clave-segura-1', false, '2026-10-14T00:00:00.000Z', 2000)
    expect(JSON.stringify(a)).not.toContain('Clave-segura-1')
    expect(a.salt).not.toBe(b.salt)
    expect(a.hash).not.toBe(b.hash)
    expect(await verifyPassword(a, 'Clave-segura-1')).toBe(true)
    expect(await verifyPassword(a, 'clave-segura-1')).toBe(false)
    expect(await verifyPassword({ ...a, salt: '!!' }, 'Clave-segura-1')).toBe(false)
  })
  it('reglas: largo, letras y números, comunes y el propio mail', () => {
    expect(passwordProblem('Ab1')).toMatch(/al menos 8/)
    expect(passwordProblem('abcdefgh')).toMatch(/letras y números/)
    expect(passwordProblem('Password1')).toMatch(/común/)
    expect(passwordProblem('lucia.ferraro99', { email: 'lucia.ferraro@demo.example' })).toMatch(/mail/)
    expect(passwordProblem('Redaccion2026')).toBeNull()
  })
  it('normaliza credenciales guardadas (descarta las alteradas)', () => {
    const ok = { userId: 'u1', algo: 'pbkdf2-sha256', iterations: 600000, salt: 'AAAAAAAAAAAAAAAAAAAAAA==', hash: 'AAAA', mustChange: 1 }
    expect(normalizeCredential(ok)).toMatchObject({ userId: 'u1', mustChange: false })
    expect(normalizeCredential({ ...ok, algo: 'md5' })).toBeNull()
    expect(normalizeCredential({ ...ok, iterations: 1 })).toBeNull()
    expect(normalizeCredential({ ...ok, salt: '<script>' })).toBeNull()
  })
  it('las credenciales no se exportan en Respaldo de datos', () => {
    expect(Object.values(STORAGE_KEYS)).not.toContain(CREDENTIALS_KEY)
  })
})

describe('sesión', () => {
  it('vence a las 12 horas', () => {
    const s = newSession('u1', 0)
    expect(isSession(s) && sessionAlive(s, 11 * 3600_000)).toBe(true)
    expect(sessionAlive(s, 13 * 3600_000)).toBe(false)
    expect(isSession({ userId: 1 })).toBe(false)
  })
  it('después de entrar solo vuelve a rutas internas', () => {
    expect(safeReturn('/contenidos?autor=x')).toBe('/contenidos?autor=x')
    expect(safeReturn('https://malo.example')).toBe('/')
    expect(safeReturn('//malo.example')).toBe('/')
    expect(safeReturn('/\\malo.example')).toBe('/')
    expect(safeReturn('/login')).toBe('/')
    expect(safeReturn(null)).toBe('/')
  })
})
