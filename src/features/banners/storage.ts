// Persistencia del módulo Banners. Igual que los demás repositorios: interfaz asíncrona, hoy sobre
// localStorage y mañana sobre una API, sin cambiar los componentes.
import { quarantine, readStored, RECOVERY_HINT, remoteSaved, removeStored, writeStored } from '../../lib/localStore'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import { createDemoBanners } from './mockData'
import { BANNERS_SCHEMA_VERSION, normalizePositions } from './model'
import type { BannerPosition, BannersData } from './types'

export type BannersLoadResult = { status: 'saved' | 'demo'; data: BannersData } | { status: 'invalid'; data: BannersData; reason: string }

export interface BannersRepository {
  load(): Promise<BannersLoadResult>
  save(positions: BannerPosition[]): Promise<{ savedAt: string }>
  clear(): Promise<void>
}

/**
 * Carga sincrónica (lee lib/localStore, sin esperas). La usa `load()` y el sitio público, que la
 * necesita al dibujar en el servidor (ADR 0026).
 */
export function loadBannersNow(): BannersLoadResult {
  const stored = readStored(STORAGE_KEYS.banners)
  if (stored.kind === 'error') return { status: 'invalid', data: createDemoBanners(), reason: stored.reason }
  if (stored.kind === 'empty') return { status: 'demo', data: createDemoBanners() }
  const data = stored.envelope.data as Partial<BannersData> | undefined
  if (!data || typeof data !== 'object' || !Array.isArray(data.positions) || (typeof data.schemaVersion === 'number' && data.schemaVersion > BANNERS_SCHEMA_VERSION)) {
    quarantine(STORAGE_KEYS.banners, stored.raw, 'Formato de banners inválido o de una versión más nueva.')
    return { status: 'invalid', data: createDemoBanners(), reason: `Los banners guardados tienen un formato inválido. ${RECOVERY_HINT}` }
  }
  // Datos viejos o incompletos: se completan con valores predeterminados sin descartar posiciones.
  return { status: 'saved', data: { schemaVersion: BANNERS_SCHEMA_VERSION, positions: normalizePositions(data.positions, stored.envelope.savedAt ?? new Date().toISOString()) } }
}

export const localStorageBannersRepository: BannersRepository = {
  async load() {
    return loadBannersNow()
  },
  async save(positions) {
    const savedAt = writeStored(STORAGE_KEYS.banners, { schemaVersion: BANNERS_SCHEMA_VERSION, positions } satisfies BannersData)
    // Con la API local (ADR 0023), espera a que la base lo confirme.
    await remoteSaved(STORAGE_KEYS.banners)
    return { savedAt }
  },
  async clear() {
    removeStored(STORAGE_KEYS.banners)
    await remoteSaved(STORAGE_KEYS.banners)
  },
}

export const bannersRepository: BannersRepository = localStorageBannersRepository
