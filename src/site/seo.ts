// Metadatos del sitio para buscadores y redes (ADR 0026): título, descripción, canónica, Open Graph,
// Twitter Card y JSON-LD `NewsArticle`. Funciones puras: las usa el `meta` de cada ruta (dibujado en el
// servidor) y las pruebas.
import type { MetaDescriptor } from 'react-router'
import { isMediaRef, mediaIdOf } from '../lib/mediaRef'
import type { MediaAsset } from '../features/archivos/types'
import type { StoredNote } from '../features/contenidos/types'
import { applyTitleTemplate } from '../features/general/theme'
import type { SiteSettings } from '../features/general/types'
import { notePath } from '../features/general/site/surface'
import type { Category } from '../features/taxonomy/types'
import type { CmsUser } from '../features/usuarios/types'

/** Dirección local del sitio, si General no indica la pública. */
export const LOCAL_SITE_URL = 'http://localhost:5175'

/** Base de las direcciones absolutas: General › SEO › base canónica, o la dirección del sitio, o la local. */
export function siteBase(settings: SiteSettings): string {
  for (const raw of [settings.seo.canonicalBase, settings.info.siteUrl]) {
    try {
      const u = new URL(raw.trim())
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.origin + u.pathname.replace(/\/+$/, '')
    } catch {
      /* vacía o inválida: se prueba la siguiente */
    }
  }
  return LOCAL_SITE_URL
}

export const absoluteUrl = (base: string, path: string) => `${base}${path.startsWith('/') ? path : `/${path}`}`

/**
 * Imagen para compartir como dirección absoluta: un archivo de la biblioteca (por su dirección pública) o
 * una https. Las imágenes guardadas dentro de los datos (data URI) no sirven para las redes.
 */
export function shareImage(src: string, base: string, media: readonly Pick<MediaAsset, 'id'>[] = []): string | null {
  const v = src.trim()
  if (isMediaRef(v)) {
    const id = mediaIdOf(v)
    // La versión de 1280 px (ADR 0036): las redes la muestran a ese tamaño y pesa mucho menos que el original.
    return id && media.some((a) => a.id === id) ? absoluteUrl(base, `/api/public/media/${encodeURIComponent(id)}/file?w=1280`) : null
  }
  return /^https:\/\//i.test(v) ? v : null
}

const siteName = (s: SiteSettings) => s.seo.shareSiteName || s.info.publicName || s.identity.name
const locale = (s: SiteSettings) => (s.seo.language || s.identity.language || 'es').replace('-', '_')
const clip = (text: string, max = 200) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text)

interface CommonMeta {
  settings: SiteSettings
  title: string
  description: string
  path: string
  image?: string | null
  type: 'website' | 'article'
}

function commonMeta({ settings, title, description, path, image, type }: CommonMeta): MetaDescriptor[] {
  const base = siteBase(settings)
  const url = absoluteUrl(base, path)
  const fullTitle = applyTitleTemplate(settings, title)
  const desc = clip(description || settings.seo.defaultDescription)
  const img = image ?? shareImage(settings.seo.ogImage, base)
  return [
    { title: fullTitle },
    { name: 'description', content: desc },
    { tagName: 'link', rel: 'canonical', href: url },
    { property: 'og:type', content: type },
    { property: 'og:site_name', content: siteName(settings) },
    { property: 'og:locale', content: locale(settings) },
    { property: 'og:title', content: title || siteName(settings) },
    { property: 'og:description', content: desc },
    { property: 'og:url', content: url },
    ...(img ? [{ property: 'og:image', content: img }] : []),
    { name: 'twitter:card', content: img ? 'summary_large_image' : 'summary' },
    { name: 'twitter:title', content: title || siteName(settings) },
    { name: 'twitter:description', content: desc },
    ...(img ? [{ name: 'twitter:image', content: img }] : []),
  ]
}

/** Páginas que no son notas (Home, páginas de Portada, secciones, no encontrada). */
export function pageMeta(settings: SiteSettings, opts: { title: string; description?: string; path: string; noindex?: boolean }): MetaDescriptor[] {
  return [...commonMeta({ settings, title: opts.title, description: opts.description ?? '', path: opts.path, type: 'website' }), ...(opts.noindex ? [{ name: 'robots', content: 'noindex' }] : [])]
}

/** Una noticia: metadatos de artículo y JSON-LD `NewsArticle`. */
export function noteMeta(
  settings: SiteSettings,
  data: { note: StoredNote; categories: Category[]; users: CmsUser[]; media: Pick<MediaAsset, 'id'>[] },
): MetaDescriptor[] {
  const { note } = data
  const base = siteBase(settings)
  const path = notePath(note, data.categories)
  const title = note.seo.title || note.title
  const description = note.seo.description || note.copete
  const image = shareImage(note.image, base, data.media) ?? shareImage(note.promo?.image ?? '', base, data.media)
  const section = data.categories.find((c) => c.id === note.categoryId)
  const author = data.users.find((u) => u.id === note.authorId)
  const logo = shareImage(settings.identity.logo, base, data.media)
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: clip(note.title, 110),
    description: clip(description, 300),
    ...(image ? { image: [image] } : {}),
    datePublished: note.date,
    dateModified: note.updatedAt || note.date,
    ...(section ? { articleSection: section.name } : {}),
    ...(author ? { author: [{ '@type': 'Person', name: author.name }] } : {}),
    publisher: { '@type': 'Organization', name: siteName(settings), ...(logo ? { logo: { '@type': 'ImageObject', url: logo } } : {}) },
    mainEntityOfPage: { '@type': 'WebPage', '@id': absoluteUrl(base, path) },
    inLanguage: settings.seo.language || settings.identity.language || 'es',
  }
  return [
    ...commonMeta({ settings, title, description, path, image, type: 'article' }),
    { property: 'article:published_time', content: note.date },
    { property: 'article:modified_time', content: note.updatedAt || note.date },
    ...(section ? [{ property: 'article:section', content: section.name }] : []),
    ...(author ? [{ name: 'author', content: author.name }] : []),
    { 'script:ld+json': ld },
  ]
}

/** `sitemap.xml`: Home, páginas de Portada, secciones activas y notas publicadas. */
export function sitemapXml(base: string, entries: { path: string; lastmod?: string }[]): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const urls = entries.map((e) => `  <url><loc>${esc(absoluteUrl(base, e.path))}</loc>${e.lastmod ? `<lastmod>${esc(e.lastmod)}</lastmod>` : ''}</url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}
