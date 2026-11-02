// `sitemaps/sitio.xml`: Home, páginas de Portada, secciones activas, noticias publicadas y las páginas
// de tags y autores que tienen noticias. Es el mapa general del sitio, separado del índice principal.
import { authorHref, notePath, sectionHref, tagHref } from '../../features/general/site/surface'
import { noteActivityAt } from '../../features/contenidos/liveblog'
import { notesForAuthor, notesForTag } from '../listings'
import { siteBase, sitemapXml } from '../seo'
import { portadaPages, siteData, siteSettings } from '../siteData.server'
import { XML_HEADERS } from './rss.shared'

export async function loader() {
  const site = await siteData()
  const entries = [
    ...portadaPages().map((p) => ({ path: p.slug === 'home' ? '/' : `/${p.slug}` })),
    ...site.categories.filter((c) => c.active).map((c) => ({ path: sectionHref(c), lastmod: c.updatedAt })),
    ...site.notes.map((n) => ({ path: notePath(n, site.categories), lastmod: noteActivityAt(n) })),
    ...site.tags.filter((t) => t.active && notesForTag(site.notes, t.id).length > 0).map((t) => ({ path: tagHref(t), lastmod: t.updatedAt })),
    ...site.users.filter((u) => notesForAuthor(site.notes, u.id).length > 0).map((u) => ({ path: authorHref(u, site.users) })),
  ]
  return new Response(sitemapXml(siteBase(siteSettings()), entries), { headers: XML_HEADERS })
}
