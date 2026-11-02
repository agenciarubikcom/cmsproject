// Rutas del sitio público (ADR 0026). Las fijas van antes que las de parámetros: `/seccion/<slug>` y
// `/nota/<slug>` no se confunden con `/<sección>/<slug>` porque las categorías no pueden usar esos
// nombres (RESERVED_CATEGORY_SLUGS).
import { index, route, type RouteConfig } from '@react-router/dev/routes'

export default [
  index('routes/page.tsx', { id: 'home' }),
  route('robots.txt', 'routes/robots.ts'),
  route('sitemap.xml', 'routes/sitemap.ts'),
  route('sitemaps/sitio.xml', 'routes/sitemap.site.ts'),
  route('sitemaps/rss.xml', 'routes/sitemap.rss.main.ts'),
  route('sitemaps/rss-secciones.xml', 'routes/sitemap.rss.sections.ts'),
  route('sitemaps/rss-tags.xml', 'routes/sitemap.rss.tags.ts'),
  route('sitemaps/rss-autores.xml', 'routes/sitemap.rss.authors.ts'),
  route('sitemaps/rss/seccion/:slug.xml', 'routes/sitemap.rss.section.ts'),
  route('sitemaps/rss/tag/:slug.xml', 'routes/sitemap.rss.tag.ts'),
  route('sitemaps/rss/autor/:slug.xml', 'routes/sitemap.rss.author.ts'),
  route('rss.xml', 'routes/rss.main.ts'),
  route('rss/seccion/:slug.xml', 'routes/rss.section.ts'),
  route('rss/tag/:slug.xml', 'routes/rss.tag.ts'),
  route('rss/autor/:slug.xml', 'routes/rss.author.ts'),
  // Feeds de archivo por mes (todas las notas del alcance, agrupadas por año y mes).
  route('rss/:year/:month.xml', 'routes/rss.archive.ts', { id: 'rss-archive' }),
  route('rss/seccion/:section/:year/:month.xml', 'routes/rss.archive.ts', { id: 'rss-archive-section' }),
  route('rss/tag/:tag/:year/:month.xml', 'routes/rss.archive.ts', { id: 'rss-archive-tag' }),
  route('rss/autor/:author/:year/:month.xml', 'routes/rss.archive.ts', { id: 'rss-archive-author' }),
  // Estado para un monitor externo (ADR 0037).
  route('healthz', 'routes/healthz.ts'),
  route('seccion/:slug', 'routes/section.tsx'),
  // Listados (ADR 0030).
  route('tag/:slug', 'routes/tag.tsx'),
  route('autor/:slug', 'routes/author.tsx'),
  route('buscar', 'routes/search.tsx'),
  // Planes y suscripciones (spec de usuarios, paywall y suscripciones, §6 y §9). Va antes de `/:slug`.
  route('suscripcion', 'routes/suscripcion.tsx'),
  // Cuenta del lector (spec de usuarios, paywall y suscripciones, §4). Van antes de las direcciones de
  // parámetros: `/cuenta` y `/cuenta/...` no son una página ni una sección.
  route('cuenta', 'routes/cuenta.tsx'),
  route('cuenta/crear', 'routes/cuenta.crear.tsx'),
  route('cuenta/entrar', 'routes/cuenta.entrar.tsx'),
  route('cuenta/verificar', 'routes/cuenta.verificar.tsx'),
  route('cuenta/recuperar', 'routes/cuenta.recuperar.tsx'),
  route('cuenta/suscripcion', 'routes/cuenta.suscripcion.tsx'),
  // Pago simulado (§7.2): existe solo mientras no haya credenciales del medio de pago real.
  route('cuenta/pago', 'routes/cuenta.pago.tsx'),
  // Notas sin publicar, con un enlace que vence (ADR 0031).
  route('vista-previa/:token', 'routes/preview.tsx'),
  // Direcciones de la versión anterior del sitio: redirigen a la actual.
  route('nota/:slug', 'routes/note.tsx', { id: 'note-legacy' }),
  route(':section/:slug', 'routes/note.tsx', { id: 'note' }),
  route(':slug', 'routes/page.tsx', { id: 'page' }),
  route('*', 'routes/not-found.tsx'),
] satisfies RouteConfig
