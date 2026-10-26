// Biblioteca en el sitio público (ADR 0025): los datos que entregó la API; el contenido se pide a
// /api/public/media/<id>/file. Solo lectura.
import { publicMediaUrl, publicSite } from '../../lib/publicSite'
import { MEDIA_SCHEMA_VERSION } from './model'
import type { MediaRepository } from './storage'

const readOnly = () => Promise.reject(new Error('El sitio público no guarda.'))

export const publicMediaRepository: MediaRepository = {
  async load() {
    return { status: 'saved', data: { schemaVersion: MEDIA_SCHEMA_VERSION, assets: publicSite().media } }
  },
  save: readOnly,
  putFile: readOnly,
  deleteFile: readOnly,
  async getFile(id) {
    const res = await fetch(publicMediaUrl(id)).catch(() => null)
    return res?.ok ? res.blob() : null
  },
  async fileIds() {
    return publicSite().media.map((a) => a.id)
  },
}
