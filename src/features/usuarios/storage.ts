// Persistencia de usuarios y perfiles (ADR 0017). Igual que los demás repositorios: interfaz
// asíncrona sobre lib/localStore, reemplazable por una API sin tocar las pantallas.
// No se guardan contraseñas ni credenciales: no hay inicio de sesión en el prototipo.
import { quarantine, readStored, RECOVERY_HINT, removeStored, writeStored } from '../../lib/localStore'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import { createDemoUsersData } from './demo'
import { normalizeUsers, USERS_SCHEMA_VERSION } from './model'
import type { UsersData } from './types'

export type UsersLoadResult = { status: 'saved' | 'demo'; data: UsersData } | { status: 'invalid'; data: UsersData; reason: string }

export interface UsersRepository {
  load(): Promise<UsersLoadResult>
  save(data: Omit<UsersData, 'schemaVersion'>): Promise<{ savedAt: string }>
  clear(): Promise<void>
}

export const localStorageUsersRepository: UsersRepository = {
  async load() {
    const stored = readStored(STORAGE_KEYS.usuarios)
    if (stored.kind === 'error') return { status: 'invalid', data: createDemoUsersData(), reason: stored.reason }
    if (stored.kind === 'empty') return { status: 'demo', data: createDemoUsersData() }
    const raw = stored.envelope.data as { schemaVersion?: unknown } | null
    if (raw && typeof raw.schemaVersion === 'number' && raw.schemaVersion > USERS_SCHEMA_VERSION) {
      quarantine(STORAGE_KEYS.usuarios, stored.raw, 'Usuarios de una versión más nueva.')
      return { status: 'invalid', data: createDemoUsersData(), reason: `Los usuarios guardados son de una versión más nueva. ${RECOVERY_HINT}` }
    }
    const data = normalizeUsers(raw, stored.envelope.savedAt ?? new Date().toISOString())
    if (!data || data.users.length === 0) {
      quarantine(STORAGE_KEYS.usuarios, stored.raw, 'Formato de usuarios inválido.')
      return { status: 'invalid', data: createDemoUsersData(), reason: `Los usuarios guardados tienen un formato inválido. ${RECOVERY_HINT}` }
    }
    return { status: 'saved', data }
  },
  async save(data) {
    return { savedAt: writeStored(STORAGE_KEYS.usuarios, { schemaVersion: USERS_SCHEMA_VERSION, ...data } satisfies UsersData) }
  },
  async clear() {
    removeStored(STORAGE_KEYS.usuarios)
  },
}

export const usersRepository: UsersRepository = localStorageUsersRepository
