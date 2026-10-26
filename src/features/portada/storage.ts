// Capa de persistencia del módulo Portada.
// La interfaz es asíncrona a propósito: hoy la implementa localStorage, pero mañana la
// implementará un cliente HTTP (NestJS + PostgreSQL) sin cambiar los componentes.
import { quarantine, readStored, RECOVERY_HINT, remoteSaved, removeStored, writeStored } from '../../lib/localStore'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import { migrate } from './migrations'
import { createDemoData, SCHEMA_VERSION } from './mockData'
import type { PortadaDoc } from './types'

const STORAGE_KEY = STORAGE_KEYS.portada

export type LoadResult =
  | { status: 'saved'; data: PortadaDoc; savedAt: string | null; migratedFrom?: number }
  | { status: 'demo'; data: PortadaDoc }
  | { status: 'invalid'; data: PortadaDoc; reason: string }

export interface PortadaRepository {
  load(): Promise<LoadResult>
  save(data: PortadaDoc): Promise<{ savedAt: string }>
  clear(): Promise<void>
}

function isValid(data: unknown): data is PortadaDoc {
  if (!data || typeof data !== 'object') return false
  const d = data as Partial<PortadaDoc>
  return (
    d.schemaVersion === SCHEMA_VERSION &&
    Array.isArray(d.templates) &&
    Array.isArray(d.pages) &&
    d.pages.some((p) => p.kind === 'page') &&
    typeof d.objects === 'object' &&
    d.objects !== null
  )
}

/**
 * Carga sincrónica (lee lib/localStore, sin esperas). La usa `load()` y el sitio público, que la
 * necesita al dibujar en el servidor (ADR 0026).
 */
export function loadPortadaNow(): LoadResult {
  const stored = readStored(STORAGE_KEY)
  if (stored.kind === 'error') return { status: 'invalid', data: createDemoData(), reason: stored.reason }
  if (stored.kind === 'empty') return { status: 'demo', data: createDemoData() }
  const migrated = migrate(stored.envelope.data)
  if (!migrated || !isValid(migrated.data)) {
    quarantine(STORAGE_KEY, stored.raw, 'Formato inválido o no se pudo migrar.')
    return { status: 'invalid', data: createDemoData(), reason: `Los datos guardados tienen un formato inválido o no se pudieron migrar. ${RECOVERY_HINT}` }
  }
  if (migrated.migratedFrom !== null || stored.adopted) {
    // Se reescribe el documento migrado (y con su medio) para no repetir la migración en cada carga.
    try {
      writeStored(STORAGE_KEY, migrated.data, stored.envelope.savedAt ?? new Date().toISOString())
    } catch {
      /* si no se puede escribir, se migrará otra vez en la próxima carga */
    }
  }
  return {
    status: 'saved',
    data: migrated.data,
    savedAt: stored.envelope.savedAt,
    ...(migrated.migratedFrom !== null ? { migratedFrom: migrated.migratedFrom } : {}),
  }
}

export const localStorageRepository: PortadaRepository = {
  async load() {
    return loadPortadaNow()
  },

  async save(data) {
    // Puede lanzar (cuota excedida, modo privado): el llamador muestra el error.
    const savedAt = writeStored(STORAGE_KEY, data)
    await remoteSaved(STORAGE_KEY)
    return { savedAt }
  },

  async clear() {
    removeStored(STORAGE_KEY)
    await remoteSaved(STORAGE_KEY)
  },
}

export const portadaRepository: PortadaRepository = localStorageRepository
