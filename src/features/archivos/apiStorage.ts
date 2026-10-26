// Biblioteca de archivos en la API local (ADR 0023, etapa 3). Misma interfaz que el repositorio del
// navegador: el contenido se sube aparte (binario) y la API lo verifica; los datos se mandan como
// diferencias con la versión de cada archivo (lib/sync).
import { api, apiSaveError, ApiUnavailableError, apiUrl } from '../../lib/api'
import { applyResult, diffCollection, isEmptyChange, syncedState, type SyncedState } from '../../lib/sync'
import { MEDIA_SCHEMA_VERSION } from './model'
import type { MediaRepository } from './storage'
import type { MediaAsset } from './types'

interface Remote {
  assets: MediaAsset[]
  versions: Record<string, number>
  fileIds: string[]
}

let state: SyncedState = syncedState([], {})
let files = new Set<string>()

export const mediaFileUrl = (id: string) => apiUrl(`/api/media/${encodeURIComponent(id)}/file`)

export const apiMediaRepository: MediaRepository = {
  async load() {
    const r = await api<Remote>('GET', '/api/media')
    // Sin sesión todavía (pantalla de inicio de sesión): vacía. Al entrar, la página se recarga.
    if (!r.ok && r.status !== 401) throw new Error(r.error)
    const remote: Remote = r.ok ? r.data : { assets: [], versions: {}, fileIds: [] }
    state = syncedState(remote.assets, remote.versions)
    files = new Set(remote.fileIds)
    return { status: 'saved', data: { schemaVersion: MEDIA_SCHEMA_VERSION, assets: remote.assets } }
  },
  async save(assets) {
    const changes = diffCollection(state, assets)
    if (isEmptyChange(changes)) return { savedAt: new Date().toISOString() }
    const r = await api<{ versions: Record<string, number> }>('PATCH', '/api/media', changes)
    if (!r.ok) throw apiSaveError(r)
    state = applyResult(state, changes, r.data)
    for (const d of changes.deletes) files.delete(d.id)
    return { savedAt: new Date().toISOString() }
  },
  async putFile(id, blob) {
    let res: Response
    try {
      res = await fetch(mediaFileUrl(id), { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/octet-stream' }, body: blob })
    } catch {
      throw new ApiUnavailableError()
    }
    if (!res.ok) {
      const err = (await res.json().catch(() => null)) as { error?: string } | null
      throw apiSaveError({ status: res.status, error: err?.error ?? 'No se pudo subir el archivo.' })
    }
    files.add(id)
  },
  async getFile(id) {
    const res = await fetch(mediaFileUrl(id), { credentials: 'same-origin' }).catch(() => null)
    return res?.ok ? res.blob() : null
  },
  async deleteFile(id) {
    await api('DELETE', `/api/media/${encodeURIComponent(id)}/file`)
    files.delete(id)
  },
  async fileIds() {
    return [...files]
  },
}
