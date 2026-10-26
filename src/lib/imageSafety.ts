// Validación de imágenes subidas (logotipos, favicons, sponsors).
// - Se comprueba la firma real del archivo, no solo el tipo que declara el navegador.
// - Los SVG se analizan y se rechazan si tienen contenido activo o referencias externas.
// - Además, las imágenes se muestran siempre con <img>: en ese contexto el navegador no ejecuta
//   scripts ni carga recursos externos de un SVG (defensa en profundidad). Nunca se insertan en línea.
import { isMediaRef } from './mediaRef'

export type ImageFormat = 'png' | 'jpeg' | 'webp' | 'gif' | 'ico' | 'svg'

export const IMAGE_MIME: Record<ImageFormat, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  ico: 'image/x-icon',
  svg: 'image/svg+xml',
}

/** Formato según los primeros bytes del archivo (null si no es una imagen raster conocida). */
export function sniffRaster(bytes: Uint8Array): Exclude<ImageFormat, 'svg'> | null {
  const at = (i: number, ...v: number[]) => v.every((b, k) => bytes[i + k] === b)
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'png'
  if (at(0, 0xff, 0xd8, 0xff)) return 'jpeg'
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'webp'
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return 'gif'
  if (at(0, 0x00, 0x00, 0x01, 0x00)) return 'ico'
  return null
}

/** Elementos que pueden ejecutar código, incrustar documentos o cambiar enlaces dinámicamente. */
const FORBIDDEN_ELEMENTS = new Set(['script', 'foreignobject', 'iframe', 'embed', 'object', 'audio', 'video', 'handler', 'listener', 'set', 'animate', 'animatemotion', 'animatetransform', 'discard'])
/** Referencias permitidas dentro de un SVG: anclas internas (#id) e imágenes raster embebidas. */
const SAFE_REF = /^(#[\w.-]*|data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+)$/i
const DANGEROUS_CSS = /@import|url\(\s*['"]?\s*(?!#|data:image\/(png|jpeg|gif|webp))|expression\(|javascript:/i

/**
 * Analiza un SVG y devuelve el motivo del rechazo, o null si es seguro mostrarlo.
 * No se “limpia”: un logo con contenido activo se rechaza con un mensaje claro.
 */
export function inspectSvg(text: string): string | null {
  if (text.length === 0) return 'El archivo SVG está vacío.'
  if (/<!ENTITY/i.test(text)) return 'El SVG declara entidades XML, que no se admiten.'
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
  if (doc.getElementsByTagName('parsererror').length > 0) return 'El archivo no es un SVG válido.'
  const root = doc.documentElement
  if (root.localName.toLowerCase() !== 'svg') return 'El archivo no es un SVG válido.'
  for (const el of [root, ...Array.from(root.getElementsByTagName('*'))]) {
    const name = el.localName.toLowerCase()
    if (FORBIDDEN_ELEMENTS.has(name)) return `El SVG contiene un elemento no permitido (<${el.localName}>).`
    if (name === 'style' && DANGEROUS_CSS.test(el.textContent ?? '')) return 'El SVG tiene estilos que cargan recursos externos o ejecutan código.'
    for (const attr of Array.from(el.attributes)) {
      const attrName = attr.name.toLowerCase()
      const value = attr.value.trim()
      if (attrName.startsWith('on')) return `El SVG contiene un atributo de evento (${attr.name}), que podría ejecutar código.`
      if ((attrName === 'href' || attrName.endsWith(':href')) && !SAFE_REF.test(value)) return 'El SVG enlaza o carga recursos externos, que no se admiten.'
      if (attrName === 'style' && DANGEROUS_CSS.test(value)) return 'El SVG tiene estilos que cargan recursos externos o ejecutan código.'
      if (/^\s*(javascript|vbscript|data:text)/i.test(value)) return 'El SVG contiene un valor con un esquema no permitido.'
    }
  }
  return null
}

export interface ImageRules {
  formats: ImageFormat[]
  maxBytes: number
}

const LABEL: Record<ImageFormat, string> = { png: 'PNG', jpeg: 'JPG', webp: 'WebP', gif: 'GIF', ico: 'ICO', svg: 'SVG' }

export function formatsLabel(formats: ImageFormat[]): string {
  const names = formats.map((f) => LABEL[f])
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} o ${names[names.length - 1]}` : names[0]
}

export function acceptAttr(formats: ImageFormat[]): string {
  return [...new Set(formats.flatMap((f) => (f === 'ico' ? [IMAGE_MIME.ico, 'image/vnd.microsoft.icon'] : [IMAGE_MIME[f]])))].join(',')
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

/**
 * Lee un archivo de imagen y lo convierte en data URI si cumple las reglas: tamaño, tipo real
 * (firma del archivo) y, para SVG, ausencia de contenido activo.
 */
export async function readImageFile(file: File, rules: ImageRules): Promise<{ ok: true; dataUri: string; format: ImageFormat } | { ok: false; error: string }> {
  if (file.size > rules.maxBytes) return { ok: false, error: `El archivo pesa ${Math.round(file.size / 1000)} KB; el máximo es ${Math.round(rules.maxBytes / 1000)} KB.` }
  if (file.size === 0) return { ok: false, error: 'El archivo está vacío.' }
  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(await file.arrayBuffer())
  } catch {
    return { ok: false, error: 'No se pudo leer el archivo.' }
  }
  const raster = sniffRaster(bytes)
  if (raster) {
    if (!rules.formats.includes(raster)) return { ok: false, error: `Tipo no admitido (${LABEL[raster]}). Usá ${formatsLabel(rules.formats)}.` }
    return { ok: true, format: raster, dataUri: `data:${IMAGE_MIME[raster]};base64,${toBase64(bytes)}` }
  }
  const looksSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)
  if (!looksSvg) return { ok: false, error: `Tipo no admitido: el archivo no es una imagen reconocible. Usá ${formatsLabel(rules.formats)}.` }
  if (!rules.formats.includes('svg')) return { ok: false, error: `Tipo no admitido (SVG). Usá ${formatsLabel(rules.formats)}.` }
  const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  const problem = inspectSvg(text)
  if (problem) return { ok: false, error: problem }
  return { ok: true, format: 'svg', dataUri: `data:image/svg+xml;base64,${toBase64(bytes)}` }
}

const DATA_IMAGE = /^data:image\/(png|jpeg|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[a-z0-9+/=]+$/i

/** URL https con dominio (las imágenes por URL no admiten http ni otros esquemas). */
export function isHttpsImageUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname.includes('.')
  } catch {
    return false
  }
}

/** Imagen guardada válida: vacía, URL https, data URI de un tipo admitido o archivo de la biblioteca (`media:<id>`). */
export function isSafeImageSource(value: unknown): value is string {
  return typeof value === 'string' && (value === '' || DATA_IMAGE.test(value) || isHttpsImageUrl(value) || isMediaRef(value))
}

/**
 * Revalida una imagen leída del almacenamiento (podría haberse alterado a mano): devuelve la misma
 * imagen si es segura o '' si no lo es. Los SVG embebidos se vuelven a inspeccionar.
 */
export function sanitizeStoredImage(value: unknown): string {
  if (!isSafeImageSource(value)) return ''
  // Los archivos de la biblioteca se inspeccionaron al subirlos (y se muestran solo con <img>).
  if (!value.startsWith('data:image/svg+xml')) return value
  try {
    const text = new TextDecoder().decode(Uint8Array.from(atob(value.slice(value.indexOf(',') + 1)), (c) => c.charCodeAt(0)))
    return inspectSvg(text) ? '' : value
  } catch {
    return ''
  }
}
