// Categorías y tags en el sitio público (ADR 0025): lo que trajo el arranque, en solo lectura.
import { publicSite } from '../../lib/publicSite'
import { TAXONOMY_SCHEMA_VERSION } from './model'
import type { TaxonomyRepository } from './storage'

export const publicTaxonomyRepository: TaxonomyRepository = {
  async load() {
    const s = publicSite()
    return { status: 'saved', data: { schemaVersion: TAXONOMY_SCHEMA_VERSION, categories: s.categories, tags: s.tags, review: [] } }
  },
  save: () => Promise.reject(new Error('El sitio público no guarda.')),
  clear: () => Promise.reject(new Error('El sitio público no guarda.')),
}
