// Verificación de un archivo subido a la API (ADR 0023, etapa 3). El servidor no confía en lo que dice
// el navegador: vuelve a leer la firma del contenido, el peso y, en los SVG, que no traigan código ni
// recursos externos. Puro (sin disco ni base).
import { createHash } from 'node:crypto'
import { KIND_OF, MEDIA_LIMITS, MEDIA_MIME, sniffVideo } from '../../src/features/archivos/model'
import type { MediaFormat, MediaKind } from '../../src/features/archivos/types'
import { sniffRaster } from '../../src/lib/imageSafety'

export type UploadCheck = { ok: true; format: MediaFormat; kind: MediaKind; mime: string; bytes: number; sha256: string } | { ok: false; error: string }

/** Referencias permitidas dentro de un SVG (igual que el panel, lib/imageSafety). */
const SAFE_REF = /^(#[\w.-]*|data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+)$/i

/**
 * Revisión conservadora de un SVG sin DOM: ante la duda, se rechaza. El panel ya hace una revisión
 * completa al subir; además, la API sirve los archivos con `Content-Security-Policy: sandbox`.
 */
export function svgProblem(text: string): string | null {
  if (!text.trim()) return 'El archivo SVG está vacío.'
  if (!/<svg[\s>]/i.test(text)) return 'El archivo no es un SVG válido.'
  if (/<!(ENTITY|DOCTYPE)/i.test(text)) return 'El SVG declara entidades o un DOCTYPE, que no se admiten.'
  if (/<\s*(?:[\w-]+:)?(script|foreignObject|iframe|embed|object|audio|video|animate\w*|set|discard|handler|listener)\b/i.test(text)) return 'El SVG contiene un elemento no permitido.'
  if (/\son[a-z]+\s*=/i.test(text)) return 'El SVG contiene un atributo de evento, que podría ejecutar código.'
  if (/(javascript|vbscript)\s*:|data\s*:\s*text|data\s*:\s*image\/svg/i.test(text)) return 'El SVG contiene un valor con un esquema no permitido.'
  // Enlaces y estilos: solo referencias internas (#id) e imágenes raster incrustadas, como en el panel.
  for (const m of text.matchAll(/(?:xlink:)?href\s*=\s*["']([^"']*)["']/gi)) if (!SAFE_REF.test(m[1].trim())) return 'El SVG enlaza o carga recursos externos, que no se admiten.'
  for (const m of text.matchAll(/url\(\s*["']?([^"')]*)/gi)) if (!SAFE_REF.test(m[1].trim())) return 'El SVG tiene estilos que cargan recursos externos.'
  if (/@import/i.test(text)) return 'El SVG tiene estilos que cargan recursos externos.'
  return null
}

export function inspectUpload(buf: Buffer): UploadCheck {
  if (buf.length === 0) return { ok: false, error: 'El archivo está vacío.' }
  const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
  const raster = sniffRaster(bytes)
  const video = raster ? null : sniffVideo(bytes)
  let format: MediaFormat | null = raster ?? video
  if (!format) {
    const text = buf.toString('utf8')
    if (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(text)) {
      const problem = svgProblem(text)
      if (problem) return { ok: false, error: problem }
      format = 'svg'
    }
  }
  if (!format) return { ok: false, error: 'Tipo no admitido: imágenes JPG, PNG, WebP, GIF, SVG o ICO, o videos MP4 o WebM.' }
  const kind = KIND_OF[format]
  const max = kind === 'video' ? MEDIA_LIMITS.videoBytes : MEDIA_LIMITS.imageBytes
  if (buf.length > max) return { ok: false, error: 'El archivo supera el peso máximo.' }
  return { ok: true, format, kind, mime: MEDIA_MIME[format], bytes: buf.length, sha256: createHash('sha256').update(buf).digest('hex') }
}
