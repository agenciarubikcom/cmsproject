// Inspección de un archivo antes de guardarlo en la biblioteca (ADR 0016). Corre en el navegador:
// - el tipo se decide por la firma del archivo, no por la extensión ni por lo que declara el navegador;
// - los SVG se analizan y se rechazan si tienen contenido activo o referencias externas (imageSafety);
// - los videos tienen que poder leerse (duración y tamaño) y durar hasta el máximo permitido;
// - se calcula la huella SHA-256 para no guardar dos veces el mismo archivo.
import { inspectSvg, sniffRaster } from '../../lib/imageSafety'
import { FORMAT_LABEL, MEDIA_LIMITS, MEDIA_MIME, formatBytes, sniffVideo } from './model'
import type { MediaFormat, MediaKind } from './types'

export type InspectedFile =
  | { ok: true; kind: MediaKind; format: MediaFormat; mime: string; blob: Blob; bytes: number; width: number; height: number; duration?: number; sha256: string }
  | { ok: false; error: string }

async function sha256(buffer: ArrayBuffer): Promise<string> {
  if (globalThis.crypto?.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', buffer)
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }
  // Sin crypto.subtle (contexto no seguro): huella simple, suficiente para detectar duplicados.
  const bytes = new Uint8Array(buffer)
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (const b of bytes) {
    h1 = Math.imul(h1 ^ b, 16777619) >>> 0
    h2 = Math.imul(h2 + b, 2654435761) >>> 0
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0') + bytes.length.toString(16).padStart(8, '0')
}

function imageSize(blob: Blob): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    const done = (v: { width: number; height: number } | null) => {
      URL.revokeObjectURL(url)
      resolve(v)
    }
    img.onload = () => done({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => done(null)
    img.src = url
  })
}

function videoInfo(blob: Blob): Promise<{ width: number; height: number; duration: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob)
    const v = document.createElement('video')
    let settled = false
    const done = (r: { width: number; height: number; duration: number } | null) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      v.removeAttribute('src')
      v.load()
      URL.revokeObjectURL(url)
      resolve(r)
    }
    const timer = window.setTimeout(() => done(null), 10_000)
    v.preload = 'metadata'
    v.muted = true
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? { width: v.videoWidth, height: v.videoHeight, duration: v.duration } : null)
    v.onerror = () => done(null)
    v.src = url
  })
}

export async function inspectMediaFile(file: File): Promise<InspectedFile> {
  if (file.size === 0) return { ok: false, error: 'El archivo está vacío.' }
  let buffer: ArrayBuffer
  try {
    buffer = await file.arrayBuffer()
  } catch {
    return { ok: false, error: 'No se pudo leer el archivo.' }
  }
  const bytes = new Uint8Array(buffer)
  const raster = sniffRaster(bytes)
  const video = raster ? null : sniffVideo(bytes)
  const looksSvg = !raster && !video && (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name))
  const format: MediaFormat | null = raster ?? video ?? (looksSvg ? 'svg' : null)
  if (!format) return { ok: false, error: 'Tipo no admitido: subí una imagen (JPG, PNG, WebP, GIF, SVG o ICO) o un video MP4 o WebM.' }
  const kind: MediaKind = video ? 'video' : 'image'
  const max = kind === 'video' ? MEDIA_LIMITS.videoBytes : MEDIA_LIMITS.imageBytes
  if (file.size > max) return { ok: false, error: `El ${kind === 'video' ? 'video' : 'archivo'} pesa ${formatBytes(file.size)}; el máximo es ${formatBytes(max)}.` }
  if (format === 'svg') {
    const problem = inspectSvg(new TextDecoder('utf-8', { fatal: false }).decode(bytes))
    if (problem) return { ok: false, error: problem }
  }
  const blob = new Blob([buffer], { type: MEDIA_MIME[format] })
  let width = 0
  let height = 0
  let duration: number | undefined
  if (kind === 'video') {
    const info = await videoInfo(blob)
    if (!info) return { ok: false, error: `No se pudo leer el video ${FORMAT_LABEL[format]}: puede estar dañado o usar un formato que el navegador no reproduce.` }
    if (info.duration > MEDIA_LIMITS.videoSeconds) return { ok: false, error: `El video dura ${Math.round(info.duration)} s; el máximo es ${MEDIA_LIMITS.videoSeconds} s (son clips cortos para usar de fondo).` }
    ;({ width, height, duration } = info)
  } else {
    const size = await imageSize(blob)
    // Un ICO o un SVG sin tamaño pueden no informar dimensiones: se aceptan igual.
    if (!size && format !== 'ico' && format !== 'svg') return { ok: false, error: 'No se pudo leer la imagen: puede estar dañada.' }
    width = size?.width ?? 0
    height = size?.height ?? 0
  }
  return { ok: true, kind, format, mime: MEDIA_MIME[format], blob, bytes: file.size, width, height, duration, sha256: await sha256(buffer) }
}
