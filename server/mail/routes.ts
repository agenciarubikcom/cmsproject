// Consulta del buzón de desarrollo. Solo se registra cuando el transporte es el buzón (no hay servidor
// de correo configurado), y la API escucha únicamente en esta máquina: los mensajes quedan acá para
// poder abrir los enlaces de verificación y recuperación sin salir del entorno local.
import type { FastifyInstance } from 'fastify'
import type { DevMailbox } from './mailer'

export function registerDevMailRoutes(app: FastifyInstance, mailbox: DevMailbox) {
  /** Los últimos mensajes primero. */
  app.get('/api/dev/mailbox', async () => ({ messages: mailbox.list() }))
}
