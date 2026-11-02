// Datos del sitio en el servidor (ADR 0026). Solo corre en el servidor del sitio (`.server.ts`): trae lo
// publicado de la API interna y lo guarda hasta que cambia su versión (ADR 0029), y
// resuelve, con los mismos repositorios del panel, lo que cada ruta necesita para responder 404 o redirigir.
import { emptyDoc } from '../features/contenidos/selectors'
import type { NoteContent } from '../features/contenidos/paywall'
import { loadPortadaNow } from '../features/portada/storage'
import { getPortalPages } from '../features/portada/selectors'
import { fetchPublicSite, installPublicSite, type PublicSiteData } from '../lib/publicSite'
import { loadSettingsNow } from '../features/general/storage'
import type { SiteSettings } from '../features/general/types'

/** Dirección interna de la API (no pasa por el navegador). */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
const API_URL = env.API_URL ?? 'http://127.0.0.1:3001'
/** Cada cuánto, como mucho, se pregunta si cambió lo publicado (una consulta liviana). */
const CHECK_MS = 1000

let cache: { version: string; checkedAt: number; data: Promise<PublicSiteData> } | null = null
let checking: Promise<string> | null = null

async function fetchVersion(): Promise<string> {
  const res = await fetch(`${API_URL}/api/public/version`, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`La API respondió ${res.status}`)
  return ((await res.json()) as { version: string }).version
}

/**
 * Lo publicado, instalado para los repositorios (ADR 0029). Se vuelve a pedir solo cuando cambia su
 * versión: lo que se publica se ve en el próximo pedido (como mucho, un segundo después). Si la API no
 * responde y ya había datos, se siguen usando; si falla al traerlos, se reintenta en el próximo pedido.
 */
export async function siteData(): Promise<PublicSiteData> {
  if (!cache || Date.now() - cache.checkedAt > CHECK_MS) {
    checking ??= fetchVersion().finally(() => (checking = null))
    let version: string | null = null
    try {
      version = await checking
    } catch (err) {
      if (!cache) throw err
    }
    if (version !== null && (!cache || cache.version !== version)) {
      const data = fetchPublicSite(API_URL)
      const entry = { version, checkedAt: Date.now(), data }
      cache = entry
      data.catch(() => {
        if (cache === entry) cache = null
      })
    } else if (cache) {
      cache.checkedAt = Date.now()
    }
  }
  const data = await cache!.data
  installPublicSite(data)
  return data
}

/**
 * El contenido de una nota (§8.4): lo pide a la API y le reenvía la cookie del lector, para que el
 * paywall decida con su derecho local. Devuelve null si la API no responde: la nota se dibuja entonces
 * solo con sus metadatos, sin caer la página.
 */
export async function fetchNoteContent(slug: string, cookie: string | null): Promise<NoteContent | null> {
  try {
    const res = await fetch(`${API_URL}/api/public/notes/${encodeURIComponent(slug)}`, {
      headers: { Accept: 'application/json', ...(cookie ? { cookie } : {}) },
    })
    if (!res.ok) return null
    return (await res.json()) as NoteContent
  } catch {
    return null
  }
}

const browserCopies = new WeakMap<PublicSiteData, PublicSiteData>()

/**
 * Lo que viaja al navegador para hidratar (datos por página): las notas sin el cuerpo ni sus bloques,
 * que en el sitio solo usa la nota que se está viendo, y los archivos sin sus datos internos (los manda su ruta, `routes/note.tsx`). El
 * servidor sigue con todo para validar, el SEO y el mapa del sitio. Una copia por cada carga de la API.
 */
export function browserSite(site: PublicSiteData): PublicSiteData {
  let copy = browserCopies.get(site)
  if (!copy) {
    copy = {
      ...site,
      notes: site.notes.map(({ embeds: _embeds, ...n }) => ({ ...n, body: EMPTY_BODY })),
      // De los archivos, lo que se dibuja (tipo, texto alternativo, crédito y tamaño): sin nombre interno,
      // etiquetas de la biblioteca, huella, peso ni fechas.
      media: site.media.map((a) => ({ ...a, name: '', tags: [], sha256: '', bytes: 0, createdAt: '', updatedAt: '' })),
    }
    browserCopies.set(site, copy)
  }
  return copy
}

const EMPTY_BODY = emptyDoc()

/** General normalizada (con los valores por defecto si todavía no se guardó). */
export function siteSettings(): SiteSettings {
  return loadSettingsNow().data
}

/** Páginas de Portada (las guardadas, o las de ejemplo si todavía no se guardó nada, como el panel). */
export function portadaPages() {
  return getPortalPages(loadPortadaNow().data)
}
