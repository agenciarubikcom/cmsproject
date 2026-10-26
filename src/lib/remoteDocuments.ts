// Arranque de los documentos de la etapa 4 (ADR 0023): con la API local, Portada, plantillas, módulos,
// menús, banners y General se leen de la base antes de dibujar el panel y se guardan en ella
// (lib/localStore los atiende como cualquier otra clave). Sin sesión, quedan vacíos y no se escribe nada:
// al iniciar sesión la página se recarga.
// Plantillas, módulos, menús y banners (ADR 0028): los stores siguen guardando el documento entero, pero
// acá se compara con lo último confirmado y se manda solo lo que cambió, ítem por ítem y con la versión
// de cada uno (como las notas, lib/sync). Lo que no es un ítem va solo si cambió, con su versión.
import { api, apiSaveError } from './api'
import { enableRemoteDocuments, type StoredEnvelope } from './localStore'
import { STORAGE_KEYS, type StorageModule } from './storageKeys'
import { applyResult, diffCollection, isEmptyChange, stableJson, syncedState, type SyncChanges, type SyncedState } from './sync'
import { currentTenant } from './tenant'

/** Módulos que viven como documento en la base (los mismos que la API, server/documents/rules.ts). */
export const DOCUMENT_MODULES: StorageModule[] = ['portada', 'noteTemplates', 'modulos', 'menus', 'banners', 'general']

/** Listas que la base guarda ítem por ítem (las mismas que server/documents/collections.ts). */
export const COLLECTION_FIELDS: Partial<Record<StorageModule, string[]>> = {
  portada: ['templates', 'objects', 'pages'],
  noteTemplates: ['templates'],
  modulos: ['modules', 'placements'],
  menus: ['menus'],
  banners: ['positions'],
}

/**
 * Campos que en el documento son un mapa por id (los bloques de Portada). Su orden no significa nada
 * (y la base lo cambia): van con posición 0 y no cuentan como movidos.
 */
export const RECORD_FIELDS = new Set(['objects'])

const moduleOfKey = new Map<string, StorageModule>(DOCUMENT_MODULES.map((m) => [STORAGE_KEYS[m], m]))

interface RemoteDocs {
  docs: Partial<Record<StorageModule, { data: unknown; savedAt: string | null; version: number; items?: Record<string, Record<string, number>> }>>
}

type Item = { id: string } & Record<string, unknown>
/** Cada ítem con su lugar en la lista: mover un ítem también es un cambio. */
type Placed = { id: string; position: number; item: Item }

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
function placed(field: string, value: unknown): Placed[] {
  if (RECORD_FIELDS.has(field)) return Object.values(obj(value) as Record<string, Item>).map((item) => ({ id: item?.id, position: 0, item }))
  return (Array.isArray(value) ? (value as Item[]) : []).map((item, position) => ({ id: item?.id, position, item }))
}

function split(fields: string[], data: unknown) {
  const meta = { ...obj(data) }
  const lists: Record<string, Placed[]> = {}
  for (const f of fields) {
    lists[f] = placed(f, meta[f])
    delete meta[f]
  }
  return { meta, lists }
}

/** Lo último que confirmó la API de un documento de colecciones. */
interface CollectionState {
  meta: string | null
  fields: Record<string, SyncedState>
}

function collectionState(fields: string[], data: unknown, versions: Record<string, Record<string, number>> | undefined): CollectionState {
  const { meta, lists } = split(fields, data)
  return { meta: data ? stableJson(meta) : null, fields: Object.fromEntries(fields.map((f) => [f, syncedState(lists[f], versions?.[f] ?? {})])) }
}

const emptyState = (fields: string[]): CollectionState => collectionState(fields, null, undefined)

/** Cambios de un documento de colecciones respecto de lo confirmado. Pura (la usan las pruebas). */
export function collectionChanges(fields: string[], state: CollectionState, data: unknown, baseVersion: number) {
  const { meta, lists } = split(fields, data)
  const metaJson = stableJson(meta)
  // Si todavía no hay nada guardado (versión 0), lo que no es un ítem va siempre: crea el documento.
  const sendMeta = baseVersion === 0 || metaJson !== state.meta
  const diffs = fields.map((field) => ({ field, changes: diffCollection(state.fields[field], lists[field]) })).filter((d) => !isEmptyChange(d.changes))
  return { sendMeta, meta, metaJson, diffs }
}

const toWire = (field: string, c: SyncChanges<Placed>) => ({
  field,
  upserts: c.upserts.map((u) => ({ item: u.item.item, position: u.item.position, baseVersion: u.baseVersion })),
  deletes: c.deletes,
})

export async function startRemoteDocuments(): Promise<void> {
  const r = await api<RemoteDocs>('GET', '/api/documents')
  if (!r.ok && r.status !== 401) throw new Error(r.error)
  const docs = r.ok ? r.data.docs : {}
  const tenantId = currentTenant().id
  const states = new Map<StorageModule, CollectionState>()
  for (const m of DOCUMENT_MODULES) {
    const fields = COLLECTION_FIELDS[m]
    if (fields) states.set(m, collectionState(fields, docs[m]?.data ?? null, docs[m]?.items))
  }
  const initial = new Map(
    DOCUMENT_MODULES.map((m) => {
      const d = docs[m]
      const envelope: StoredEnvelope | null = d ? { tenantId, savedAt: d.savedAt, data: d.data } : null
      return [STORAGE_KEYS[m], { raw: envelope ? JSON.stringify(envelope) : null, version: d?.version ?? 0 }]
    }),
  )
  enableRemoteDocuments(initial, {
    writable: r.ok,
    async put(key, envelope, baseVersion) {
      const module = moduleOfKey.get(key)!
      const fields = COLLECTION_FIELDS[module]
      if (!fields) {
        const res = await api<{ version: number }>('PUT', `/api/documents/${module}`, { data: envelope.data, savedAt: envelope.savedAt, baseVersion })
        if (!res.ok) throw apiSaveError(res)
        return res.data.version
      }
      const state = states.get(module)!
      const { sendMeta, meta, metaJson, diffs } = collectionChanges(fields, state, envelope.data, baseVersion)
      if (!sendMeta && diffs.length === 0) return baseVersion
      const res = await api<{ version: number | null; items: Record<string, Record<string, number>> }>('PATCH', `/api/documents/${module}`, {
        baseVersion,
        savedAt: envelope.savedAt,
        ...(sendMeta ? { meta } : {}),
        changes: diffs.map((d) => toWire(d.field, d.changes)),
      })
      if (!res.ok) throw apiSaveError(res)
      const fieldsState = { ...state.fields }
      for (const d of diffs) fieldsState[d.field] = applyResult(state.fields[d.field], d.changes, { versions: res.data.items[d.field] ?? {} })
      states.set(module, { meta: sendMeta ? metaJson : state.meta, fields: fieldsState })
      // Si no se mandó lo que no es un ítem, su versión no cambió (y no se adopta una ajena).
      return sendMeta && res.data.version !== null ? res.data.version : baseVersion
    },
    async reset(key, baseVersion) {
      const module = moduleOfKey.get(key)!
      const res = await api('DELETE', `/api/documents/${module}?baseVersion=${baseVersion}`)
      if (!res.ok) throw apiSaveError(res)
      const fields = COLLECTION_FIELDS[module]
      if (fields) states.set(module, emptyState(fields))
    },
  })
}
