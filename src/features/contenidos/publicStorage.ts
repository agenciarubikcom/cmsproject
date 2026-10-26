// Noticias en el sitio público (ADR 0025): solo las publicadas que entregó la API, en solo lectura.
import { publicSite } from '../../lib/publicSite'
import { CONTENIDOS_SCHEMA_VERSION } from './mockData'
import type { ContenidosRepository } from './storage'

export const publicContenidosRepository: ContenidosRepository = {
  async load() {
    return { status: 'saved', data: { schemaVersion: CONTENIDOS_SCHEMA_VERSION, notes: publicSite().notes } }
  },
  save: () => Promise.reject(new Error('El sitio público no guarda.')),
  clear: () => Promise.reject(new Error('El sitio público no guarda.')),
}
