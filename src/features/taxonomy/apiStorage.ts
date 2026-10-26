// Categorías y tags en la API local (ADR 0023, etapa 2). Misma interfaz que el repositorio del
// navegador: el store guarda la lista completa y acá se manda solo lo que cambió, con la versión de cada
// registro (si otra persona lo cambió antes, la API lo rechaza en lugar de pisarlo).
import { api, apiSaveError } from '../../lib/api'
import { applyResult, diffCollection, isEmptyChange, syncedState, type SyncedState } from '../../lib/sync'
import { TAXONOMY_SCHEMA_VERSION } from './model'
import type { TaxonomyRepository } from './storage'
import type { Category, Tag, TaxonomyData, TaxonomyReview } from './types'

interface Remote {
  categories: Category[]
  tags: Tag[]
  review: TaxonomyReview[]
  versions: { categories: Record<string, number>; tags: Record<string, number> }
}

let state: { categories: SyncedState; tags: SyncedState; review: string } = { categories: syncedState([], {}), tags: syncedState([], {}), review: '[]' }

export const apiTaxonomyRepository: TaxonomyRepository = {
  async load() {
    const r = await api<Remote>('GET', '/api/taxonomy')
    // Sin sesión todavía (pantalla de inicio de sesión): vacío. Al entrar, la página se recarga.
    const remote: Remote = r.ok ? r.data : { categories: [], tags: [], review: [], versions: { categories: {}, tags: {} } }
    if (!r.ok && r.status !== 401) throw new Error(r.error)
    state = { categories: syncedState(remote.categories, remote.versions.categories), tags: syncedState(remote.tags, remote.versions.tags), review: JSON.stringify(remote.review) }
    const data: TaxonomyData = { schemaVersion: TAXONOMY_SCHEMA_VERSION, categories: remote.categories, tags: remote.tags, review: remote.review }
    return { status: 'saved', data }
  },
  async save(data) {
    const categories = diffCollection(state.categories, data.categories)
    const tags = diffCollection(state.tags, data.tags)
    const review = JSON.stringify(data.review)
    const reviewChanged = review !== state.review
    if (isEmptyChange(categories) && isEmptyChange(tags) && !reviewChanged) return { savedAt: new Date().toISOString() }
    const r = await api<{ versions: Remote['versions'] }>('PATCH', '/api/taxonomy', { categories, tags, review: reviewChanged ? data.review : null })
    if (!r.ok) throw apiSaveError(r)
    state = { categories: applyResult(state.categories, categories, { versions: r.data.versions.categories }), tags: applyResult(state.tags, tags, { versions: r.data.versions.tags }), review }
    return { savedAt: new Date().toISOString() }
  },
  async clear() {
    throw new Error('Con la API local, las categorías y los tags no se borran en bloque.')
  },
}
