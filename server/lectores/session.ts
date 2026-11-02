// Sesión del lector del sitio (spec de usuarios, paywall y suscripciones, §4.4). Vive aparte de las
// rutas para poder reutilizarla desde otros módulos (por ejemplo, suscripciones) sin duplicar la
// lectura de la cookie ni el criterio de quién sigue pudiendo entrar.
import type { FastifyReply, FastifyRequest } from 'fastify'
import { canReaderSignIn } from '../../src/features/lectores/model'
import type { Reader } from '../../src/features/lectores/types'
import { newSessionToken, sessionId } from '../auth/security'
import { config } from '../config'
import type { Db } from '../db/client'
import * as repo from './repo'

/** Un token de un solo uso tiene 256 bits en base64url, como los de sesión y los de vista previa. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/

export interface ReaderSession {
  /** Sesión vigente de un lector que sigue pudiendo entrar, o null. */
  readerOf(req: FastifyRequest): Promise<Reader | null>
  /** Sesión nueva (el identificador se renueva en cada ingreso, §4.4). Devuelve su id. */
  startSession(reply: FastifyReply, tenantId: string, readerId: string): Promise<string>
  setCookie(reply: FastifyReply, token: string): void
  clearCookie(reply: FastifyReply): void
}

export function readerSession(db: Db): ReaderSession {
  const setCookie = (reply: FastifyReply, token: string) =>
    reply.setCookie(config.readerCookie, token, { path: config.readerCookiePath, httpOnly: true, sameSite: 'lax', secure: config.secureCookies, maxAge: config.readerSessionHours * 3600 })
  const clearCookie = (reply: FastifyReply) => reply.clearCookie(config.readerCookie, { path: config.readerCookiePath })

  return {
    setCookie,
    clearCookie,
    async readerOf(req) {
      const token = req.cookies[config.readerCookie]
      if (!token || !TOKEN.test(token)) return null
      const s = await repo.findSession(db, sessionId(token))
      if (!s) return null
      const reader = await repo.findById(db, s.tenantId, s.readerId)
      return reader && canReaderSignIn(reader) ? reader : null
    },
    async startSession(reply, tenantId, readerId) {
      const { token, id } = newSessionToken()
      await repo.createSession(db, tenantId, readerId, id, config.readerSessionHours)
      setCookie(reply, token)
      return id
    },
  }
}
