// Sincronización de colecciones con la API local (ADR 0023, etapa 2). Los stores siguen guardando la
// lista completa; el repositorio de la API compara con lo último que confirmó el servidor y manda solo
// lo que cambió, con la versión de cada registro. Si otra persona lo cambió antes, el servidor lo
// rechaza (conflicto) en lugar de pisarlo. Funciones puras: las usan el panel y las pruebas.

export interface SyncUpsert<T> {
  item: T
  /** Versión que se editó; null = registro nuevo. */
  baseVersion: number | null
}

export interface SyncChanges<T> {
  upserts: SyncUpsert<T>[]
  deletes: { id: string; baseVersion: number }[]
}

/** Lo que el servidor confirmó: versión nueva de cada registro guardado. */
export interface SyncResult {
  versions: Record<string, number>
}

export interface SyncedState {
  /** JSON de cada registro tal como lo tiene el servidor, y su versión. */
  byId: Map<string, { json: string; version: number }>
}

/**
 * JSON con las claves ordenadas: para comparar sin depender del orden. PostgreSQL (`jsonb`) devuelve las
 * claves en otro orden que el panel, y al normalizar un dato el panel arma objetos nuevos: sin esto, un
 * ítem sin cambios parecería cambiado (y se mandaría, con riesgo de conflicto).
 */
export function stableJson(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))) : v,
  )
}

export function syncedState<T extends { id: string }>(items: T[], versions: Record<string, number>): SyncedState {
  return { byId: new Map(items.map((i) => [i.id, { json: stableJson(i), version: versions[i.id] ?? 1 }])) }
}

export function diffCollection<T extends { id: string }>(state: SyncedState, next: T[]): SyncChanges<T> {
  const seen = new Set<string>()
  const upserts: SyncUpsert<T>[] = []
  for (const item of next) {
    seen.add(item.id)
    const prev = state.byId.get(item.id)
    if (!prev) upserts.push({ item, baseVersion: null })
    else if (prev.json !== stableJson(item)) upserts.push({ item, baseVersion: prev.version })
  }
  const deletes = [...state.byId].filter(([id]) => !seen.has(id)).map(([id, s]) => ({ id, baseVersion: s.version }))
  return { upserts, deletes }
}

export const isEmptyChange = (c: SyncChanges<unknown>) => c.upserts.length === 0 && c.deletes.length === 0

/** Estado después de que el servidor confirmó los cambios. */
export function applyResult<T extends { id: string }>(state: SyncedState, changes: SyncChanges<T>, result: SyncResult): SyncedState {
  const byId = new Map(state.byId)
  for (const d of changes.deletes) byId.delete(d.id)
  for (const u of changes.upserts) byId.set(u.item.id, { json: stableJson(u.item), version: result.versions[u.item.id] ?? (u.baseVersion ?? 0) + 1 })
  return { byId }
}

/** Mensaje para un conflicto o un rechazo de la API al guardar. */
export class SaveRejectedError extends Error {}
