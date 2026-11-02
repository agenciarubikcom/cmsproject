// Tamaños de las fotos de la biblioteca (ADR 0036). La API genera cada ancho en WebP la primera vez que se
// pide (`?w=`) y el navegador elige el que necesita con `srcset`. Los comparten el panel, el sitio y la API.

/** Anchos que se generan. */
export const IMAGE_WIDTHS = [150, 320, 640, 960, 1280, 1920] as const

/** Formatos que se achican (fotos); los SVG, GIF y videos se sirven como se subieron. */
export const RESIZABLE_FORMATS: ReadonlySet<string> = new Set(['jpeg', 'png', 'webp'])

/** El ancho estándar más chico que cubre el pedido (o el mayor). null si no se pidió uno válido. */
export function variantWidth(raw: unknown): number | null {
  const w = Number(raw)
  if (!Number.isFinite(w) || w <= 0) return null
  return IMAGE_WIDTHS.find((x) => x >= w) ?? IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1]
}

/**
 * `srcset` de una foto de `width` px de ancho servida en `url`: los anchos menores que el original y, al
 * final, el original (la API nunca agranda). Sin ancho conocido (0), todos los tamaños. null si no es una foto.
 */
export function imageSrcSet(url: string, format: string, width: number): { srcSet: string; src: string } | null {
  if (!RESIZABLE_FORMATS.has(format)) return null
  if (!(width > 0)) width = IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1]
  const sep = url.includes('?') ? '&' : '?'
  const at = (w: number) => `${url}${sep}w=${w}`
  const smaller = IMAGE_WIDTHS.filter((w) => w < width)
  const full = variantWidth(width)!
  const parts = [...smaller.map((w) => `${at(w)} ${w}w`), `${at(full)} ${width}w`]
  // Para los navegadores que no usan srcset, un tamaño intermedio.
  return { srcSet: parts.join(', '), src: at(Math.min(full, 1280)) }
}
