// Persistencia de los módulos reutilizables (ADR 0019): definiciones y colocaciones en un documento
// propio, como los demás módulos (sobre con medio, copia de lo ilegible, Respaldo de datos).
import { quarantine, readStored, RECOVERY_HINT, remoteSaved, removeStored, writeStored } from '../../lib/localStore'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import { createDemoModules } from './demo'
import { MODULES_SCHEMA_VERSION, normalizeModulesData } from './model'
import type { ModulesData } from './types'

export type ModulesLoadResult = { status: 'saved' | 'demo'; data: ModulesData } | { status: 'invalid'; data: ModulesData; reason: string }

export interface ModulesRepository {
  load(): Promise<ModulesLoadResult>
  save(data: Omit<ModulesData, 'schemaVersion'>): Promise<{ savedAt: string }>
  clear(): Promise<void>
}

/**
 * Sin datos guardados, la biblioteca arranca con el módulo de ejemplo que reemplazó al widget de
 * ejemplo de Portada (ADR 0021), porque la Portada de ejemplo lo usa. Se guarda con el primer cambio.
 */
const demo = (): ModulesData => ({ schemaVersion: MODULES_SCHEMA_VERSION, modules: createDemoModules(), placements: [] })
const empty = (): ModulesData => ({ schemaVersion: MODULES_SCHEMA_VERSION, modules: [], placements: [] })

/**
 * Carga sincrónica (lee lib/localStore, sin esperas). La usa `load()` y el sitio público, que la
 * necesita al dibujar en el servidor (ADR 0026).
 */
export function loadModulesNow(): ModulesLoadResult {
  const stored = readStored(STORAGE_KEYS.modulos)
  if (stored.kind === 'error') return { status: 'invalid', data: empty(), reason: stored.reason }
  if (stored.kind === 'empty') return { status: 'demo', data: demo() }
  const raw = stored.envelope.data as { schemaVersion?: unknown } | null
  if (raw && typeof raw.schemaVersion === 'number' && raw.schemaVersion > MODULES_SCHEMA_VERSION) {
    quarantine(STORAGE_KEYS.modulos, stored.raw, 'Módulos de una versión más nueva.')
    return { status: 'invalid', data: empty(), reason: `Los módulos guardados son de una versión más nueva. ${RECOVERY_HINT}` }
  }
  const data = normalizeModulesData(raw, stored.envelope.savedAt ?? new Date().toISOString())
  if (!data) {
    quarantine(STORAGE_KEYS.modulos, stored.raw, 'Formato de módulos inválido.')
    return { status: 'invalid', data: empty(), reason: `Los módulos guardados tienen un formato inválido. ${RECOVERY_HINT}` }
  }
  return { status: 'saved', data }
}

export const localStorageModulesRepository: ModulesRepository = {
  async load() {
    return loadModulesNow()
  },
  async save(data) {
    const savedAt = writeStored(STORAGE_KEYS.modulos, { schemaVersion: MODULES_SCHEMA_VERSION, ...data } satisfies ModulesData)
    // Con la API local (ADR 0023), espera a que la base lo confirme.
    await remoteSaved(STORAGE_KEYS.modulos)
    return { savedAt }
  },
  async clear() {
    removeStored(STORAGE_KEYS.modulos)
    await remoteSaved(STORAGE_KEYS.modulos)
  },
}

export const modulesRepository: ModulesRepository = localStorageModulesRepository
