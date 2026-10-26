// Única puerta a localStorage para los repositorios (ADR 0011). Cada módulo guarda un sobre:
//   { tenantId, savedAt, data }
// donde `data` lleva su propia versión de esquema. Mañana este archivo se reemplaza por un cliente
// de la API sin tocar los componentes (que solo hablan con los repositorios).
//
// Regla: lo que no se puede leer NO se pierde en silencio. Antes de que el repositorio use los datos
// de ejemplo, el texto original se copia a `<clave>.respaldo` y se puede descargar desde
// “Respaldo de datos”.
import { STORAGE_KEYS, STORAGE_MODULE_LABELS, recoveryKey, type StorageModule } from './storageKeys'
import { currentTenant } from './tenant'

export interface StoredEnvelope {
  tenantId: string
  savedAt: string | null
  data: unknown
}

export type StoredRead =
  | { kind: 'empty' }
  /** `adopted`: el sobre no decía de qué medio era (dato anterior a ADR 0011): se asigna al actual. */
  | { kind: 'ok'; envelope: StoredEnvelope; raw: string; adopted: boolean }
  /** No se pudo usar. Si había algo guardado, ya se copió a su respaldo. */
  | { kind: 'error'; reason: string }

export const RECOVERY_HINT = 'Se guardó una copia en Administración › Respaldo de datos.'

function storage(): Storage {
  return window.localStorage
}

// ---------------------------------------------------------------------------
// Documentos en la API local (ADR 0023, etapa 4)
// ---------------------------------------------------------------------------
// Con la API, algunas claves (Portada, plantillas, módulos, menús, banners, General) no van a
// localStorage: se leen de lo que trajo la API al iniciar y cada escritura se manda a la API, en orden y
// con la versión confirmada. Los repositorios esperan el resultado con `remoteSaved(clave)`; si falla,
// la clave vuelve a lo último confirmado. Las copias de respaldo y las preferencias siguen en el navegador.

export interface RemoteBackend {
  /** false sin sesión: lo escrito queda solo en memoria (al entrar, la página se recarga). */
  writable: boolean
  put(key: string, envelope: StoredEnvelope, baseVersion: number): Promise<number>
  reset(key: string, baseVersion: number): Promise<void>
}

interface RemoteDoc {
  raw: string | null
  confirmedRaw: string | null
  version: number
  /** Último guardado pendiente: resuelve con el error (o null), nunca rechaza. */
  last: Promise<Error | null>
}

let remote: { docs: Map<string, RemoteDoc>; backend: RemoteBackend } | null = null

/** Activa los documentos de la API para estas claves (lo llama el arranque en modo API). */
export function enableRemoteDocuments(initial: Map<string, { raw: string | null; version: number }>, backend: RemoteBackend): void {
  const docs = new Map<string, RemoteDoc>()
  for (const [key, d] of initial) docs.set(key, { raw: d.raw, confirmedRaw: d.raw, version: d.version, last: Promise.resolve(null) })
  remote = { docs, backend }
}

export const isRemoteKey = (key: string) => Boolean(remote?.docs.has(key))

/** Espera el guardado en la API de una clave (sin API, no hace nada). Lanza si la API lo rechazó. */
export async function remoteSaved(key: string): Promise<void> {
  const err = await remote?.docs.get(key)?.last
  if (err) throw err
}

function enqueue(doc: RemoteDoc, raw: string | null, task: () => Promise<number>) {
  doc.raw = raw
  if (!remote?.backend.writable) {
    doc.last = Promise.resolve(null)
    return
  }
  doc.last = doc.last.then(() =>
    task().then(
      (version) => {
        doc.version = version
        doc.confirmedRaw = raw
        return null
      },
      (err: unknown) => {
        // Lo que no se guardó no queda como si estuviera guardado.
        if (doc.raw === raw) doc.raw = doc.confirmedRaw
        return err instanceof Error ? err : new Error(String(err))
      },
    ),
  )
}

function getItem(key: string): string | null {
  const doc = remote?.docs.get(key)
  return doc ? doc.raw : storage().getItem(key)
}

/** Copia el texto guardado a `<clave>.respaldo` (sin pisar una copia idéntica). Nunca lanza. */
export function quarantine(key: string, raw: string, reason: string): void {
  quarantineCopy(key, raw, reason)
}

function quarantineCopy(key: string, raw: string, reason: string): void {
  try {
    const existing = storage().getItem(recoveryKey(key))
    if (existing) {
      const prev = JSON.parse(existing) as { raw?: string }
      if (prev.raw === raw) return
    }
    storage().setItem(recoveryKey(key), JSON.stringify({ key, reason, savedAt: new Date().toISOString(), raw }))
  } catch {
    /* sin espacio o sin permiso: no hay dónde copiarlo */
  }
}

/** Lee el sobre de un módulo. Si no se puede usar, copia el texto a su respaldo (ver arriba). */
export function readStored(key: string): StoredRead {
  return read(key, true)
}

/** Igual que readStored pero sin efectos (no copia a respaldo): para mostrar estados y exportar. */
export function peekStored(key: string): StoredRead {
  return read(key, false)
}

/**
 * Lo que quedó en este navegador, aunque la clave viva en la API (ADR 0023): para exportar la copia
 * de antes y pasarla a la base con `db:import`. Sin efectos.
 */
export function peekBrowserStored(key: string): StoredRead {
  return read(key, false, true)
}

function read(key: string, keepCopy: boolean, browserOnly = false): StoredRead {
  const quarantine = keepCopy ? quarantineCopy : () => undefined
  let raw: string | null
  try {
    raw = browserOnly ? storage().getItem(key) : getItem(key)
  } catch {
    return { kind: 'error', reason: 'El navegador no permite leer el almacenamiento local.' }
  }
  if (raw === null) return { kind: 'empty' }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    quarantine(key, raw, 'Los datos guardados están dañados (no son JSON válido).')
    return { kind: 'error', reason: `Los datos guardados están dañados. ${RECOVERY_HINT}` }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !('data' in parsed)) {
    quarantine(key, raw, 'Los datos guardados no tienen el formato esperado.')
    return { kind: 'error', reason: `Los datos guardados no tienen el formato esperado. ${RECOVERY_HINT}` }
  }
  const p = parsed as Partial<StoredEnvelope>
  const tenant = currentTenant()
  if (typeof p.tenantId === 'string' && p.tenantId !== tenant.id) {
    quarantine(key, raw, `Los datos son de otro medio (${p.tenantId}).`)
    return { kind: 'error', reason: `Los datos guardados son de otro medio y no se usan. ${RECOVERY_HINT}` }
  }
  return {
    kind: 'ok',
    raw,
    adopted: typeof p.tenantId !== 'string',
    envelope: { tenantId: tenant.id, savedAt: typeof p.savedAt === 'string' ? p.savedAt : null, data: p.data },
  }
}

/** Guarda el sobre del medio actual. Puede lanzar (cuota excedida, modo privado): el llamador avisa. */
export function writeStored(key: string, data: unknown, savedAt = new Date().toISOString()): string {
  const envelope: StoredEnvelope = { tenantId: currentTenant().id, savedAt, data }
  const doc = remote?.docs.get(key)
  if (doc && remote) {
    const backend = remote.backend
    enqueue(doc, JSON.stringify(envelope), () => backend.put(key, envelope, doc.version))
    return savedAt
  }
  storage().setItem(key, JSON.stringify(envelope))
  return savedAt
}

export function removeStored(key: string): void {
  const doc = remote?.docs.get(key)
  if (doc && remote) {
    const backend = remote.backend
    enqueue(doc, null, () => backend.reset(key, doc.version).then(() => 0))
    return
  }
  try {
    storage().removeItem(key)
  } catch {
    /* sin acción */
  }
}

/** Texto guardado tal cual (para exportar). null si no hay o no se puede leer. */
export function readRawStored(key: string): string | null {
  try {
    return getItem(key)
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Copias de respaldo
// ---------------------------------------------------------------------------

export interface RecoveryCopy {
  module: StorageModule
  label: string
  key: string
  reason: string
  savedAt: string
  raw: string
}

export function listRecoveries(): RecoveryCopy[] {
  const out: RecoveryCopy[] = []
  for (const module of Object.keys(STORAGE_KEYS) as StorageModule[]) {
    const key = STORAGE_KEYS[module]
    const stored = readRawStored(recoveryKey(key))
    if (!stored) continue
    try {
      const r = JSON.parse(stored) as Partial<RecoveryCopy>
      if (typeof r.raw !== 'string') continue
      out.push({ module, label: STORAGE_MODULE_LABELS[module], key, reason: String(r.reason ?? ''), savedAt: String(r.savedAt ?? ''), raw: r.raw })
    } catch {
      /* copia ilegible: se ignora */
    }
  }
  return out
}

export function discardRecovery(key: string): void {
  removeStored(recoveryKey(key))
}

// ---------------------------------------------------------------------------
// Preferencias de la interfaz (anchos de paneles y similares)
// ---------------------------------------------------------------------------
// Son de quien usa este navegador, no del medio: no llevan sobre ni `tenantId`, no se exportan ni
// tienen respaldo. Si faltan o no se pueden leer, se usa el valor por defecto. Nunca lanzan.

const uiPrefKey = (name: string) => `redaccion-cms.ui.${name}`

export function readUiPref<T>(name: string, isValid: (v: unknown) => v is T): T | null {
  try {
    const raw = storage().getItem(uiPrefKey(name))
    if (raw === null) return null
    const value: unknown = JSON.parse(raw)
    return isValid(value) ? value : null
  } catch {
    return null
  }
}

export function writeUiPref(name: string, value: unknown): void {
  try {
    if (value === null || value === undefined) storage().removeItem(uiPrefKey(name))
    else storage().setItem(uiPrefKey(name), JSON.stringify(value))
  } catch {
    /* sin espacio o sin permiso: la preferencia dura hasta recargar */
  }
}
