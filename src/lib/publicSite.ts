// Datos del sitio público (ADR 0025 y 0026): lo publicado que entrega `GET /api/public/site`. El
// servidor del sitio lo trae (con una caché corta) y lo instala antes de dibujar; el navegador instala
// los mismos datos al hidratar. Los repositorios lo leen de acá en modo 'public', sin guardar nada, y
// los documentos (Portada, plantillas, módulos, menús, banners y General) los atiende lib/localStore en
// solo lectura. Son datos públicos y los mismos para todos: pueden vivir en una variable del módulo.
import type { MediaAsset } from '../features/archivos/types'
import type { StoredNote } from '../features/contenidos/types'
import type { Category, Tag } from '../features/taxonomy/types'
import type { CmsUser } from '../features/usuarios/types'
import { enableRemoteDocuments, type StoredEnvelope } from './localStore'
import { DOCUMENT_MODULES } from './remoteDocuments'
import { STORAGE_KEYS, type StorageModule } from './storageKeys'
import { currentTenant } from './tenant'

export interface PublicSiteData {
  generatedAt: string
  notes: StoredNote[]
  /** Solo quien firma algo publicado, sin mail ni acceso. */
  users: CmsUser[]
  categories: Category[]
  tags: Tag[]
  media: MediaAsset[]
  docs: Partial<Record<StorageModule, { data: unknown; savedAt: string | null }>>
}

let site: PublicSiteData | null = null

/** Lo instalado. Solo existe en el sitio público. */
export function publicSite(): PublicSiteData {
  if (!site) throw new Error('Los datos del sitio todavía no se cargaron.')
  return site
}

export const publicMediaUrl = (id: string) => `/api/public/media/${encodeURIComponent(id)}/file`

/** Instala los datos publicados (sincrónico): repositorios y documentos los leen de acá. Idempotente. */
export function installPublicSite(data: PublicSiteData): void {
  if (site === data) return
  site = data
  const tenantId = currentTenant().id
  enableRemoteDocuments(
    new Map(
      DOCUMENT_MODULES.map((m) => {
        const d = data.docs[m]
        const envelope: StoredEnvelope | null = d ? { tenantId, savedAt: d.savedAt, data: d.data } : null
        return [STORAGE_KEYS[m], { raw: envelope ? JSON.stringify(envelope) : null, version: 0 }]
      }),
    ),
    // Solo lectura: lo que un store intente guardar queda en memoria y no sale de esta página.
    { writable: false, put: () => Promise.reject(new Error('El sitio público no guarda.')), reset: () => Promise.reject(new Error('El sitio público no guarda.')) },
  )
}

/** Trae lo publicado de la API. En el servidor del sitio, `apiBase` es la dirección interna de la API. */
export async function fetchPublicSite(apiBase = ''): Promise<PublicSiteData> {
  let res: Response
  try {
    res = await fetch(`${apiBase}/api/public/site`, { headers: { Accept: 'application/json' } })
  } catch {
    throw new Error('No se pudo conectar con el servidor del sitio.')
  }
  if (!res.ok) throw new Error('El servidor del sitio no respondió correctamente.')
  return (await res.json()) as PublicSiteData
}
