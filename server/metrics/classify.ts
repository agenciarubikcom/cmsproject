// Clasificación de una visita (ADR 0038). Funciones puras: de dónde llegó el lector y desde qué dispositivo.

export const PAGE_KINDS = ['portada', 'pagina', 'seccion', 'nota', 'tag', 'autor', 'buscar', 'otra'] as const
export type PageKind = (typeof PAGE_KINDS)[number]

export type ReferrerKind = 'buscadores' | 'redes' | 'directo' | 'interno' | 'otros'
export type DeviceKind = 'celular' | 'tablet' | 'escritorio'

const SEARCH = /(^|\.)(google|bing|duckduckgo|yahoo|yandex|ecosia|baidu|qwant|brave)\.[a-z.]+$|^search\./
const SOCIAL = /(^|\.)(facebook|fb|instagram|twitter|x|t|linkedin|lnkd|whatsapp|wa|tiktok|reddit|youtube|youtu|telegram|t\.me|threads|pinterest|bsky)\.[a-z.]+$|^(l|lm|m)\.facebook\.com$|^t\.co$|^t\.me$/

/** De dónde llegó: la página anterior (`referrer`), comparada con el dominio del sitio (`siteHost`). */
export function referrerKind(referrer: unknown, siteHost: string): ReferrerKind {
  if (typeof referrer !== 'string' || !referrer) return 'directo'
  let host: string
  try {
    host = new URL(referrer).hostname.toLowerCase()
  } catch {
    return 'directo'
  }
  if (!host) return 'directo'
  if (siteHost && (host === siteHost || host.endsWith(`.${siteHost}`))) return 'interno'
  if (SEARCH.test(host)) return 'buscadores'
  if (SOCIAL.test(host)) return 'redes'
  return 'otros'
}

/** Dispositivo según el navegador (aproximado: alcanza para ver la proporción). */
export function deviceKind(userAgent: unknown): DeviceKind {
  const ua = typeof userAgent === 'string' ? userAgent : ''
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)) return 'tablet'
  if (/Mobi|iPhone|iPod|Android|BlackBerry|Opera Mini|IEMobile/i.test(ua)) return 'celular'
  return 'escritorio'
}

/** Ids de lo que se vio (notas, categorías, páginas, tags, autores). */
export const REF_ID = /^[\w.:-]{0,160}$/

/** Fecha (AAAA-MM-DD) en la zona del medio: el «día» de las métricas es el del medio, no el del servidor. */
export function dayIn(timeZone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  } catch {
    return now.toISOString().slice(0, 10)
  }
}
