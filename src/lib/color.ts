// Utilidades de color (WCAG 2.x). Funciones puras: las usan General (contraste de la paleta) y los
// bloques en grilla (colores automáticos del texto según el fondo).

export const HEX = /^#[0-9a-f]{6}$/i

/** Normaliza un HEX escrito a mano: agrega #, expande #abc a #aabbcc y pasa a minúsculas. */
export function normalizeHex(value: string): string {
  let v = value.trim().toLowerCase()
  if (!v.startsWith('#')) v = `#${v}`
  if (/^#[0-9a-f]{3}$/.test(v)) v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`
  return v
}

function channels(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('')}`
}

/** Luminancia relativa (WCAG): canales linealizados desde sRGB y ponderados 0,2126 / 0,7152 / 0,0722. */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = channels(hex)
    .map((c) => c / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Relación de contraste WCAG entre dos colores HEX: (L1 + 0,05) / (L2 + 0,05), de 1 a 21. 0 si alguno no es válido. */
export function contrastRatio(a: string, b: string): number {
  if (!HEX.test(a) || !HEX.test(b)) return 0
  const [l1, l2] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x)
  return (l1 + 0.05) / (l2 + 0.05)
}

/** Mezcla dos colores: t = 0 devuelve a, t = 1 devuelve b. */
export function mix(a: string, b: string, t: number): string {
  const ca = channels(a)
  const cb = channels(b)
  return toHex([0, 1, 2].map((i) => ca[i] + (cb[i] - ca[i]) * t) as [number, number, number])
}

export const WHITE = '#ffffff'
export const NEAR_BLACK = '#111111'
const BLACK = '#000000'

/** Contraste mínimo AA para texto normal. */
export const AA_NORMAL = 4.5

/**
 * Texto blanco o negro según la luminancia relativa del fondo: el que logre más contraste.
 * En el lado oscuro se prefiere #111111 a negro puro cuando también alcanza 4,5:1.
 */
export function bestTextColor(background: string): string {
  const white = contrastRatio(WHITE, background)
  const black = contrastRatio(BLACK, background)
  if (white >= black) return WHITE
  return contrastRatio(NEAR_BLACK, background) >= AA_NORMAL ? NEAR_BLACK : BLACK
}

/**
 * Acerca `color` hacia `towards` hasta lograr `min` de contraste sobre `background`.
 * Si ni siquiera `towards` lo logra, devuelve `towards` (el máximo posible).
 */
export function ensureContrast(color: string, background: string, towards: string, min = AA_NORMAL): string {
  if (contrastRatio(color, background) >= min) return color
  for (let t = 0.1; t < 1; t += 0.1) {
    const candidate = mix(color, towards, t)
    if (contrastRatio(candidate, background) >= min) return candidate
  }
  return towards
}
