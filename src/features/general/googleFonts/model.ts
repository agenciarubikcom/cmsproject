// Google Fonts sin descargar todas las fuentes (ver docs/decisions/0013).
// - El catálogo (catalog.json) son solo nombres, categoría y pesos: se carga cuando se abre el
//   selector, como un archivo aparte del panel.
// - Del servidor de Google se descargan solo las fuentes elegidas, y en el selector la muestra de
//   la que se está mirando (solo las letras del texto de muestra, parámetro `text`).
// - Las URLs se arman acá, con nombres validados: nunca se acepta una URL escrita a mano para
//   una fuente de Google.

export type GoogleCategory = 'sans-serif' | 'serif' | 'display' | 'handwriting' | 'monospace'

export interface GoogleFamily {
  family: string
  category: GoogleCategory
  /** Pesos disponibles (100–900). */
  weights: number[]
  italic: boolean
}

export const GOOGLE_CATEGORIES: Array<{ value: GoogleCategory; label: string }> = [
  { value: 'serif', label: 'Serif' },
  { value: 'sans-serif', label: 'Sans serif' },
  { value: 'display', label: 'Display' },
  { value: 'handwriting', label: 'Manuscrita' },
  { value: 'monospace', label: 'Monoespaciada' },
]

const CATEGORY_CODES: Record<string, GoogleCategory> = { s: 'sans-serif', f: 'serif', d: 'display', h: 'handwriting', m: 'monospace' }

/** Respaldo según la categoría, mientras carga o si no hay conexión. */
export const CATEGORY_FALLBACK: Record<GoogleCategory, string> = {
  serif: 'Georgia, "Times New Roman", serif',
  'sans-serif': 'system-ui, Arial, sans-serif',
  display: 'system-ui, Arial, sans-serif',
  handwriting: 'cursive',
  monospace: 'ui-monospace, Menlo, Consolas, monospace',
}

/** Nombre válido de una familia de Google Fonts (letras, números y espacios). */
export const GOOGLE_FAMILY = /^[A-Za-z0-9 ]{1,80}$/

export interface GoogleCatalog {
  version: string
  generatedAt: string
  families: GoogleFamily[]
}

type RawCatalog = { version?: string; generatedAt?: string; families?: unknown }

export function parseCatalog(raw: RawCatalog): GoogleCatalog {
  const families: GoogleFamily[] = []
  for (const row of Array.isArray(raw.families) ? raw.families : []) {
    if (!Array.isArray(row)) continue
    const [family, cat, w, it] = row as [unknown, unknown, unknown, unknown]
    if (typeof family !== 'string' || !GOOGLE_FAMILY.test(family) || typeof cat !== 'string' || !CATEGORY_CODES[cat] || typeof w !== 'string') continue
    const weights = [...w].map((d) => Number(d) * 100).filter((n) => n >= 100 && n <= 900)
    if (weights.length) families.push({ family, category: CATEGORY_CODES[cat], weights, italic: it === 1 })
  }
  return { version: String(raw.version ?? ''), generatedAt: String(raw.generatedAt ?? ''), families }
}

let cache: Promise<GoogleCatalog> | null = null
/** Carga el catálogo una sola vez (archivo aparte: no pesa en el resto del panel). */
export function loadGoogleCatalog(): Promise<GoogleCatalog> {
  cache ??= import('./catalog.json').then((m) => parseCatalog((m.default ?? m) as RawCatalog)).catch((err) => {
    cache = null
    throw err
  })
  return cache
}

/** Pesos válidos, sin repetir y en orden. */
export function cleanWeights(weights: unknown): number[] {
  if (!Array.isArray(weights)) return []
  return [...new Set(weights.filter((w): w is number => Number.isInteger(w) && w >= 100 && w <= 900 && w % 100 === 0))].sort((a, b) => a - b)
}

/** Pesos con los que se agrega una familia: normal y negrita (o los más cercanos que tenga). */
export function defaultWeights(available: number[]): number[] {
  if (available.length === 0) return [400]
  const nearest = (target: number) => available.reduce((best, w) => (Math.abs(w - target) < Math.abs(best - target) ? w : best), available[0])
  return cleanWeights([nearest(400), nearest(700)])
}

const familyParam = (family: string) => encodeURIComponent(family.trim()).replace(/%20/g, '+')

/** Hoja de estilos de Google Fonts con solo los pesos elegidos. null si los datos no son válidos. */
export function googleFontsUrl(family: string, weights: number[], italic = false): string | null {
  const w = cleanWeights(weights)
  if (!GOOGLE_FAMILY.test(family.trim()) || w.length === 0) return null
  const axis = italic ? `ital,wght@${[...w.map((x) => `0,${x}`), ...w.map((x) => `1,${x}`)].join(';')}` : `wght@${w.join(';')}`
  return `https://fonts.googleapis.com/css2?family=${familyParam(family)}:${axis}&display=swap`
}

export const SAMPLE_TEXT = 'Un equipo de estudiantes construye un telescopio. Áá Éé Íí Óó Úú Ññ ¿? ¡! 0123456789'

/** Muestra para el selector: los pesos elegidos, pero solo con las letras del texto de muestra (pocos KB). */
export function googlePreviewUrl(family: string, weights: number[], text = SAMPLE_TEXT): string | null {
  const w = cleanWeights(weights)
  if (!GOOGLE_FAMILY.test(family.trim()) || w.length === 0) return null
  const unique = [...new Set([...text])].join('')
  return `https://fonts.googleapis.com/css2?family=${familyParam(family)}:wght@${w.join(';')}&text=${encodeURIComponent(unique)}&display=swap`
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

/** Filtra el catálogo por texto (sin acentos ni mayúsculas) y categorías. Lo que empieza igual, primero. */
export function searchFamilies(families: GoogleFamily[], query: string, categories: GoogleCategory[] = []): GoogleFamily[] {
  const q = fold(query.trim())
  const cats = new Set(categories)
  const hits = families.filter((f) => (cats.size === 0 || cats.has(f.category)) && (!q || fold(f.family).includes(q)))
  if (!q) return hits
  return hits.sort((a, b) => Number(!fold(a.family).startsWith(q)) - Number(!fold(b.family).startsWith(q)) || a.family.localeCompare(b.family, 'en'))
}
