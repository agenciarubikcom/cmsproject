// URLs para mostrar archivos de la biblioteca (ADR 0016). Una referencia `media:<id>` se convierte en
// una URL de objeto (blob:) del archivo guardado en IndexedDB; se crea una sola vez por archivo y por
// sesión. Lo que no es una referencia (URL https, data URI) se devuelve tal cual.
import { useEffect, useState } from 'react'
import { apiUrl, STORAGE_MODE } from './api'
import { getMediaBlob } from './mediaDb'
import { publicMediaUrl } from './publicSite'
import { mediaIdOf } from './mediaRef'

const resolved = new Map<string, string | null>()
const apiFileUrl = (id: string) => apiUrl(`/api/media/${encodeURIComponent(id)}/file`)
const pending = new Map<string, Promise<string | null>>()

export function loadMediaUrl(id: string): Promise<string | null> {
  if (resolved.has(id)) return Promise.resolve(resolved.get(id) ?? null)
  let p = pending.get(id)
  if (!p) {
    // Con la API local (ADR 0023), la URL del archivo en la API (la sirve con sesión y caché larga);
    // si no está, se marca como faltante. Sin la API, una URL de objeto del archivo en IndexedDB.
    // En el sitio público (ADR 0025), la dirección pública del archivo, sin consultas previas.
    p = (STORAGE_MODE === 'public'
      ? Promise.resolve(publicMediaUrl(id))
      : STORAGE_MODE === 'api' ? fetch(apiFileUrl(id), { method: 'HEAD', credentials: 'same-origin' }).then((r) => (r.ok ? apiFileUrl(id) : null)) : getMediaBlob(id).then((blob) => (blob ? URL.createObjectURL(blob) : null)))
      .catch(() => null)
      .then((url) => {
        resolved.set(id, url)
        pending.delete(id)
        return url
      })
    pending.set(id, p)
  }
  return p
}

/** Para el archivo recién subido: su URL queda lista sin volver a leer IndexedDB. */
export function primeMediaUrl(id: string, blob: Blob): void {
  if (!resolved.get(id)) resolved.set(id, URL.createObjectURL(blob))
}

/** Al eliminar un archivo: libera su URL. */
export function forgetMediaUrl(id: string): void {
  const url = resolved.get(id)
  if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
  resolved.delete(id)
}

export interface MediaUrlState {
  /** Lo que va en `src` (undefined mientras se lee el archivo). */
  src: string | undefined
  /** La referencia apunta a un archivo que ya no está en la biblioteca. */
  missing: boolean
}

export function useMediaUrl(value: string | undefined): MediaUrlState {
  const id = mediaIdOf(value)
  const [, setTick] = useState(0)
  useEffect(() => {
    if (!id || resolved.has(id)) return
    let alive = true
    void loadMediaUrl(id).then(() => alive && setTick((t) => t + 1))
    return () => {
      alive = false
    }
  }, [id])
  if (!id) return { src: value || undefined, missing: false }
  // Sitio público: dirección fija, sin esperar a un efecto (así sale en el HTML del servidor, ADR 0026).
  if (STORAGE_MODE === 'public') return { src: publicMediaUrl(id), missing: false }
  if (!resolved.has(id)) return { src: undefined, missing: false }
  const url = resolved.get(id) ?? null
  return { src: url ?? undefined, missing: url === null }
}
