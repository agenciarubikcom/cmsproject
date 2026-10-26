// Persistencia de categorías y tags (ADR 0012). Igual que los demás repositorios: interfaz asíncrona
// sobre lib/localStore, reemplazable por una API sin tocar las pantallas.
import { quarantine, readStored, RECOVERY_HINT, removeStored, writeStored } from '../../lib/localStore'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import { STORAGE_MODE } from '../../lib/api'
import { apiTaxonomyRepository } from './apiStorage'
import { publicTaxonomyRepository } from './publicStorage'
import { createDemoTaxonomy } from './demo'
import { normalizeTaxonomy, TAXONOMY_SCHEMA_VERSION } from './model'
import type { TaxonomyData } from './types'

export type TaxonomyLoadResult = { status: 'saved' | 'demo'; data: TaxonomyData } | { status: 'invalid'; data: TaxonomyData; reason: string }

export interface TaxonomyRepository {
  load(): Promise<TaxonomyLoadResult>
  save(data: Omit<TaxonomyData, 'schemaVersion'>): Promise<{ savedAt: string }>
  clear(): Promise<void>
}

export const localStorageTaxonomyRepository: TaxonomyRepository = {
  async load() {
    const stored = readStored(STORAGE_KEYS.taxonomy)
    if (stored.kind === 'error') return { status: 'invalid', data: createDemoTaxonomy(), reason: stored.reason }
    if (stored.kind === 'empty') return { status: 'demo', data: createDemoTaxonomy() }
    const raw = stored.envelope.data as { schemaVersion?: unknown } | null
    if (raw && typeof raw.schemaVersion === 'number' && raw.schemaVersion > TAXONOMY_SCHEMA_VERSION) {
      quarantine(STORAGE_KEYS.taxonomy, stored.raw, 'Categorías y tags de una versión más nueva.')
      return { status: 'invalid', data: createDemoTaxonomy(), reason: `Las categorías y tags guardados son de una versión más nueva. ${RECOVERY_HINT}` }
    }
    const data = normalizeTaxonomy(raw, stored.envelope.savedAt ?? new Date().toISOString())
    if (!data) {
      quarantine(STORAGE_KEYS.taxonomy, stored.raw, 'Formato de categorías y tags inválido.')
      return { status: 'invalid', data: createDemoTaxonomy(), reason: `Las categorías y tags guardados tienen un formato inválido. ${RECOVERY_HINT}` }
    }
    return { status: 'saved', data }
  },
  async save(data) {
    return { savedAt: writeStored(STORAGE_KEYS.taxonomy, { schemaVersion: TAXONOMY_SCHEMA_VERSION, ...data } satisfies TaxonomyData) }
  },
  async clear() {
    removeStored(STORAGE_KEYS.taxonomy)
  },
}

/** Con la API local (`VITE_STORAGE=api`, ADR 0023), en la base; si no, en el navegador. */
export const taxonomyRepository: TaxonomyRepository = STORAGE_MODE === 'api' ? apiTaxonomyRepository : STORAGE_MODE === 'public' ? publicTaxonomyRepository : localStorageTaxonomyRepository
