// `robots.txt` (ADR 0026): se puede indexar todo el sitio, salvo la API; sus imágenes públicas sí, porque
// las redes las piden para la vista previa al compartir (og:image). Tampoco la búsqueda (ADR 0030):
// resultados sin fin para cualquier texto. Indica dónde está el mapa del sitio.
import { siteBase } from '../seo'
import { siteData, siteSettings } from '../siteData.server'

export async function loader() {
  await siteData()
  const base = siteBase(siteSettings())
  const body = ['User-agent: *', 'Allow: /', 'Allow: /api/public/media/', 'Disallow: /api/', 'Disallow: /buscar', 'Disallow: /vista-previa/', 'Disallow: /cms-edit', '', `Sitemap: ${base}/sitemap.xml`, ''].join('\n')
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300' } })
}
