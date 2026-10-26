// Archivos binarios de la biblioteca en IndexedDB (ADR 0016). localStorage solo admite ~5 MB para todo
// el CMS; IndexedDB admite cientos de MB y guarda Blobs sin pasarlos a texto. Los metadatos (nombre,
// texto alternativo, crédito…) siguen en localStorage a través de lib/localStore, como los demás
// módulos. Solo el repositorio de Archivos usa este archivo.
//
// Cada registro guarda el medio (tenant) al que pertenece: un archivo de otro medio no se entrega.
// ⚠️ Como el resto del prototipo, esto es almacenamiento del navegador, no aislamiento ni seguridad.
import { currentTenant } from './tenant'

const DB_NAME = 'redaccion-cms-archivos'
const DB_VERSION = 1
const STORE = 'blobs'

interface BlobRecord {
  id: string
  tenantId: string
  blob: Blob
}

let opening: Promise<IDBDatabase> | null = null

export function mediaDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined'
}

function open(): Promise<IDBDatabase> {
  if (!mediaDbAvailable()) return Promise.reject(new Error('Este navegador no permite guardar archivos (IndexedDB no disponible).'))
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => {
      opening = null
      reject(req.error ?? new Error('No se pudo abrir el almacenamiento de archivos.'))
    }
    req.onblocked = () => reject(new Error('El almacenamiento de archivos está bloqueado por otra pestaña.'))
  })
  return opening
}

function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode)
        const req = fn(tx.objectStore(STORE))
        let result: T
        req.onsuccess = () => (result = req.result)
        tx.oncomplete = () => resolve(result)
        tx.onerror = () => reject(tx.error ?? req.error ?? new Error('Error del almacenamiento de archivos.'))
        tx.onabort = () => reject(tx.error ?? new Error('Se canceló la operación (¿sin espacio?).'))
      }),
  )
}

export async function putMediaBlob(id: string, blob: Blob): Promise<void> {
  await run('readwrite', (s) => s.put({ id, tenantId: currentTenant().id, blob } satisfies BlobRecord))
}

/** El archivo, o null si no existe o es de otro medio. */
export async function getMediaBlob(id: string): Promise<Blob | null> {
  const rec = (await run('readonly', (s) => s.get(id) as IDBRequest<BlobRecord | undefined>)) ?? null
  if (!rec || rec.tenantId !== currentTenant().id || !(rec.blob instanceof Blob)) return null
  return rec.blob
}

export async function deleteMediaBlob(id: string): Promise<void> {
  await run('readwrite', (s) => s.delete(id))
}

/** Ids guardados del medio actual (para detectar archivos sin metadatos o metadatos sin archivo). */
export async function listMediaBlobIds(): Promise<string[]> {
  const all = (await run('readonly', (s) => s.getAll() as IDBRequest<BlobRecord[]>)) ?? []
  return all.filter((r) => r.tenantId === currentTenant().id).map((r) => r.id)
}

export async function clearMediaBlobs(): Promise<void> {
  const ids = await listMediaBlobIds()
  await Promise.all(ids.map(deleteMediaBlob))
}

/** Espacio usado y disponible del sitio (aproximado, lo informa el navegador). */
export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  try {
    const e = await navigator.storage?.estimate?.()
    return e && typeof e.usage === 'number' && typeof e.quota === 'number' ? { usage: e.usage, quota: e.quota } : null
  } catch {
    return null
  }
}
