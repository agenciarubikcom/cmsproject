// Noticias en la API local (ADR 0023, etapa 2). Misma interfaz que el repositorio del navegador: el
// store guarda la lista completa y acá se manda solo lo que cambió, con la versión de cada noticia (si
// otra persona la cambió antes, la API lo rechaza en lugar de pisarla). La API controla los permisos.
import { api, apiSaveError } from '../../lib/api'
import { applyResult, diffCollection, isEmptyChange, syncedState, type SyncedState } from '../../lib/sync'
import { CONTENIDOS_SCHEMA_VERSION } from './mockData'
import type { ContenidosRepository } from './storage'
import type { StoredNote } from './types'

interface Remote {
  notes: StoredNote[]
  versions: Record<string, number>
}

let state: SyncedState = syncedState([], {})

export const apiContenidosRepository: ContenidosRepository = {
  async load() {
    const r = await api<Remote>('GET', '/api/notes')
    // Sin sesión todavía (pantalla de inicio de sesión): vacío. Al entrar, la página se recarga.
    if (!r.ok && r.status !== 401) throw new Error(r.error)
    const remote: Remote = r.ok ? r.data : { notes: [], versions: {} }
    state = syncedState(remote.notes, remote.versions)
    return { status: 'saved', data: { schemaVersion: CONTENIDOS_SCHEMA_VERSION, notes: remote.notes } }
  },
  async save(notes) {
    const changes = diffCollection(state, notes)
    if (isEmptyChange(changes)) return { savedAt: new Date().toISOString() }
    const r = await api<{ versions: Record<string, number> }>('PATCH', '/api/notes', changes)
    if (!r.ok) throw apiSaveError(r)
    state = applyResult(state, changes, r.data)
    return { savedAt: new Date().toISOString() }
  },
  /** Restaura las noticias de ejemplo en la base (y lo que usan). */
  async clear() {
    const r = await api<Remote>('POST', '/api/notes/reset-demo')
    if (!r.ok) throw apiSaveError(r)
    state = syncedState(r.data.notes, r.data.versions)
  },
}
