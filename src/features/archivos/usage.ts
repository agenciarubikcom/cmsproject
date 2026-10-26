// Dónde se usa cada archivo de la biblioteca (ADR 0016). Se recorren los datos de cada módulo y se
// juntan las referencias `media:<id>` que aparecen, en cualquier campo. Así un campo nuevo que guarde
// una imagen queda cubierto sin tocar este archivo. Función pura: la usa la pantalla Archivos para
// mostrar los usos y para no eliminar un archivo en uso.
import { mediaIdOf } from '../../lib/mediaRef'

export interface MediaUse {
  /** Módulo (“Contenidos”, “Banners”…). */
  module: string
  /** Qué lo usa (título de la nota, nombre de la posición…). */
  label: string
  /** Dónde editarlo. */
  to: string
}

export interface UsageSource {
  module: string
  label: string
  to: string
  data: unknown
}

/** Ids de archivos referenciados en un valor cualquiera (recorre objetos y listas). */
export function mediaIdsIn(value: unknown, out = new Set<string>(), depth = 0): Set<string> {
  if (depth > 40 || value == null) return out
  if (typeof value === 'string') {
    const id = mediaIdOf(value)
    if (id) out.add(id)
  } else if (Array.isArray(value)) {
    for (const v of value) mediaIdsIn(v, out, depth + 1)
  } else if (typeof value === 'object') {
    for (const v of Object.values(value as Record<string, unknown>)) mediaIdsIn(v, out, depth + 1)
  }
  return out
}

export function collectMediaUsage(sources: UsageSource[]): Map<string, MediaUse[]> {
  const uses = new Map<string, MediaUse[]>()
  for (const s of sources) {
    for (const id of mediaIdsIn(s.data)) {
      const list = uses.get(id) ?? []
      list.push({ module: s.module, label: s.label, to: s.to })
      uses.set(id, list)
    }
  }
  return uses
}
