// Referencia a un archivo de la biblioteca (ADR 0016). Donde antes se guardaba una imagen (URL https
// o data URI), ahora también puede ir `media:<id>`: el archivo vive una sola vez en la biblioteca y
// cada uso guarda solo su id. Al mostrarlo se resuelve con `useMediaUrl` / `MediaImg`.
// Con un backend, la referencia se resolverá a la URL pública del archivo sin cambiar los datos.

const ID = /^[A-Za-z0-9_-]{1,64}$/
const REF = /^media:([A-Za-z0-9_-]{1,64})$/

export function isMediaRef(value: unknown): value is string {
  return typeof value === 'string' && REF.test(value)
}

export function mediaRef(id: string): string {
  if (!ID.test(id)) throw new Error(`Id de archivo inválido: ${id}`)
  return `media:${id}`
}

/** Id del archivo si el valor es una referencia `media:`; null si no lo es. */
export function mediaIdOf(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const m = REF.exec(value)
  return m ? m[1] : null
}
