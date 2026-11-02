// Textos de los correos de la cuenta de lector (§4.1 y §4.3). Los arma el servidor: el enlace sale de
// la dirección del sitio y el token, nunca del navegador.
import type { MailMessage } from './mailer'

/** Pantalla del sitio donde se confirma el mail. */
export const READER_VERIFY_PATH = '/cuenta/verificar'
/** Pantalla del sitio donde se elige la contraseña nueva. */
export const READER_RESET_PATH = '/cuenta/recuperar'

export interface MailContext {
  /** Dirección del sitio, sin barra final. */
  siteUrl: string
  /** Remitente de los correos de la cuenta. */
  from: string
}

export const readerLink = (ctx: MailContext, path: string, token: string) => `${ctx.siteUrl}${path}?token=${encodeURIComponent(token)}`

const hours = (n: number) => (n === 1 ? '1 hora' : `${n} horas`)

/** Alta: enlace de un solo uso para confirmar el mail y pasar a `active`. */
export function verificationMail(ctx: MailContext, to: string, token: string, ttlHours: number): MailMessage {
  const link = readerLink(ctx, READER_VERIFY_PATH, token)
  return {
    from: ctx.from,
    to,
    subject: 'Confirmá tu cuenta',
    text: [
      '¡Gracias por registrarte!',
      '',
      `Para terminar de crear tu cuenta, abrí este enlace (vence en ${hours(ttlHours)}):`,
      link,
      '',
      'Si no te registraste, ignorá este mensaje: sin abrir el enlace no se activa ninguna cuenta.',
    ].join('\n'),
    purpose: 'verify_email',
    link,
  }
}

/** Recuperación: enlace de un solo uso para elegir una contraseña nueva. */
export function passwordResetMail(ctx: MailContext, to: string, token: string, ttlHours: number): MailMessage {
  const link = readerLink(ctx, READER_RESET_PATH, token)
  return {
    from: ctx.from,
    to,
    subject: 'Recuperar tu contraseña',
    text: [
      'Pediste recuperar tu contraseña.',
      '',
      `Abrí este enlace para elegir una nueva (vence en ${hours(ttlHours)}):`,
      link,
      '',
      'Si no fuiste vos, ignorá este mensaje: tu contraseña actual sigue funcionando.',
    ].join('\n'),
    purpose: 'reset_password',
    link,
  }
}
