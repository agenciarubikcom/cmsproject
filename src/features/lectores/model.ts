// Reglas puras de lectores (spec de usuarios, paywall y suscripciones, §4). Sin React ni base de datos:
// las comparten la API y las pantallas. Reutiliza `passwordProblem` del prototipo (mismas reglas de
// contraseña que el panel); el hash real lo hace el servidor con Argon2id.
import { passwordProblem } from '../usuarios/auth'
import { READER_LIMITS, type Reader, type ReaderPublic, type ReaderRegistration, type ReaderStatus } from './types'

const EMAIL = /^[^\s@<>()"]+@[^\s@<>()"]+\.[^\s@<>()"]{2,}$/
const ID = /^[A-Za-z0-9_-]{1,64}$/
const STATUSES: ReaderStatus[] = ['pending_verification', 'active', 'suspended', 'deleted']

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Mail normalizado: sin espacios y en minúsculas. Es la clave única de la cuenta. */
export const normalizeEmail = (v: unknown) => str(v, READER_LIMITS.email).toLowerCase()

export function isReaderId(v: unknown): v is string {
  return typeof v === 'string' && ID.test(v)
}

/** Estado guardado, con `pending_verification` como valor por defecto si no se reconoce. */
export const readerStatus = (v: unknown): ReaderStatus => (STATUSES.includes(v as ReaderStatus) ? (v as ReaderStatus) : 'pending_verification')

/** ¿Puede iniciar sesión? Solo una cuenta activa (con el mail ya confirmado). */
export const canReaderSignIn = (r: Pick<Reader, 'status'>) => r.status === 'active'

/** Normaliza una fila o un objeto crudo a `Reader`. Devuelve null si no hay id válido. */
export function normalizeReader(raw: unknown, now: string): Reader | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!isReaderId(r.id)) return null
  const email = normalizeEmail(r.email)
  return {
    id: r.id,
    firstName: str(r.firstName, READER_LIMITS.firstName),
    lastName: str(r.lastName, READER_LIMITS.lastName),
    email: EMAIL.test(email) ? email : '',
    status: readerStatus(r.status),
    emailVerifiedAt: typeof r.emailVerifiedAt === 'string' ? r.emailVerifiedAt : '',
    marketingConsent: r.marketingConsent === true,
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : now,
    lastLoginAt: typeof r.lastLoginAt === 'string' ? r.lastLoginAt : '',
  }
}

/** Lo que puede ver el propio lector. */
export const readerPublic = (r: Reader): ReaderPublic => ({
  id: r.id,
  firstName: r.firstName,
  lastName: r.lastName,
  email: r.email,
  status: r.status,
  emailVerifiedAt: r.emailVerifiedAt,
  marketingConsent: r.marketingConsent,
  createdAt: r.createdAt,
  lastLoginAt: r.lastLoginAt,
})

export type RegistrationErrors = Partial<Record<'firstName' | 'lastName' | 'email' | 'password' | 'passwordConfirm' | 'acceptTerms' | 'acceptPrivacy', string>>

/**
 * Valida el alta (§4.1): nombre obligatorio, mail válido y único, contraseña con las reglas del panel y
 * confirmación coincidente, y aceptación explícita de términos y privacidad. El consentimiento
 * comercial es opcional y separado.
 */
export function validateRegistration(input: ReaderRegistration, existingEmails: ReadonlySet<string>): RegistrationErrors {
  const e: RegistrationErrors = {}
  const firstName = str(input.firstName, READER_LIMITS.firstName)
  const email = normalizeEmail(input.email)
  if (!firstName) e.firstName = 'Poné tu nombre.'
  if (str(input.lastName, READER_LIMITS.lastName).length > READER_LIMITS.lastName) e.lastName = `Hasta ${READER_LIMITS.lastName} caracteres.`
  if (!email) e.email = 'Poné tu mail.'
  else if (!EMAIL.test(email)) e.email = 'Ese mail no es válido.'
  else if (existingEmails.has(email)) e.email = 'Ya hay una cuenta con ese mail. Probá iniciar sesión.'
  const problem = passwordProblem(typeof input.password === 'string' ? input.password : '', { email })
  if (problem) e.password = problem
  else if (input.password !== input.passwordConfirm) e.passwordConfirm = 'Las contraseñas no coinciden.'
  if (!input.acceptTerms) e.acceptTerms = 'Tenés que aceptar los términos y condiciones.'
  if (!input.acceptPrivacy) e.acceptPrivacy = 'Tenés que aceptar la política de privacidad.'
  return e
}

/** Normaliza lo que llegó del navegador al alta, para no guardar campos de más ni tipos raros. */
export function normalizeRegistration(raw: unknown): ReaderRegistration {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    firstName: str(r.firstName, READER_LIMITS.firstName),
    lastName: str(r.lastName, READER_LIMITS.lastName),
    email: normalizeEmail(r.email),
    password: typeof r.password === 'string' ? r.password : '',
    passwordConfirm: typeof r.passwordConfirm === 'string' ? r.passwordConfirm : '',
    acceptTerms: r.acceptTerms === true,
    acceptPrivacy: r.acceptPrivacy === true,
    marketingConsent: r.marketingConsent === true,
  }
}
