// Metadatos del sitio para buscadores y redes (ADR 0026): título, descripción, canónica, Open Graph,
// Twitter Card y JSON-LD `NewsArticle`. Funciones puras: las usa el `meta` de cada ruta (dibujado en el
// servidor) y las pruebas.
import type { MetaDescriptor } from 'react-router'
import { isMediaRef, mediaIdOf } from '../lib/mediaRef'
import type { MediaAsset } from '../features/archivos/types'
import { liveblogEntryAnchorId, liveblogEntryAuthorIds, liveblogEntryText, normalizeLiveblog, noteActivityAt, publishedLiveblogEntries } from '../features/contenidos/liveblog'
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

function articleJsonLd(args: {
  base: string
  path: string
  note: StoredNote
  title: string
  description: string
  image: string | null
  section?: Category
  author?: CmsUser
  logo: string | null
  location?: string
  /** Nota con acceso restringido: el JSON-LD lo declara (§12). */
  restricted?: boolean
  settings: SiteSettings
}) {
  const { base, path, note, title, description, image, section, author, logo, location, restricted, settings } = args
  const modifiedAt = noteActivityAt(note)
  return {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    '@id': `${absoluteUrl(base, path)}#article`,
    url: absoluteUrl(base, path),
    headline: clip(title, 110),
    description: clip(description, 300),
    ...(image ? { image: [image] } : {}),
    datePublished: note.date,
    dateModified: modifiedAt,
    ...(section ? { articleSection: section.name } : {}),
    ...(restricted ? { isAccessibleForFree: false } : {}),
    ...(location ? { contentLocation: { '@type': 'Place', name: location } } : {}),
    ...(author ? { author: [{ '@type': 'Person', name: author.name }] } : {}),
    publisher: { '@type': 'Organization', name: siteName(settings), ...(logo ? { logo: { '@type': 'ImageObject', url: logo } } : {}) },
    mainEntityOfPage: { '@type': 'WebPage', '@id': absoluteUrl(base, path) },
    inLanguage: settings.seo.language || settings.identity.language || 'es',
  }
}

/** Páginas que no son notas (Home, páginas de Portada, secciones, no encontrada). */
export function pageMeta(settings: SiteSettings, opts: { title: string; description?: string; path: string; noindex?: boolean }): MetaDescriptor[] {
  return [...commonMeta({ settings, title: opts.title, description: opts.description ?? '', path: opts.path, type: 'website' }), ...(opts.noindex ? [{ name: 'robots', content: 'noindex' }] : [])]
}

/** Una noticia: metadatos de artículo y JSON-LD. En liveblog, conserva `NewsArticle` y suma `LiveBlogPosting`. */
export function noteMeta(
  settings: SiteSettings,
  data: { note: StoredNote; categories: Category[]; users: CmsUser[]; media: Pick<MediaAsset, 'id'>[]; restricted?: boolean },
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
  const liveblog = normalizeLiveblog(note.liveblog)
  const modifiedAt = noteActivityAt(note)
  const relatedEventId = liveblog?.kind === 'deportivo' || liveblog?.kind === 'evento_virtual' ? `${absoluteUrl(base, path)}#event` : null
  const liveUpdates = publishedLiveblogEntries(note).map((entry) => {
    const entryAuthors = liveblogEntryAuthorIds(entry)
      .map((id) => data.users.find((user) => user.id === id))
      .filter((user): user is CmsUser => Boolean(user))
    return {
      '@type': 'BlogPosting',
      '@id': `${absoluteUrl(base, path)}#update-${entry.id}`,
      url: `${absoluteUrl(base, path)}#${liveblogEntryAnchorId(entry.id)}`,
      ...(entry.headline ? { headline: clip(entry.headline, 110) } : {}),
      articleBody: clip(liveblogEntryText(entry), 5000),
      datePublished: entry.publishedAt,
      dateModified: entry.updatedAt || entry.publishedAt,
      ...(entryAuthors.length ? { author: entryAuthors.map((entryAuthor) => ({ '@type': 'Person', name: entryAuthor.name })) } : {}),
    }
  })
  const isLiveblog = note.contentType === 'liveblog'
  const articleLd = articleJsonLd({ base, path, note, title, description, image, section, author, logo, location: liveblog?.kind === 'evento_virtual' ? undefined : liveblog?.location, restricted: data.restricted, settings })
  const relatedEventLd =
    liveblog?.kind === 'deportivo'
      ? {
          '@context': 'https://schema.org',
          '@type': 'SportsEvent',
          '@id': relatedEventId,
          name: clip(title, 110),
          description: clip(description, 300),
          startDate: liveblog.startsAt || note.date,
          ...(liveblog.endsAt ? { endDate: liveblog.endsAt } : {}),
          ...(liveblog.location ? { location: { '@type': 'Place', name: liveblog.location } } : {}),
          ...(liveblog.homeTeam ? { homeTeam: { '@type': 'SportsTeam', name: liveblog.homeTeam } } : {}),
          ...(liveblog.awayTeam ? { awayTeam: { '@type': 'SportsTeam', name: liveblog.awayTeam } } : {}),
        }
      : liveblog?.kind === 'evento_virtual'
        ? {
            '@context': 'https://schema.org',
            '@type': 'Event',
            '@id': relatedEventId,
            name: clip(title, 110),
            description: clip(description, 300),
            startDate: liveblog.startsAt || note.date,
            ...(liveblog.endsAt ? { endDate: liveblog.endsAt } : {}),
            eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
            ...(liveblog.virtualUrl ? { location: { '@type': 'VirtualLocation', url: liveblog.virtualUrl } } : {}),
          }
      : null
  const ld = isLiveblog
    ? [
        articleLd,
        {
        '@context': 'https://schema.org',
        '@type': 'LiveBlogPosting',
        '@id': `${absoluteUrl(base, path)}#liveblog`,
        url: absoluteUrl(base, path),
        mainEntityOfPage: { '@type': 'WebPage', '@id': absoluteUrl(base, path) },
        headline: clip(title, 110),
        description: clip(description, 300),
        ...(image ? { image: [image] } : {}),
        datePublished: note.date,
        dateModified: modifiedAt,
        ...(liveblog?.startsAt ? { coverageStartTime: liveblog.startsAt } : {}),
        ...(liveblog?.endsAt ? { coverageEndTime: liveblog.endsAt } : {}),
        ...(section ? { articleSection: section.name } : {}),
        ...(data.restricted ? { isAccessibleForFree: false } : {}),
        ...(liveblog?.kind !== 'evento_virtual' && liveblog?.location ? { contentLocation: { '@type': 'Place', name: liveblog.location } } : {}),
        ...(relatedEventId ? { about: { '@id': relatedEventId } } : {}),
        ...(author ? { author: [{ '@type': 'Person', name: author.name }] } : {}),
        publisher: { '@type': 'Organization', name: siteName(settings), ...(logo ? { logo: { '@type': 'ImageObject', url: logo } } : {}) },
        inLanguage: settings.seo.language || settings.identity.language || 'es',
        ...(liveUpdates.length ? { liveBlogUpdate: liveUpdates } : {}),
      },
      ...(relatedEventLd ? [relatedEventLd] : []),
      ]
    : articleLd
  return [
    ...commonMeta({ settings, title, description, path, image, type: 'article' }),
    { property: 'article:published_time', content: note.date },
    { property: 'article:modified_time', content: modifiedAt },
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

/** Índice de sitemaps: permite publicar varios mapas y prender o apagar subíndices. */
export function sitemapIndexXml(base: string, entries: { path: string; lastmod?: string }[]): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const items = entries.map((e) => `  <sitemap><loc>${esc(absoluteUrl(base, e.path))}</loc>${e.lastmod ? `<lastmod>${esc(e.lastmod)}</lastmod>` : ''}</sitemap>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</sitemapindex>\n`
}
