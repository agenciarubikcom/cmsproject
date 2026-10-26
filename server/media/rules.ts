// Reglas de la API para los datos de la biblioteca (ADR 0023, etapa 3). Puras.
import { normalizeAsset, validateAssetMeta } from '../../src/features/archivos/model'
import type { MediaAsset } from '../../src/features/archivos/types'

/** Lo que describe el archivo en sí: no se cambia después de subirlo. */
const FIXED = ['id', 'kind', 'format', 'mime', 'bytes', 'sha256', 'width', 'height', 'duration', 'origin', 'createdAt'] as const

/**
 * Datos de un archivo nuevo, con lo verificado por el servidor (formato, peso, huella) en lugar de lo
 * que mandó el navegador. null si no corresponde al archivo recibido.
 */
export function newAsset(raw: unknown, file: { format: string; mime: string; bytes: number; sha256: string }, now: string): { asset: MediaAsset } | { error: string } {
  const a = normalizeAsset(raw, now)
  if (!a) return { error: 'Los datos del archivo no tienen un formato válido.' }
  if (a.format !== file.format) return { error: `“${a.name}”: el formato no coincide con el archivo recibido.` }
  const meta = Object.values(validateAssetMeta(a)).find(Boolean)
  if (meta) return { error: `“${a.name}”: ${meta}` }
  return { asset: { ...a, mime: file.mime, bytes: file.bytes, sha256: file.sha256 || a.sha256, origin: 'subida' } }
}

/** Cambio de datos de un archivo existente: solo nombre, texto alternativo, crédito y etiquetas. */
export function assetEditProblem(prev: MediaAsset, raw: unknown, now: string): { asset: MediaAsset } | { error: string } {
  const next = normalizeAsset(raw, now)
  if (!next) return { error: 'Los datos del archivo no tienen un formato válido.' }
  for (const k of FIXED) if (JSON.stringify(prev[k]) !== JSON.stringify(next[k])) return { error: `“${prev.name}”: lo que describe al archivo no se puede cambiar.` }
  const meta = Object.values(validateAssetMeta(next)).find(Boolean)
  if (meta) return { error: `“${prev.name}”: ${meta}` }
  return { asset: next }
}
