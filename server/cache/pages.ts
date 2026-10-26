// Encabezados de caché de las páginas del sitio (ADR 0029). Pensados para Cloudflare delante del sitio:
// - el navegador siempre consulta (`max-age=0`) y la caché compartida guarda la página `s-maxage`
//   segundos; si está vencida, la sigue sirviendo un minuto mientras pide la nueva;
// - al publicar, la API borra la caché de Cloudflare (`watchEdgePurge`), así que `s-maxage` puede ser
//   largo; sin ese borrado configurado, conviene dejarlo corto (lo publicado tarda eso en verse);
// - lo que no existe, poco tiempo; los errores del servidor, nunca.

export function pageCacheControl(status: number, edgeSeconds: number): string {
  if (status === 200 || status === 301 || status === 308) return `public, max-age=0, s-maxage=${edgeSeconds}, stale-while-revalidate=60`
  if (status === 404 || status === 410) return `public, max-age=0, s-maxage=${Math.min(edgeSeconds, 60)}`
  return 'no-store'
}

/** SITE_EDGE_SECONDS: cuánto guarda la caché compartida una página (por defecto 60 s). */
export function edgeSeconds(env: Record<string, string | undefined>): number {
  const n = Number(env.SITE_EDGE_SECONDS)
  return Number.isInteger(n) && n >= 0 && n <= 31_536_000 ? n : 60
}
