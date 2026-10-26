// Reglas puras de la biblioteca de archivos (ADR 0016): límites, normalización de lo guardado,
// validación de los datos editables, búsqueda y compatibilidad con cada lugar de uso.
import type { MediaAccept, MediaAsset, MediaFormat, MediaKind, MediaLibraryData } from './types'

export const MEDIA_SCHEMA_VERSION = 1

export const MEDIA_LIMITS = {
  /** Peso máximo por imagen. */
  imageBytes: 10 * 1024 * 1024,
  /** Peso máximo por video (clips cortos para promos). */
  videoBytes: 40 * 1024 * 1024,
  /** Duración máxima de un clip. */
  videoSeconds: 120,
  /** Cantidad máxima de archivos en la biblioteca del prototipo. */
  assets: 500,
  name: 120,
  alt: 150,
  credit: 120,
  tags: 10,
  tag: 30,
} as const

export const MEDIA_MIME: Record<MediaFormat, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  mp4: 'video/mp4',
  webm: 'video/webm',
}

export const FORMAT_LABEL: Record<MediaFormat, string> = { png: 'PNG', jpeg: 'JPG', webp: 'WebP', gif: 'GIF', svg: 'SVG', ico: 'ICO', mp4: 'MP4', webm: 'WebM' }

export const KIND_OF: Record<MediaFormat, MediaKind> = { png: 'image', jpeg: 'image', webp: 'image', gif: 'image', svg: 'image', ico: 'image', mp4: 'video', webm: 'video' }

/** Lo que acepta el campo de subida de la biblioteca (atributo accept). */
export const UPLOAD_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/x-icon,image/vnd.microsoft.icon,video/mp4,video/webm'

/** Video por la firma del archivo: MP4 (`ftyp` en el byte 4) o WebM (cabecera EBML). */
export function sniffVideo(bytes: Uint8Array): 'mp4' | 'webm' | null {
  if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return 'mp4'
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'webm'
  return null
}

const ID = /^[A-Za-z0-9_-]{1,64}$/
const FORMATS = Object.keys(MEDIA_MIME) as MediaFormat[]
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)

export function cleanTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  for (const t of raw) {
    if (typeof t !== 'string') continue
    const v = t.trim().replace(/\s+/g, ' ').slice(0, MEDIA_LIMITS.tag)
    if (v && !out.some((o) => o.toLowerCase() === v.toLowerCase())) out.push(v)
    if (out.length >= MEDIA_LIMITS.tags) break
  }
  return out
}

/** Normaliza un archivo guardado o importado. null si no se puede usar. */
export function normalizeAsset(raw: unknown, now: string): MediaAsset | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== 'string' || !ID.test(r.id)) return null
  if (!FORMATS.includes(r.format as MediaFormat)) return null
  const format = r.format as MediaFormat
  const kind = KIND_OF[format]
  const asset: MediaAsset = {
    id: r.id,
    kind,
    format,
    mime: MEDIA_MIME[format],
    name: str(r.name, MEDIA_LIMITS.name) || 'Sin nombre',
    bytes: num(r.bytes),
    width: Math.round(num(r.width)),
    height: Math.round(num(r.height)),
    alt: str(r.alt, MEDIA_LIMITS.alt),
    credit: str(r.credit, MEDIA_LIMITS.credit),
    tags: cleanTags(r.tags),
    sha256: typeof r.sha256 === 'string' && /^[a-f0-9]{16,64}$/.test(r.sha256) ? r.sha256 : '',
    origin: r.origin === 'demo' ? 'demo' : 'subida',
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : now,
  }
  if (kind === 'video') asset.duration = Math.min(num(r.duration), 86_400)
  return asset
}

export function normalizeLibrary(raw: unknown, now: string): MediaLibraryData | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!Array.isArray(r.assets)) return null
  const seen = new Set<string>()
  const assets: MediaAsset[] = []
  for (const a of r.assets) {
    const asset = normalizeAsset(a, now)
    if (!asset || seen.has(asset.id)) continue
    seen.add(asset.id)
    assets.push(asset)
    if (assets.length >= MEDIA_LIMITS.assets) break
  }
  return { schemaVersion: MEDIA_SCHEMA_VERSION, assets }
}

export type MediaMetaErrors = Partial<Record<'name' | 'alt' | 'credit' | 'tags', string>>

/** Datos editables de un archivo: nombre obligatorio y largos máximos. */
export function validateAssetMeta(meta: Pick<MediaAsset, 'name' | 'alt' | 'credit' | 'tags'>): MediaMetaErrors {
  const e: MediaMetaErrors = {}
  if (!meta.name.trim()) e.name = 'Poné un nombre para encontrar el archivo.'
  else if (meta.name.length > MEDIA_LIMITS.name) e.name = `Hasta ${MEDIA_LIMITS.name} caracteres.`
  if (meta.alt.length > MEDIA_LIMITS.alt) e.alt = `Hasta ${MEDIA_LIMITS.alt} caracteres.`
  if (meta.credit.length > MEDIA_LIMITS.credit) e.credit = `Hasta ${MEDIA_LIMITS.credit} caracteres.`
  if (meta.tags.length > MEDIA_LIMITS.tags) e.tags = `Hasta ${MEDIA_LIMITS.tags} etiquetas.`
  return e
}

export type MediaSort = 'recientes' | 'nombre' | 'peso'
export type MediaKindFilter = 'todos' | MediaKind

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Búsqueda por nombre, texto alternativo, crédito y etiquetas (sin distinguir acentos). */
export function filterAssets(assets: MediaAsset[], { query = '', kind = 'todos', sort = 'recientes' }: { query?: string; kind?: MediaKindFilter; sort?: MediaSort }): MediaAsset[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  const out = assets.filter((a) => {
    if (kind !== 'todos' && a.kind !== kind) return false
    if (!words.length) return true
    const hay = fold([a.name, a.alt, a.credit, ...a.tags].join(' '))
    return words.every((w) => hay.includes(w))
  })
  return out.sort((a, b) => (sort === 'nombre' ? a.name.localeCompare(b.name, 'es') : sort === 'peso' ? b.bytes - a.bytes : b.createdAt.localeCompare(a.createdAt)))
}

/** ¿Sirve este archivo en un lugar? Devuelve el motivo si no. */
export function acceptProblem(asset: MediaAsset, accept: MediaAccept): string | null {
  if (!accept.kinds.includes(asset.kind)) return asset.kind === 'video' ? 'Acá van imágenes, no videos.' : 'Acá va un video.'
  if (accept.formats && !accept.formats.includes(asset.format)) return `Formato ${FORMAT_LABEL[asset.format]} no admitido acá (${accept.formats.map((f) => FORMAT_LABEL[f]).join(', ')}).`
  if (accept.maxBytes && asset.bytes > accept.maxBytes) return `Pesa ${formatBytes(asset.bytes)}; acá el máximo es ${formatBytes(accept.maxBytes)}.`
  return null
}

export function formatBytes(n: number): string {
  if (n < 1000) return `${n} B`
  if (n < 1_000_000) return `${Math.round(n / 1000)} KB`
  return `${(n / 1_000_000).toFixed(n < 10_000_000 ? 1 : 0).replace('.', ',')} MB`
}

export function formatDuration(seconds: number): string {
  const t = Math.round(seconds)
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

/** Nombre a partir del archivo: sin extensión, con espacios en lugar de guiones. */
export function nameFromFile(fileName: string): string {
  const base = fileName.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_-]+/g, ' ').trim()
  return (base || 'Archivo').slice(0, MEDIA_LIMITS.name)
}
