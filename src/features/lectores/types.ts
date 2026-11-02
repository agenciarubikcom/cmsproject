// Lectores del sitio (spec de usuarios, paywall y suscripciones). Son la audiencia pública: cuentas
// distintas del personal del CMS (features/usuarios), que entra al panel. Viven en su propia tabla y
// tienen su propia sesión, para no mezclar audiencia con perfiles editoriales.

/**
 * Estado de la cuenta:
 * - pending_verification: se registró, falta confirmar el mail.
 * - active: puede iniciar sesión.
 * - suspended: bloqueada por administración (no entra ni accede a contenido restringido).
 * - deleted: baja solicitada; se conserva la fila por obligaciones legales y de registros.
 */
export type ReaderStatus = 'pending_verification' | 'active' | 'suspended' | 'deleted'

/** Cuenta de lector tal como se guarda (sin credenciales: la contraseña solo existe como hash). */
export interface Reader {
  id: string
  firstName: string
  lastName: string
  /** Mail normalizado (minúsculas, sin espacios). Es la clave de inicio de sesión. */
  email: string
  status: ReaderStatus
  /** ISO 8601 cuando se confirmó el mail; '' si todavía no. */
  emailVerifiedAt: string
  /** Consentimiento para comunicaciones comerciales: opcional y separado de los términos. */
  marketingConsent: boolean
  createdAt: string
  updatedAt: string
  /** ISO 8601 del último ingreso; '' si nunca entró. */
  lastLoginAt: string
}

/** Lo que puede ver el propio lector (nunca el hash ni los tokens ni las sesiones). */
export type ReaderPublic = Omit<Reader, 'updatedAt'>

/** Datos del formulario de alta, tal como llegan del navegador. */
export interface ReaderRegistration {
  firstName: string
  lastName: string
  email: string
  password: string
  passwordConfirm: string
  acceptTerms: boolean
  acceptPrivacy: boolean
  marketingConsent: boolean
}

/** Motivo de cada token de un solo uso. */
export type ReaderTokenPurpose = 'verify_email' | 'reset_password'

/** Identidad externa (SSO), vinculada a un lector interno. La identidad del proveedor nunca es el id. */
export interface ReaderExternalIdentity {
  id: string
  readerId: string
  provider: string
  issuer: string
  subject: string
  /** Mail informativo del proveedor; no se usa para vincular cuentas automáticamente. */
  providerEmail: string
  createdAt: string
}

export const READER_LIMITS = { firstName: 80, lastName: 80, email: 160 } as const
