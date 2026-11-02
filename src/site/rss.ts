import type { PublicSiteData } from '../lib/publicSite'
import type { StoredNote } from '../features/contenidos/types'
import { noteActivityAt } from '../features/contenidos/liveblog'
import { notePath, authorHref } from '../features/general/site/surface'
import type { SiteSettings } from '../features/general/types'
import { notesForAuthor, notesForTag } from './listings'
import { absoluteUrl } from './seo'

export type RssScope = 'main' | 'sections' | 'tags' | 'authors'

export const RSS_LIMIT = 50

/** Mes de una nota (`YYYY-MM`, en UTC): agrupa los feeds de archivo. */
const monthKey = (note: Pick<StoredNote, 'date'>) => note.date.slice(0, 7)

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
/** «marzo de 2026», para el título de los feeds de archivo. */
const monthLabel = (key: string) => {
  const [year, month] = key.split('-')
  return `${MONTHS[Number(month) - 1] ?? month} de ${year}`
}

/** Un feed del sitio: el canal, sus notas y los enlaces a los archivos de los meses vecinos. */
export interface RssFeed {
  title: string
  description: string
  path: string
  notes: StoredNote[]
  /** Archivo del mes con las notas más viejas (`rel="prev-archive"`). */
  prevArchive?: string
  /** Archivo del mes siguiente, o el feed actual si este ya es el más reciente (`rel="next-archive"`). */
  nextArchive?: string
}

const byDate = <T extends Pick<StoredNote, 'id' | 'date'>>(a: T, b: T) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const cdata = (s: string) => `<![CDATA[${s.replace(/]]>/g, ']]]]><![CDATA[>')}]]>`
const siteName = (settings: SiteSettings) => settings.info.publicName || settings.identity.shortName || settings.identity.name
const language = (settings: SiteSettings) => settings.seo.language || settings.identity.language || 'es-UY'
const noteDescription = (note: StoredNote) => note.seo.description || note.copete || note.title
const latestActivity = (notes: StoredNote[]) =>
  notes
    .map((note) => noteActivityAt(note))
    .filter(Boolean)
    .reduce<string | undefined>((latest, value) => (!latest || Date.parse(value) > Date.parse(latest) ? value : latest), undefined)

export function rssPath(scope: RssScope, slug?: string): string {
  if (scope === 'main') return '/rss.xml'
  if (!slug) throw new Error(`El feed ${scope} necesita un slug.`)
  return scope === 'sections' ? `/rss/seccion/${encodeURIComponent(slug)}.xml` : scope === 'tags' ? `/rss/tag/${encodeURIComponent(slug)}.xml` : `/rss/autor/${encodeURIComponent(slug)}.xml`
}

/** Feed de archivo de un mes (`YYYY-MM`): todas las notas de ese mes en el alcance, sin límite. */
export function rssArchivePath(scope: RssScope, key: string, slug?: string): string {
  const [year, month] = key.split('-')
  return `${rssPath(scope, slug).replace(/\.xml$/, '')}/${year}/${month}.xml`
}

export function rssSitemapPath(scope: RssScope, slug?: string): string {
  if (scope === 'main') return '/sitemaps/rss.xml'
  if (!slug) {
    return scope === 'sections' ? '/sitemaps/rss-secciones.xml' : scope === 'tags' ? '/sitemaps/rss-tags.xml' : '/sitemaps/rss-autores.xml'
  }
  return scope === 'sections' ? `/sitemaps/rss/seccion/${encodeURIComponent(slug)}.xml` : scope === 'tags' ? `/sitemaps/rss/tag/${encodeURIComponent(slug)}.xml` : `/sitemaps/rss/autor/${encodeURIComponent(slug)}.xml`
}

export function rssEnabled(settings: SiteSettings, scope: RssScope): boolean {
  return settings.rss[scope].enabled
}

export function rssSitemapEnabled(settings: SiteSettings, scope: RssScope): boolean {
  return settings.rss[scope].enabled && settings.rss[scope].sitemap
}

/** Título y descripción del canal de un alcance: los comparten el feed actual y sus archivos por mes. */
function feedHeading(settings: SiteSettings, site: PublicSiteData, scope: RssScope, slug?: string): { title: string; description: string } | null {
  if (scope === 'main') {
    return {
      title: `${siteName(settings)} · RSS`,
      description: settings.info.description || settings.seo.defaultDescription || `Últimas noticias de ${siteName(settings)}.`,
    }
  }
  if (scope === 'sections') {
    const category = site.categories.find((c) => c.slug === slug && c.active)
    return category ? { title: `${siteName(settings)} · ${category.name}`, description: category.description || `Últimas noticias de ${category.name}.` } : null
  }
  if (scope === 'tags') {
    const tag = site.tags.find((t) => t.slug === slug && t.active)
    return tag ? { title: `${siteName(settings)} · Tag ${tag.name}`, description: tag.description || `Últimas noticias etiquetadas con ${tag.name}.` } : null
  }
  const author = site.users.find((u) => authorHref(u, site.users) === `/autor/${slug}`)
  return author ? { title: `${siteName(settings)} · ${author.name}`, description: author.bio || `Últimas noticias firmadas por ${author.name}.` } : null
}

/** Todas las notas de un alcance, de la más reciente a la más antigua; `null` si el alcance no existe. */
function scopeNotes(site: PublicSiteData, scope: RssScope, slug?: string): StoredNote[] | null {
  if (scope === 'main') return [...site.notes].sort(byDate)
  if (scope === 'sections') {
    const category = site.categories.find((c) => c.slug === slug && c.active)
    return category ? site.notes.filter((note) => note.categoryId === category.id).sort(byDate) : null
  }
  if (scope === 'tags') {
    const tag = site.tags.find((t) => t.slug === slug && t.active)
    return tag ? notesForTag(site.notes, tag.id) : null
  }
  const author = site.users.find((u) => authorHref(u, site.users) === `/autor/${slug}`)
  return author ? notesForAuthor(site.notes, author.id) : null
}

/** Meses (`YYYY-MM`) con notas de un alcance, del más reciente al más antiguo. */
function monthKeys(notes: readonly StoredNote[]): string[] {
  return [...new Set(notes.map(monthKey))].sort((a, b) => b.localeCompare(a))
}

/** Enlace al archivo del mes donde termina el feed, si quedaron notas más viejas afuera. */
function olderArchive(scope: RssScope, slug: string | undefined, all: readonly StoredNote[], feedNotes: readonly StoredNote[]): string | undefined {
  const oldest = feedNotes[feedNotes.length - 1]
  return feedNotes.length < all.length && oldest ? rssArchivePath(scope, monthKey(oldest), slug) : undefined
}

function limit(list: StoredNote[]): StoredNote[] {
  return [...list].sort(byDate).slice(0, RSS_LIMIT)
}

export function mainFeedNotes(site: PublicSiteData): StoredNote[] {
  return limit(site.notes)
}

export function sectionFeed(site: PublicSiteData, slug: string) {
  const category = site.categories.find((c) => c.slug === slug && c.active)
  if (!category) return null
  const all = site.notes.filter((note) => note.categoryId === category.id).sort(byDate)
  const notes = all.slice(0, RSS_LIMIT)
  return notes.length > 0 ? { category, notes, prevArchive: olderArchive('sections', slug, all, notes) } : null
}

export function tagFeed(site: PublicSiteData, slug: string) {
  const tag = site.tags.find((t) => t.slug === slug && t.active)
  if (!tag) return null
  const all = notesForTag(site.notes, tag.id)
  const notes = all.slice(0, RSS_LIMIT)
  return notes.length > 0 ? { tag, notes, prevArchive: olderArchive('tags', slug, all, notes) } : null
}

export function authorFeed(site: PublicSiteData, slug: string) {
  const author = site.users.find((u) => authorHref(u, site.users) === `/autor/${slug}`)
  if (!author) return null
  const all = notesForAuthor(site.notes, author.id)
  const notes = all.slice(0, RSS_LIMIT)
  return notes.length > 0 ? { author, notes, prevArchive: olderArchive('authors', slug, all, notes) } : null
}

export function sectionSitemapEntries(site: PublicSiteData): Array<{ slug: string; lastmod?: string }> {
  return site.categories
    .filter((category) => category.active)
    .map((category) => ({ category, notes: site.notes.filter((note) => note.categoryId === category.id).sort(byDate) }))
    .filter((item) => item.notes.length > 0)
    .map(({ category, notes }) => ({ slug: category.slug, lastmod: latestActivity(notes) || category.updatedAt }))
}

export function tagSitemapEntries(site: PublicSiteData): Array<{ slug: string; lastmod?: string }> {
  return site.tags
    .filter((tag) => tag.active)
    .map((tag) => ({ tag, notes: notesForTag(site.notes, tag.id) }))
    .filter((item) => item.notes.length > 0)
    .map(({ tag, notes }) => ({ slug: tag.slug, lastmod: latestActivity(notes) || tag.updatedAt }))
}

export function authorSitemapEntries(site: PublicSiteData): Array<{ slug: string; lastmod?: string }> {
  return site.users
    .map((author) => ({ author, notes: notesForAuthor(site.notes, author.id) }))
    .filter((item) => item.notes.length > 0)
    .map(({ author, notes }) => ({ slug: authorHref(author, site.users).replace('/autor/', ''), lastmod: latestActivity(notes) }))
}

function rssItems(base: string, site: PublicSiteData, notes: StoredNote[]): string {
  return notes
    .map((note) => {
      const author = site.users.find((user) => user.id === note.authorId)
      const tags = site.tags.filter((tag) => note.tagIds.includes(tag.id)).map((tag) => `    <category>${cdata(tag.name)}</category>`).join('\n')
      return [
        '  <item>',
        `    <title>${cdata(note.title || 'Sin título')}</title>`,
        `    <link>${esc(absoluteUrl(base, notePath(note, site.categories)))}</link>`,
        `    <guid isPermaLink="true">${esc(absoluteUrl(base, notePath(note, site.categories)))}</guid>`,
        `    <pubDate>${esc(new Date(note.date).toUTCString())}</pubDate>`,
        `    <description>${cdata(noteDescription(note))}</description>`,
        ...(author ? [`    <dc:creator>${cdata(author.name)}</dc:creator>`] : []),
        ...(tags ? [tags] : []),
        '  </item>',
      ].join('\n')
    })
    .join('\n')
}

export function rssXml(base: string, settings: SiteSettings, site: PublicSiteData, feed: RssFeed): string {
  const updated = latestActivity(feed.notes) || new Date().toISOString()
  const archiveLink = (path: string, rel: string) => `    <atom:link href="${esc(absoluteUrl(base, path))}" rel="${rel}" type="application/rss+xml" />`
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    '  <channel>',
    `    <title>${cdata(feed.title)}</title>`,
    `    <link>${esc(base)}</link>`,
    `    <description>${cdata(feed.description)}</description>`,
    `    <language>${esc(language(settings))}</language>`,
    `    <lastBuildDate>${esc(new Date(updated).toUTCString())}</lastBuildDate>`,
    '    <generator>Redacción CMS</generator>',
    `    <atom:link href="${esc(absoluteUrl(base, feed.path))}" rel="self" type="application/rss+xml" />`,
    ...(feed.nextArchive ? [archiveLink(feed.nextArchive, 'next-archive')] : []),
    ...(feed.prevArchive ? [archiveLink(feed.prevArchive, 'prev-archive')] : []),
    rssItems(base, site, feed.notes),
    '  </channel>',
    '</rss>',
    '',
  ].join('\n')
}

export function mainFeedMeta(settings: SiteSettings, site: PublicSiteData): RssFeed {
  const all = [...site.notes].sort(byDate)
  const notes = all.slice(0, RSS_LIMIT)
  const heading = feedHeading(settings, site, 'main')!
  return { ...heading, path: rssPath('main'), notes, prevArchive: olderArchive('main', undefined, all, notes) }
}

export function sectionFeedMeta(settings: SiteSettings, site: PublicSiteData, slug: string): RssFeed | null {
  const data = sectionFeed(site, slug)
  const heading = feedHeading(settings, site, 'sections', slug)
  if (!data || !heading) return null
  return { ...heading, path: rssPath('sections', slug), notes: data.notes, prevArchive: data.prevArchive }
}

export function tagFeedMeta(settings: SiteSettings, site: PublicSiteData, slug: string): RssFeed | null {
  const data = tagFeed(site, slug)
  const heading = feedHeading(settings, site, 'tags', slug)
  if (!data || !heading) return null
  return { ...heading, path: rssPath('tags', slug), notes: data.notes, prevArchive: data.prevArchive }
}

export function authorFeedMeta(settings: SiteSettings, site: PublicSiteData, slug: string): RssFeed | null {
  const data = authorFeed(site, slug)
  const heading = feedHeading(settings, site, 'authors', slug)
  if (!data || !heading) return null
  return { ...heading, path: rssPath('authors', slug), notes: data.notes, prevArchive: data.prevArchive }
}

/**
 * Feed de archivo de un mes (`YYYY-MM`): todas las notas de ese mes en el alcance, sin límite. Encadena
 * con los meses vecinos y, si es el mes más reciente, con el feed actual: así se recorre todo el historial.
 */
export function archiveFeedMeta(settings: SiteSettings, site: PublicSiteData, scope: RssScope, key: string, slug?: string): RssFeed | null {
  if (!/^\d{4}-\d{2}$/.test(key)) return null
  const all = scopeNotes(site, scope, slug)
  const heading = feedHeading(settings, site, scope, slug)
  if (!all || !heading) return null
  const keys = monthKeys(all)
  const index = keys.indexOf(key)
  if (index < 0) return null
  return {
    title: `${heading.title} · ${monthLabel(key)}`,
    description: `Notas publicadas en ${monthLabel(key)}.`,
    path: rssArchivePath(scope, key, slug),
    notes: all.filter((note) => monthKey(note) === key),
    prevArchive: keys[index + 1] ? rssArchivePath(scope, keys[index + 1], slug) : undefined,
    nextArchive: keys[index - 1] ? rssArchivePath(scope, keys[index - 1], slug) : rssPath(scope, slug),
  }
}

export function mainFeedSitemapEntries(site: PublicSiteData): Array<{ path: string; lastmod?: string }> {
  return mainFeedNotes(site).map((note) => ({ path: notePath(note, site.categories), lastmod: noteActivityAt(note) }))
}

export function namedFeedSitemapEntries(notes: StoredNote[], site: PublicSiteData): Array<{ path: string; lastmod?: string }> {
  return notes.map((note) => ({ path: notePath(note, site.categories), lastmod: noteActivityAt(note) }))
}
