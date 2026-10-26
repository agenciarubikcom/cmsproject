// Capa de persistencia del módulo Contenidos.
// Igual que PortadaRepository: interfaz asíncrona, hoy sobre localStorage y mañana sobre una API
// (NestJS + PostgreSQL) sin cambiar los componentes.
import { quarantine, readStored, RECOVERY_HINT, removeStored, writeStored } from '../../lib/localStore'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import { STORAGE_MODE } from '../../lib/api'
import { apiContenidosRepository } from './apiStorage'
import { publicContenidosRepository } from './publicStorage'
import { CONTENIDOS_SCHEMA_VERSION, createDemoContenidos } from './mockData'
import { isStoredNote } from './shape'
import type { ContenidosData, StoredNote } from './types'

export type ContenidosLoadResult =
  | { status: 'saved'; data: ContenidosData }
  | { status: 'demo'; data: ContenidosData }
  | { status: 'invalid'; data: ContenidosData; reason: string }

export interface ContenidosRepository {
  load(): Promise<ContenidosLoadResult>
  /** Guarda el conjunto completo de noticias. Puede fallar (cuota excedida, modo privado). */
  save(notes: StoredNote[]): Promise<{ savedAt: string }>
  clear(): Promise<void>
}

function isValid(data: unknown): data is ContenidosData {
  const d = data as Partial<ContenidosData> | null
  return Boolean(
    d &&
      d.schemaVersion === CONTENIDOS_SCHEMA_VERSION &&
      Array.isArray(d.notes) &&
      d.notes.every(isStoredNote),
  )
}

export const localStorageContenidosRepository: ContenidosRepository = {
  async load() {
    const stored = readStored(STORAGE_KEYS.contenidos)
    if (stored.kind === 'error') return { status: 'invalid', data: createDemoContenidos(), reason: stored.reason }
    // Las notas que guardaba Portada (esquema ≤ 2) y las de la versión 1 (sección y tags como texto)
    // las convierte la migración de arranque (taxonomy/migration.ts) antes de esta carga, y las de la
    // versión 2 (autor como texto), la de Usuarios (usuarios/migration.ts).
    if (stored.kind === 'empty') return { status: 'demo', data: createDemoContenidos() }
    if (!isValid(stored.envelope.data)) {
      quarantine(STORAGE_KEYS.contenidos, stored.raw, 'Formato de noticias inválido.')
      return { status: 'invalid', data: createDemoContenidos(), reason: `Las noticias guardadas tienen un formato inválido. ${RECOVERY_HINT}` }
    }
    return { status: 'saved', data: stored.envelope.data }
  },

  async save(notes) {
    return { savedAt: writeStored(STORAGE_KEYS.contenidos, { schemaVersion: CONTENIDOS_SCHEMA_VERSION, notes } satisfies ContenidosData) }
  },

  async clear() {
    removeStored(STORAGE_KEYS.contenidos)
  },
}

/** Con la API local (`VITE_STORAGE=api`, ADR 0023), en la base; si no, en el navegador. */
export const contenidosRepository: ContenidosRepository = STORAGE_MODE === 'api' ? apiContenidosRepository : STORAGE_MODE === 'public' ? publicContenidosRepository : localStorageContenidosRepository
