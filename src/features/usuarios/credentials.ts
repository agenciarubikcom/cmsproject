// Repositorio de credenciales (ADR 0018): hashes de contraseñas, aparte de los usuarios.
// Va en su propia clave y NO está en STORAGE_KEYS: no se exporta en Respaldo de datos ni se copia a
// otro navegador. Con backend, desaparece del navegador (lo valida el servidor).
import { readStored, removeStored, writeStored } from '../../lib/localStore'
import { normalizeCredential, type Credential } from './auth'

export const CREDENTIALS_KEY = 'redaccion-cms.credenciales.v1'

export interface CredentialsRepository {
  load(): Promise<Credential[]>
  save(list: Credential[]): Promise<void>
  clear(): Promise<void>
}

export const localCredentialsRepository: CredentialsRepository = {
  async load() {
    const stored = readStored(CREDENTIALS_KEY)
    if (stored.kind !== 'ok') return []
    const list = (stored.envelope.data as { credentials?: unknown } | null)?.credentials
    if (!Array.isArray(list)) return []
    const seen = new Set<string>()
    return list.flatMap((c) => {
      const n = normalizeCredential(c)
      if (!n || seen.has(n.userId)) return []
      seen.add(n.userId)
      return [n]
    })
  },
  async save(list) {
    writeStored(CREDENTIALS_KEY, { schemaVersion: 1, credentials: list })
  },
  async clear() {
    removeStored(CREDENTIALS_KEY)
  },
}

export const credentialsRepository: CredentialsRepository = localCredentialsRepository
