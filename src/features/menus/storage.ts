// Persistencia de los menús del sitio (ADR 0022). Igual que los demás repositorios: interfaz
// asíncrona, hoy sobre localStorage (vía lib/localStore) y mañana sobre una API.
import { quarantine, readStored, RECOVERY_HINT, remoteSaved, removeStored, writeStored } from '../../lib/localStore'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import { MENUS_SCHEMA_VERSION, normalizeMenusData } from './model'
import type { MenusData } from './types'

/**
 * - `saved`: hay menús guardados.
 * - `empty`: todavía no se guardó nada (el store arma el menú principal con el de General).
 * - `invalid`: lo guardado no se pudo usar; se copió a su respaldo antes de seguir.
 */
export type MenusLoadResult = { status: 'saved'; data: MenusData } | { status: 'empty' } | { status: 'invalid'; reason: string }

export interface MenusRepository {
  load(): Promise<MenusLoadResult>
  save(data: MenusData): Promise<{ savedAt: string }>
  clear(): Promise<void>
}

/**
 * Carga sincrónica (lee lib/localStore, sin esperas). La usa `load()` y el sitio público, que la
 * necesita al dibujar en el servidor (ADR 0026).
 */
export function loadMenusNow(): MenusLoadResult {
  const stored = readStored(STORAGE_KEYS.menus)
  if (stored.kind === 'error') return { status: 'invalid', reason: stored.reason }
  if (stored.kind === 'empty') return { status: 'empty' }
  const data = stored.envelope.data as Partial<MenusData> | undefined
  if (!data || typeof data !== 'object' || !Array.isArray(data.menus) || (typeof data.schemaVersion === 'number' && data.schemaVersion > MENUS_SCHEMA_VERSION)) {
    quarantine(STORAGE_KEYS.menus, stored.raw, 'Formato de menús inválido o de una versión más nueva.')
    return { status: 'invalid', reason: `Los menús guardados tienen un formato inválido. ${RECOVERY_HINT}` }
  }
  return { status: 'saved', data: normalizeMenusData(data, stored.envelope.savedAt ?? new Date().toISOString()) }
}

export const localStorageMenusRepository: MenusRepository = {
  async load() {
    return loadMenusNow()
  },
  async save(data) {
    const savedAt = writeStored(STORAGE_KEYS.menus, { ...data, schemaVersion: MENUS_SCHEMA_VERSION } satisfies MenusData)
    // Con la API local (ADR 0023), espera a que la base lo confirme.
    await remoteSaved(STORAGE_KEYS.menus)
    return { savedAt }
  },
  async clear() {
    removeStored(STORAGE_KEYS.menus)
    await remoteSaved(STORAGE_KEYS.menus)
  },
}

export const menusRepository: MenusRepository = localStorageMenusRepository
