// Rutas del sitio público (ADR 0026). Las fijas van antes que las de parámetros: `/seccion/<slug>` y
// `/nota/<slug>` no se confunden con `/<sección>/<slug>` porque las categorías no pueden usar esos
// nombres (RESERVED_CATEGORY_SLUGS).
import { index, route, type RouteConfig } from '@react-router/dev/routes'

export default [
  index('routes/page.tsx', { id: 'home' }),
  route('robots.txt', 'routes/robots.ts'),
  route('sitemap.xml', 'routes/sitemap.ts'),
  // Estado para un monitor externo (ADR 0037).
  route('healthz', 'routes/healthz.ts'),
  route('seccion/:slug', 'routes/section.tsx'),
  // Listados (ADR 0030).
  route('tag/:slug', 'routes/tag.tsx'),
  route('autor/:slug', 'routes/author.tsx'),
  route('buscar', 'routes/search.tsx'),
  // Notas sin publicar, con un enlace que vence (ADR 0031).
  route('vista-previa/:token', 'routes/preview.tsx'),
  // Direcciones de la versión anterior del sitio: redirigen a la actual.
  route('nota/:slug', 'routes/note.tsx', { id: 'note-legacy' }),
  route(':section/:slug', 'routes/note.tsx', { id: 'note' }),
  route(':slug', 'routes/page.tsx', { id: 'page' }),
  route('*', 'routes/not-found.tsx'),
] satisfies RouteConfig
