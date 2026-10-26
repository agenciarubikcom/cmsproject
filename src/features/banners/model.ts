// Reglas del módulo Banners: presets, valores predeterminados, normalización, validación y variante
// efectiva por dispositivo. Funciones puras (sin React): se podrán reutilizar en el backend.
import { isSafeImageSource } from '../../lib/imageSafety'
import { safeExternalUrl } from '../portada/blockDesign'
import type { BannerAlign, BannerCodeConfig, BannerContentType, BannerDevice, BannerImageConfig, BannerPosition, BannerSize, BannerVariant } from './types'

export const BANNERS_SCHEMA_VERSION = 1
export const DEVICES: BannerDevice[] = ['desktop', 'tablet', 'mobile']
export const DEVICE_LABEL: Record<BannerDevice, string> = { desktop: 'Escritorio', tablet: 'Tablet', mobile: 'Móvil' }
export const CONTENT_LABEL: Record<BannerContentType, string> = { imagen: 'Imagen + enlace', codigo: 'Código publicitario' }

export const LIMITS = {
  name: 80,
  key: 40,
  campaign: 80,
  notes: 500,
  alt: 160,
  code: 20_000,
  size: [1, 2000] as const,
  maxWidth: [0, 2400] as const,
  sizesPerVariant: 8,
  margin: [0, 96] as const,
}

/**
 * Presets de tamaños habituales (formatos IAB tradicionales). Son una ayuda: no todos sirven en
 * cualquier dispositivo o proveedor y la lista no es exhaustiva.
 */
export const SIZE_PRESETS: Array<{ id: string; label: string; width: number; height: number }> = [
  { id: 'medium-rectangle', label: 'Medium Rectangle', width: 300, height: 250 },
  { id: 'leaderboard', label: 'Leaderboard', width: 728, height: 90 },
  { id: 'billboard', label: 'Billboard', width: 970, height: 250 },
  { id: 'super-leaderboard', label: 'Super Leaderboard', width: 970, height: 90 },
  { id: 'skyscraper', label: 'Skyscraper', width: 160, height: 600 },
  { id: 'portrait', label: 'Portrait', width: 300, height: 1050 },
  { id: 'mobile-banner', label: 'Mobile Banner', width: 320, height: 50 },
]

export function sizeLabel(s: BannerSize): string {
  const preset = SIZE_PRESETS.find((p) => p.width === s.width && p.height === s.height)
  return preset ? `${preset.label} ${s.width}×${s.height}` : `${s.width}×${s.height}`
}

/** Formato principal de una variante, para listados. */
export function formatLabel(v: BannerVariant): string {
  if (v.sizes.length === 0) return v.fluid ? 'Flexible' : 'Sin tamaño'
  return `${sizeLabel(v.sizes[0])}${v.sizes.length > 1 ? ` +${v.sizes.length - 1}` : ''}${v.fluid ? ' · flexible' : ''}`
}

// ---------------------------------------------------------------------------
// Valores predeterminados
// ---------------------------------------------------------------------------

export function defaultImage(): BannerImageConfig {
  return { src: '', alt: '', url: '', newTab: true }
}

export function defaultCode(): BannerCodeConfig {
  return { provider: 'html', code: '', adUnitPath: '' }
}

export function defaultVariant(mode: BannerVariant['mode'], size: BannerSize = { width: 728, height: 90 }): BannerVariant {
  return { mode, contentType: 'imagen', sizes: [size], fluid: false, reserve: { ...size }, maxWidth: 0, image: defaultImage(), code: defaultCode() }
}

export function createPosition(id: string, key: string, name: string, now: string): BannerPosition {
  return {
    id,
    key,
    name,
    enabled: true,
    campaign: '',
    notes: '',
    align: 'centro',
    variants: { desktop: defaultVariant('propia'), tablet: defaultVariant('heredar'), mobile: defaultVariant('heredar', { width: 320, height: 50 }) },
    createdAt: now,
    updatedAt: now,
  }
}

// ---------------------------------------------------------------------------
// Normalización (datos viejos, incompletos o alterados)
// ---------------------------------------------------------------------------

type Raw = Record<string, unknown>
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {})
const str = (v: unknown, fallback: string, max: number) => (typeof v === 'string' ? v.slice(0, max) : fallback)
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)
const int = (v: unknown, fallback: number, [min, max]: readonly [number, number]) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(max, Math.max(min, v))) : fallback)
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T => (options.includes(v as T) ? (v as T) : fallback)
export const ALIGNS: BannerAlign[] = ['izquierda', 'centro', 'derecha']
export const KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function normalizeSize(v: unknown, fallback: BannerSize, allowZeroWidth = false): BannerSize {
  const r = obj(v)
  return { width: int(r.width, fallback.width, [allowZeroWidth ? 0 : 1, LIMITS.size[1]]), height: int(r.height, fallback.height, LIMITS.size) }
}

function normalizeVariant(v: unknown, fallback: BannerVariant, device: BannerDevice): BannerVariant {
  const r = obj(v)
  const img = obj(r.image)
  const code = obj(r.code)
  const sizes = (Array.isArray(r.sizes) ? r.sizes : fallback.sizes).slice(0, LIMITS.sizesPerVariant).map((s) => normalizeSize(s, fallback.sizes[0] ?? { width: 300, height: 250 }))
  return {
    // Escritorio nunca hereda: es la base de las demás.
    mode: device === 'desktop' ? 'propia' : oneOf(r.mode, ['propia', 'heredar', 'oculta'] as const, fallback.mode),
    contentType: oneOf(r.contentType, ['imagen', 'codigo'] as const, fallback.contentType),
    sizes,
    fluid: bool(r.fluid, false),
    reserve: normalizeSize(r.reserve, sizes[0] ?? fallback.reserve, true),
    maxWidth: int(r.maxWidth, 0, LIMITS.maxWidth),
    image: {
      src: isSafeImageSource(img.src) ? img.src : '',
      alt: str(img.alt, '', LIMITS.alt),
      url: str(img.url, '', 2048),
      newTab: bool(img.newTab, true),
    },
    code: {
      provider: oneOf(code.provider, ['html', 'gpt'] as const, 'html'),
      // El snippet se conserva tal cual (sin recortar ni transformar), solo se limita su largo.
      code: typeof code.code === 'string' ? code.code.slice(0, LIMITS.code) : '',
      adUnitPath: str(code.adUnitPath, '', 200),
    },
  }
}

function slugKey(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, LIMITS.key) || 'banner'
  )
}

/** Identificador único derivado de un texto (agrega -2, -3… si ya existe). */
export function uniqueKey(base: string, taken: Iterable<string>): string {
  const used = new Set(taken)
  const root = slugKey(base)
  if (!used.has(root)) return root
  for (let i = 2; ; i++) {
    const candidate = `${root.slice(0, LIMITS.key - String(i).length - 1)}-${i}`
    if (!used.has(candidate)) return candidate
  }
}

export function normalizePosition(raw: unknown, fallbackId: string, now: string): BannerPosition {
  const r = obj(raw)
  const id = typeof r.id === 'string' && /^[\w-]{1,64}$/.test(r.id) ? r.id : fallbackId
  const name = str(r.name, '', LIMITS.name) || 'Banner sin nombre'
  const base = createPosition(id, typeof r.key === 'string' && KEY_PATTERN.test(r.key) ? r.key.slice(0, LIMITS.key) : slugKey(name), name, now)
  const variants = obj(r.variants)
  const desktop = normalizeVariant(variants.desktop, base.variants.desktop, 'desktop')
  return {
    ...base,
    enabled: bool(r.enabled, true),
    campaign: str(r.campaign, '', LIMITS.campaign),
    notes: str(r.notes, '', LIMITS.notes),
    align: oneOf(r.align, ALIGNS, 'centro'),
    variants: {
      desktop,
      tablet: normalizeVariant(variants.tablet, base.variants.tablet, 'tablet'),
      mobile: normalizeVariant(variants.mobile, base.variants.mobile, 'mobile'),
    },
    createdAt: str(r.createdAt, now, 40),
    updatedAt: str(r.updatedAt, now, 40),
  }
}

/** Normaliza la lista completa: ids e identificadores repetidos se corrigen sin perder posiciones. */
export function normalizePositions(raw: unknown, now: string): BannerPosition[] {
  const list = Array.isArray(raw) ? raw : []
  const ids = new Set<string>()
  const keys = new Set<string>()
  return list.map((item, i) => {
    let p = normalizePosition(item, `bnr-${i + 1}`, now)
    if (ids.has(p.id)) p = { ...p, id: `${p.id}-${i + 1}` }
    if (keys.has(p.key)) p = { ...p, key: uniqueKey(p.key, keys) }
    ids.add(p.id)
    keys.add(p.key)
    return p
  })
}

// ---------------------------------------------------------------------------
// Variante efectiva
// ---------------------------------------------------------------------------

/**
 * Lo que se muestra en un dispositivo: la variante propia, la de escritorio si hereda, o null si
 * está oculta. Nunca hay dos variantes visibles a la vez: se elige una por tamaño de pantalla.
 */
export function effectiveVariant(p: BannerPosition, device: BannerDevice): { variant: BannerVariant; inherited: boolean } | null {
  const v = p.variants[device]
  if (v.mode === 'oculta') return null
  if (v.mode === 'heredar') return { variant: p.variants.desktop, inherited: true }
  return { variant: v, inherited: false }
}

/** Espacio reservado de una variante (ancho 0 = todo el ancho disponible, solo en flexibles). */
export function reserveOf(v: BannerVariant): BannerSize {
  return v.reserve.width > 0 || v.fluid ? v.reserve : (v.sizes[0] ?? v.reserve)
}

// ---------------------------------------------------------------------------
// Snippets: análisis sin ejecutar
// ---------------------------------------------------------------------------

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'una clave privada'],
  [/\b[sr]k_(live|test)_[A-Za-z0-9]{10,}/, 'una clave secreta de API'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'una credencial de AWS'],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}/, 'un token de GitHub'],
  [/\bxox[abpr]-[A-Za-z0-9-]{10,}/, 'un token de Slack'],
  [/(api[_-]?secret|client[_-]?secret|private[_-]?key|access[_-]?token|password|contrase(ñ|n)a)\s*[:=]\s*["'][^"']{6,}["']/i, 'un secreto con nombre (secret, token o password)'],
]

/** Si el snippet parece contener una credencial privada, devuelve qué tipo; si no, null. */
export function findSecret(code: string): string | null {
  for (const [re, what] of SECRET_PATTERNS) if (re.test(code)) return what
  return null
}

export interface SnippetSummary {
  externalScripts: string[]
  inlineScripts: number
  iframes: number
  /** Menciona googletag / GPT: conviene usar el proveedor Google Ad Manager. */
  mentionsGpt: boolean
}

/**
 * Resume qué carga un snippet. Usa DOMParser en modo 'text/html', que construye el árbol sin
 * ejecutar scripts ni cargar recursos.
 */
export function analyzeSnippet(code: string): SnippetSummary {
  const doc = new DOMParser().parseFromString(code, 'text/html')
  const scripts = Array.from(doc.querySelectorAll('script'))
  return {
    externalScripts: scripts.map((s) => s.getAttribute('src')).filter((s): s is string => Boolean(s)),
    inlineScripts: scripts.filter((s) => !s.getAttribute('src') && (s.textContent ?? '').trim()).length,
    iframes: doc.querySelectorAll('iframe').length,
    mentionsGpt: /googletag|securepubads\.g\.doubleclick\.net/i.test(code),
  }
}

// ---------------------------------------------------------------------------
// Validación
// ---------------------------------------------------------------------------

export type BannerErrors = Record<string, string>
export const GPT_PATH = /^\/\d+(\/[A-Za-z0-9_.-]+)+$/

/** Ancho máximo de pantalla de cada dispositivo según los breakpoints del sitio (General). */
export function deviceMaxWidth(device: BannerDevice, breakpoints: { tablet: number; desktop: number }): number | null {
  return device === 'mobile' ? breakpoints.tablet - 1 : device === 'tablet' ? breakpoints.desktop - 1 : null
}

function validateVariant(v: BannerVariant, base: string, e: BannerErrors) {
  if (v.mode !== 'propia') return
  if (v.sizes.length === 0 && !v.fluid) e[`${base}.sizes`] = 'Agregá al menos un tamaño o marcá el espacio como flexible.'
  if (v.reserve.height < 1) e[`${base}.reserve`] = 'Indicá el alto del espacio reservado.'
  if (v.reserve.width === 0 && !v.fluid) e[`${base}.reserve`] = 'Indicá el ancho del espacio reservado (0 solo en espacios flexibles).'
  if (v.maxWidth > 0 && v.reserve.width > v.maxWidth) e[`${base}.maxWidth`] = 'El ancho máximo es menor que el espacio reservado.'
  if (v.contentType === 'imagen') {
    if (!v.image.src) e[`${base}.image.src`] = 'Cargá la imagen de la creatividad.'
    else if (!v.image.alt.trim()) e[`${base}.image.alt`] = 'Describí la imagen (texto alternativo).'
    if (v.image.url.trim()) {
      if (/^\s*(javascript|vbscript|data|file):/i.test(v.image.url)) e[`${base}.image.url`] = 'Ese tipo de enlace no está permitido. Usá una dirección http o https.'
      else if (!safeExternalUrl(v.image.url)) e[`${base}.image.url`] = 'La URL de destino no es válida. Usá una dirección http o https completa.'
    }
    return
  }
  if (v.code.provider === 'gpt') {
    if (!GPT_PATH.test(v.code.adUnitPath.trim())) e[`${base}.code.adUnitPath`] = 'Ruta de unidad de Ad Manager con el formato /código-de-red/unidad (p. ej. /1234567/home_superior).'
    return
  }
  if (!v.code.code.trim()) e[`${base}.code.code`] = 'Pegá el código del proveedor.'
  else {
    const secret = findSecret(v.code.code)
    if (secret) e[`${base}.code.code`] = `El código parece contener ${secret}. Las credenciales privadas no van en el código público: quitala antes de guardar.`
  }
}

/** Errores por ruta ('name', 'key', 'variants.mobile.sizes'…). */
export function validatePosition(p: BannerPosition, others: BannerPosition[]): BannerErrors {
  const e: BannerErrors = {}
  if (!p.name.trim()) e.name = 'El nombre es obligatorio.'
  if (!KEY_PATTERN.test(p.key)) e.key = 'Usá minúsculas, números y guiones (p. ej. home-superior).'
  else if (others.some((o) => o.id !== p.id && o.key === p.key)) e.key = 'Ya hay otra posición con ese identificador.'
  for (const d of DEVICES) validateVariant(p.variants[d], `variants.${d}`, e)
  return e
}

/** Avisos que no impiden guardar: creatividades más anchas que la pantalla del dispositivo. */
export function positionWarnings(p: BannerPosition, breakpoints: { tablet: number; desktop: number }): Partial<Record<BannerDevice, string>> {
  const out: Partial<Record<BannerDevice, string>> = {}
  for (const d of DEVICES) {
    const eff = effectiveVariant(p, d)
    const max = deviceMaxWidth(d, breakpoints)
    if (!eff || max === null) continue
    const wide = Math.max(reserveOf(eff.variant).width, ...eff.variant.sizes.map((s) => s.width))
    if (wide > max) out[d] = `${eff.inherited ? 'Hereda de escritorio un ancho' : 'Tiene un ancho'} de ${wide} px, mayor que la pantalla de ${DEVICE_LABEL[d].toLowerCase()} (hasta ${max} px). Definí una variante propia o ocultala.`
  }
  return out
}
