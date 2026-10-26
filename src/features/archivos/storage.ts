// Persistencia de la biblioteca de archivos (ADR 0016). Como los demás repositorios: interfaz
// asíncrona, reemplazable por una API sin tocar las pantallas.
// - Datos de cada archivo (nombre, texto alternativo, crédito…): localStorage, vía lib/localStore.
// - Contenido binario: IndexedDB, vía lib/mediaDb.
import { deleteMediaBlob, getMediaBlob, listMediaBlobIds, putMediaBlob } from '../../lib/mediaDb'
import { quarantine, readStored, RECOVERY_HINT, writeStored } from '../../lib/localStore'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import { STORAGE_MODE } from '../../lib/api'
import { apiMediaRepository } from './apiStorage'
import { publicMediaRepository } from './publicStorage'
import { MEDIA_SCHEMA_VERSION, normalizeLibrary } from './model'
import type { MediaAsset, MediaLibraryData } from './types'

export type MediaLoadResult = { status: 'saved' | 'empty'; data: MediaLibraryData } | { status: 'invalid'; data: MediaLibraryData; reason: string }

export interface MediaRepository {
  load(): Promise<MediaLoadResult>
  save(assets: MediaAsset[]): Promise<{ savedAt: string }>
  putFile(id: string, blob: Blob): Promise<void>
  getFile(id: string): Promise<Blob | null>
  deleteFile(id: string): Promise<void>
  /** Ids con archivo guardado (para marcar los que faltan). */
  fileIds(): Promise<string[]>
}

const EMPTY: MediaLibraryData = { schemaVersion: MEDIA_SCHEMA_VERSION, assets: [] }

export const browserMediaRepository: MediaRepository = {
  async load() {
    const stored = readStored(STORAGE_KEYS.archivos)
    if (stored.kind === 'error') return { status: 'invalid', data: EMPTY, reason: stored.reason }
    if (stored.kind === 'empty') return { status: 'empty', data: EMPTY }
    const raw = stored.envelope.data as { schemaVersion?: unknown } | null
    if (raw && typeof raw.schemaVersion === 'number' && raw.schemaVersion > MEDIA_SCHEMA_VERSION) {
      quarantine(STORAGE_KEYS.archivos, stored.raw, 'Biblioteca de una versión más nueva.')
      return { status: 'invalid', data: EMPTY, reason: `La biblioteca guardada es de una versión más nueva. ${RECOVERY_HINT}` }
    }
    const data = normalizeLibrary(raw, stored.envelope.savedAt ?? new Date().toISOString())
    if (!data) {
      quarantine(STORAGE_KEYS.archivos, stored.raw, 'Formato de la biblioteca inválido.')
      return { status: 'invalid', data: EMPTY, reason: `Los datos de la biblioteca tienen un formato inválido. ${RECOVERY_HINT}` }
    }
    return { status: 'saved', data }
  },
  async save(assets) {
    return { savedAt: writeStored(STORAGE_KEYS.archivos, { schemaVersion: MEDIA_SCHEMA_VERSION, assets } satisfies MediaLibraryData) }
  },
  putFile: putMediaBlob,
  getFile: getMediaBlob,
  deleteFile: deleteMediaBlob,
  fileIds: listMediaBlobIds,
}

/** Con la API local (`VITE_STORAGE=api`, ADR 0023), en la base y el disco del servidor; si no, en el navegador. */
export const mediaRepository: MediaRepository = STORAGE_MODE === 'api' ? apiMediaRepository : STORAGE_MODE === 'public' ? publicMediaRepository : browserMediaRepository
