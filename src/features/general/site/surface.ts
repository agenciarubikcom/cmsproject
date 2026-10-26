// Dónde se dibujan las piezas del sitio (ADR 0025): en el panel (vistas previas, Modo Contenido) o en el
// sitio público. En el sitio, los títulos, menús y pie enlazan de verdad, y la publicidad y el HTML de
// los módulos se ejecutan aislados (iframes sandbox). El valor por defecto es el del panel: nada cambia
// ahí si no hay proveedor.
import { slugify } from '../../../lib/slug'
import { createContext, useCallback, useContext } from 'react'
import { useTaxonomy } from '../../taxonomy/taxonomyStoreContext'

export interface SiteSurface {
  isPublic: boolean
  /** El lector aceptó publicidad y medición (barra de consentimiento del sitio). */
  consent: boolean
}

export const SiteSurfaceContext = createContext<SiteSurface>({ isPublic: false, consent: false })

export function useSiteSurface(): SiteSurface {
  return useContext(SiteSurfaceContext)
}

/**
 * Dirección de una noticia en el sitio público: `/<sección>/<slug>` (ADR 0026), con la sección propia de
 * la nota. Sin sección (o si ya no existe), `/nota/<slug>`. El slug es único en el medio: si la nota
 * cambia de sección, la dirección vieja redirige a la nueva.
 */
export function notePath(n: { slug: string; categoryId: string }, categories: readonly { id: string; slug: string }[]): string {
  const c = categories.find((x) => x.id === n.categoryId)
  return c ? `/${encodeURIComponent(c.slug)}/${encodeURIComponent(n.slug)}` : `/nota/${encodeURIComponent(n.slug)}`
}

/** `notePath` con las categorías del store (para los componentes del sitio). */
export function useNoteHref(): (n: { slug: string; categoryId: string }) => string {
  const { categories } = useTaxonomy()
  return useCallback((n) => notePath(n, categories), [categories])
}

/** Dirección de una sección (categoría) en el sitio público (la misma que usan los menús). */
export const sectionHref = (c: { slug: string }) => `/seccion/${encodeURIComponent(c.slug)}`

/** Dirección de la página de un tag (ADR 0030). */
export const tagHref = (t: { slug: string }) => `/tag/${encodeURIComponent(t.slug)}`

/**
 * Slug de la página de un autor (ADR 0030): su nombre; si otra firma tiene el mismo nombre, se le suma el
 * id para que no se confundan.
 */
export function authorSlug(u: { id: string; name: string }, users: readonly { id: string; name: string }[]): string {
  const base = slugify(u.name)
  return users.some((x) => x.id !== u.id && slugify(x.name) === base) ? `${base}-${slugify(u.id)}` : base
}

export const authorHref = (u: { id: string; name: string }, users: readonly { id: string; name: string }[]) => `/autor/${encodeURIComponent(authorSlug(u, users))}`

/** Búsqueda en el sitio (ADR 0030). */
export const searchHref = (q: string) => `/buscar?q=${encodeURIComponent(q)}`

/**
 * Enlace del pie o de la cabecera escrito a mano en General: solo rutas del sitio (“/algo”) o
 * direcciones http(s). Cualquier otra cosa no enlaza.
 */
export function safeSiteHref(url: string): { href: string; external: boolean } | null {
  const u = url.trim()
  if (/^\/(?!\/)[^\s\\]*$/.test(u)) return { href: u, external: false }
  try {
    const parsed = new URL(u)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? { href: parsed.href, external: true } : null
  } catch {
    return null
  }
}
