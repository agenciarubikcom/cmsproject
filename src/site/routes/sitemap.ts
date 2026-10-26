// `sitemap.xml` (ADR 0026 y 0030): Home, páginas de Portada, secciones activas, noticias publicadas y las
// páginas de tags y autores que tienen noticias.
import { authorHref, notePath, sectionHref, tagHref } from '../../features/general/site/surface'
import { notesForAuthor, notesForTag } from '../listings'
import { siteBase, sitemapXml } from '../seo'
import { portadaPages, siteData, siteSettings } from '../siteData.server'

export async function loader() {
  const site = await siteData()
  const entries = [
    ...portadaPages().map((p) => ({ path: p.slug === 'home' ? '/' : `/${p.slug}` })),
    ...site.categories.filter((c) => c.active).map((c) => ({ path: sectionHref(c), lastmod: c.updatedAt })),
    ...site.notes.map((n) => ({ path: notePath(n, site.categories), lastmod: n.updatedAt || n.date })),
    // Tags y firmas con noticias publicadas (ADR 0030).
    ...site.tags.filter((t) => t.active && notesForTag(site.notes, t.id).length > 0).map((t) => ({ path: tagHref(t), lastmod: t.updatedAt })),
    ...site.users.filter((u) => notesForAuthor(site.notes, u.id).length > 0).map((u) => ({ path: authorHref(u, site.users) })),
  ]
  return new Response(sitemapXml(siteBase(siteSettings()), entries), { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' } })
}
