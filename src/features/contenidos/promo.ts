// Promo de una nota (ADR 0014): cómo se presenta la nota cuando aparece agrupada (portadas, listados,
// grillas, bloques dentro de otras notas), no la nota en sí. Cada campo es opcional: vacío = se usa
// el de la nota. En Portada, el Título y Copete Portada de un bloque siguen teniendo prioridad.
//
// Video: YouTube (solo el id de 11 caracteres más opciones; nunca se guarda la URL ni HTML) o un clip
// propio: un archivo de la biblioteca (`media:<id>`, MP4/WebM, ADR 0016) o una URL https directa a un
// archivo de video (.mp4/.webm). El de YouTube se muestra con la técnica “lite” (primero una imagen y
// recién después el reproductor) y puede repetir solo un tramo (`length`, por defecto 30 s).
import { isMediaRef } from '../../lib/mediaRef'
import type { Note } from './types'

export interface PromoVideo {
  provider: 'youtube'
  /** Id del video de YouTube (11 caracteres). */
  id: string
  /** Segundo desde el que empieza (opcional). */
  start?: number
  /**
   * Segundos del tramo que se repite (desde `start`). Sin valor, 30 (también para las promos guardadas
   * antes de existir el tramo); 0 = el video entero. El reproductor se detiene al final del tramo y
   * vuelve a su inicio (no sigue con el resto).
   */
  length?: number
}

/** Tramo del loop: por defecto 30 s; entre 3 s y 2 minutos, o 0 para el video entero. */
export const PROMO_VIDEO = { defaultLength: 30, minLength: 3, maxLength: 120, lengths: [10, 15, 20, 30, 45, 60, 90, 120] } as const

/** Segundos como reloj: 65 → "1:05", 3725 → "1:02:05". */
export function formatClock(seconds: number): string {
  const t = Math.max(0, Math.floor(seconds))
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const sec = String(t % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

/** "1:05", "1:02:05" o "65" → segundos; null si no se entiende. */
export function parseClock(text: string): number | null {
  const parts = text.trim().split(':')
  if (!parts.length || parts.length > 3 || parts.some((p) => !/^\d{1,5}$/.test(p))) return null
  const n = parts.map(Number)
  if (n.length > 1 && n.slice(1).some((x) => x > 59)) return null
  const total = n.reduce((acc, x) => acc * 60 + x, 0)
  return total < 86_400 ? total : null
}

/** Segundo en el que termina el tramo, o undefined si se repite el video entero. */
export function segmentEnd(video: PromoVideo): number | undefined {
  if (video.length === 0) return undefined
  return (video.start ?? 0) + (video.length ?? PROMO_VIDEO.defaultLength)
}

export interface NotePromo {
  volanta?: string
  title?: string
  copete?: string
  /** Imagen de la promo (URL https o data URI de imagen, como la principal). */
  image?: string
  imageAlt?: string
  /** Video de YouTube en loop, sin sonido, en lugar de la imagen. */
  video?: PromoVideo
  /**
   * Clip de video propio: de fondo, en loop y sin sonido, sin cargar nada de YouTube. Es un archivo de
   * la biblioteca (`media:<id>`, MP4 o WebM, ADR 0016) o una URL https directa a un archivo de video
   * (.mp4/.webm). Excluye a `video` (uno u otro).
   */
  clip?: string
  /** Tamaño del título en los bloques. Sin valor, el de cada bloque. */
  titleSize?: PromoTitleSize
}

/** Tamaños del título de la promo: pasos de la escala tipográfica de General. */
export type PromoTitleSize = 'chico' | 'mediano' | 'grande' | 'muy-grande'

export const PROMO_TITLE_SIZES: Record<PromoTitleSize, { label: string; fontSize: string }> = {
  chico: { label: 'Chico (texto base)', fontSize: 'var(--site-font-size, 1rem)' },
  mediano: { label: 'Mediano (H3)', fontSize: 'var(--site-h3, 1.25rem)' },
  grande: { label: 'Grande (H2)', fontSize: 'var(--site-h2, 1.5rem)' },
  'muy-grande': { label: 'Muy grande (H1)', fontSize: 'var(--site-h1, 2rem)' },
}

export const isPromoTitleSize = (v: unknown): v is PromoTitleSize => typeof v === 'string' && Object.hasOwn(PROMO_TITLE_SIZES, v)

/** Estilo del título de una promo en un bloque; vacío si usa el tamaño del bloque. */
export function promoTitleStyle(size: PromoTitleSize | undefined): { fontSize?: string } {
  return size ? { fontSize: PROMO_TITLE_SIZES[size].fontSize } : {}
}

export const PROMO_LIMITS = { volanta: 60, title: 160, copete: 320, imageAlt: 150 } as const

const YT_ID = /^[A-Za-z0-9_-]{11}$/

/**
 * Id de un video de YouTube a partir de lo que se pega: enlace (youtube.com/watch?v=, youtu.be/,
 * /shorts/, /embed/, /live/, m. o music.) o el id solo. null si no es un video de YouTube.
 */
export function parseYouTube(input: string): { id: string; start?: number } | null {
  const raw = input.trim()
  if (YT_ID.test(raw)) return { id: raw }
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const host = url.hostname.replace(/^(www|m|music)\./, '')
  let id: string | null = null
  if (host === 'youtu.be') id = url.pathname.split('/')[1] ?? null
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') id = url.searchParams.get('v')
    else {
      const m = /^\/(shorts|embed|live|v)\/([^/?#]+)/.exec(url.pathname)
      id = m ? m[2] : null
    }
  }
  if (!id || !YT_ID.test(id)) return null
  const t = url.searchParams.get('t') ?? url.searchParams.get('start')
  const start = t ? parseStart(t) : undefined
  return start ? { id, start } : { id }
}

function parseStart(t: string): number | undefined {
  if (/^\d+$/.test(t)) return Number(t)
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(t)
  if (!m || !t) return undefined
  const s = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)
  return s > 0 ? s : undefined
}

/** Extensiones de un archivo de video propio (MP4/WebM) servido desde una URL https. */
const VIDEO_FILE = /\.(mp4|webm)$/i

/**
 * URL https directa a un archivo de video (.mp4 o .webm) para usarla como clip propio, sin YouTube.
 * Solo https (en un sitio https un http se bloquearía); se admiten parámetros (por ejemplo, URLs
 * firmadas). Devuelve la URL normalizada o null si no es una dirección de video válida.
 */
export function parseVideoUrl(input: string): string | null {
  const raw = input.trim()
  if (!raw) return null
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  return url.protocol === 'https:' && VIDEO_FILE.test(url.pathname) ? url.href : null
}

/**
 * Imagen aceptable: https, data URI de imagen (las de ejemplo son SVG) o archivo de la biblioteca
 * (`media:<id>`). Se muestran solo con <img>, donde un SVG no ejecuta código.
 */
const safeImage = (v: unknown): string => (typeof v === 'string' && (/^https:\/\//.test(v) || /^data:image\/(png|jpe?g|webp|gif|svg\+xml)[;,]/.test(v) || isMediaRef(v)) ? v : '')
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max * 2) : '')

/** Normaliza lo guardado (o importado): solo campos conocidos y valores seguros. undefined si está vacía. */
export function normalizePromo(raw: unknown): NotePromo | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const promo: NotePromo = {}
  const volanta = text(r.volanta, PROMO_LIMITS.volanta)
  const title = text(r.title, PROMO_LIMITS.title)
  const copete = text(r.copete, PROMO_LIMITS.copete)
  const image = safeImage(r.image)
  const imageAlt = text(r.imageAlt, PROMO_LIMITS.imageAlt)
  if (volanta) promo.volanta = volanta
  if (title) promo.title = title
  if (copete) promo.copete = copete
  if (image) {
    promo.image = image
    if (imageAlt) promo.imageAlt = imageAlt
  }
  const v = r.video as Record<string, unknown> | undefined
  if (v && typeof v === 'object' && v.provider === 'youtube' && typeof v.id === 'string' && YT_ID.test(v.id)) {
    const start = typeof v.start === 'number' && Number.isInteger(v.start) && v.start > 0 && v.start < 86_400 ? v.start : undefined
    const length = typeof v.length === 'number' && Number.isInteger(v.length) && (v.length === 0 || (v.length >= PROMO_VIDEO.minLength && v.length <= PROMO_VIDEO.maxLength)) ? v.length : undefined
    const video: PromoVideo = { provider: 'youtube', id: v.id }
    if (start) video.start = start
    if (length !== undefined) video.length = length
    promo.video = video
  }
  // Clip propio: de la biblioteca (`media:<id>`) o una URL https a un .mp4/.webm. Si hay los dos (dato
  // alterado), gana el clip, que no depende de YouTube.
  const clip = isMediaRef(r.clip) ? r.clip : typeof r.clip === 'string' ? parseVideoUrl(r.clip) : null
  if (clip) {
    promo.clip = clip
    delete promo.video
  }
  if (isPromoTitleSize(r.titleSize)) promo.titleSize = r.titleSize
  return Object.keys(promo).length ? promo : undefined
}

export function hasPromo(note: Pick<Note, 'promo'>): boolean {
  return Boolean(note.promo && Object.keys(note.promo).length)
}

/** Lo que se muestra de una nota agrupada: la promo si la tiene, si no, la nota. */
export interface PromoView {
  volanta: string
  title: string
  copete: string
  image: string
  imageAlt: string
  video?: PromoVideo
  /** Clip propio: de la biblioteca (`media:<id>`) o una URL https a un archivo de video. */
  clip?: string
  titleSize?: PromoTitleSize
}

export function promoView(note: Pick<Note, 'volanta' | 'title' | 'copete' | 'image' | 'imageAlt' | 'promo'>): PromoView {
  const p = note.promo ?? {}
  const ownImage = Boolean(p.image)
  return {
    volanta: p.volanta?.trim() || note.volanta,
    title: p.title?.trim() || note.title,
    copete: p.copete?.trim() || note.copete,
    image: ownImage ? p.image! : note.image,
    imageAlt: ownImage ? p.imageAlt ?? '' : note.imageAlt,
    video: p.clip ? undefined : p.video,
    clip: p.clip,
    titleSize: p.titleSize,
  }
}

/** Imagen de vista previa de un video de YouTube (sirve de póster si la promo no tiene imagen). */
export const youTubePoster = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`

/**
 * Reproductor de YouTube para promos: en loop, sin sonido, sin controles ni videos relacionados, y
 * desde youtube-nocookie.com (no deja cookies hasta reproducir). El id ya viene validado.
 */
/** Origen del reproductor; sus mensajes (estado de reproducción) solo se aceptan de acá. */
export const YOUTUBE_PLAYER_ORIGIN = 'https://www.youtube-nocookie.com'

/** Lo que interesa de un mensaje del reproductor: su estado (1 = reproduciendo, 0 = terminó) y el segundo actual. */
export interface YouTubePlayerInfo {
  state?: number
  time?: number
  /** Duración del video en segundos (la manda el reproductor cuando la conoce). */
  duration?: number
}

/**
 * Lee un mensaje del reproductor de YouTube (postMessage con JSON). Devuelve null si no trae estado
 * ni segundo. Nunca ejecuta nada del mensaje: solo lee dos números.
 */
export function youTubePlayerInfo(data: unknown): YouTubePlayerInfo | null {
  let msg: unknown = data
  if (typeof data === 'string') {
    if (data.length > 20000) return null
    try {
      msg = JSON.parse(data)
    } catch {
      return null
    }
  }
  if (!msg || typeof msg !== 'object') return null
  const { event, info } = msg as { event?: unknown; info?: unknown }
  const out: YouTubePlayerInfo = {}
  if (event === 'onStateChange' && typeof info === 'number') out.state = info
  else if ((event === 'infoDelivery' || event === 'initialDelivery') && info && typeof info === 'object') {
    const { playerState, currentTime, duration } = info as { playerState?: unknown; currentTime?: unknown; duration?: unknown }
    if (typeof playerState === 'number') out.state = playerState
    if (typeof currentTime === 'number' && Number.isFinite(currentTime)) out.time = currentTime
    if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0 && duration < 86_400) out.duration = duration
  }
  return out.state === undefined && out.time === undefined && out.duration === undefined ? null : out
}

/** ¿El mensaje dice que está reproduciendo? null si no trae el estado. */
export function youTubePlayingFromMessage(data: unknown): boolean | null {
  const info = youTubePlayerInfo(data)
  return info?.state === undefined ? null : info.state === 1
}

export function youTubeLoopSrc(video: PromoVideo, origin?: string): string {
  const params = new URLSearchParams({ autoplay: '1', mute: '1', loop: '1', playlist: video.id, controls: '0', playsinline: '1', rel: '0', disablekb: '1', iv_load_policy: '3', fs: '0', enablejsapi: '1' })
  if (video.start) params.set('start', String(video.start))
  // Con tramo: se detiene al final y el panel lo vuelve al inicio del tramo. El loop propio de YouTube
  // reinicia desde el segundo 0, así que no se usa.
  const end = segmentEnd(video)
  if (end) {
    params.set('end', String(end))
    params.delete('loop')
    params.delete('playlist')
  }
  // Con enablejsapi, el reproductor avisa su estado (para sacar la imagen recién cuando el video corre).
  if (origin && /^https?:\/\/[^/]+$/.test(origin)) params.set('origin', origin)
  return `https://www.youtube-nocookie.com/embed/${video.id}?${params.toString()}`
}

export function promoErrors(promo: NotePromo | undefined): Partial<Record<'promoTitle' | 'promoCopete' | 'promoVolanta' | 'promoImageAlt', string>> {
  const e: Partial<Record<'promoTitle' | 'promoCopete' | 'promoVolanta' | 'promoImageAlt', string>> = {}
  if (!promo) return e
  const long = (v: string | undefined, max: number) => (v && v.length > max ? `Hasta ${max} caracteres (tiene ${v.length}).` : undefined)
  const t = long(promo.title, PROMO_LIMITS.title)
  const c = long(promo.copete, PROMO_LIMITS.copete)
  const v = long(promo.volanta, PROMO_LIMITS.volanta)
  const a = long(promo.imageAlt, PROMO_LIMITS.imageAlt)
  if (t) e.promoTitle = t
  if (c) e.promoCopete = c
  if (v) e.promoVolanta = v
  if (a) e.promoImageAlt = a
  return e
}
