// Envío de correo de la cuenta de lector (spec de usuarios, paywall y suscripciones, §4.1, §4.3 y §15).
// Hoy solo existe el buzón de desarrollo: no sale ningún mail real, los mensajes quedan a la vista en
// `GET /api/dev/mailbox` para poder abrir los enlaces. Cuando haya un servidor de correo se agrega otro
// transporte detrás de la misma interfaz, sin tocar las rutas.
import type { ReaderTokenPurpose } from '../../src/features/lectores/types'

export interface MailMessage {
  from: string
  to: string
  subject: string
  text: string
  /** Motivo del token que lleva el mensaje; el buzón lo usa para filtrar. */
  purpose: ReaderTokenPurpose
  /** Enlace principal del mensaje (verificación o recuperación). */
  link: string
}

export interface Mailer {
  send(message: MailMessage): Promise<void>
}

export interface DevMailboxEntry extends MailMessage {
  sentAt: string
}

/** Cuántos mensajes guarda el buzón. Alcanza para desarrollo y pruebas; los más viejos se descartan. */
const MAX = 50

/** Buzón de desarrollo: guarda los mensajes en memoria en vez de enviarlos. */
export class DevMailbox implements Mailer {
  private messages: DevMailboxEntry[] = []

  async send(message: MailMessage): Promise<void> {
    this.messages.unshift({ ...message, sentAt: new Date().toISOString() })
    if (this.messages.length > MAX) this.messages.length = MAX
  }

  /** Los últimos primero. */
  list(): readonly DevMailboxEntry[] {
    return this.messages
  }
}

/** Transporte de correo. Sin servidor configurado, es el buzón de desarrollo. */
export function createMailer(): DevMailbox {
  return new DevMailbox()
}
