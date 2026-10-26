// Documentos de la etapa 4 en la base (ADR 0023 y 0028). General va entero en `documents`;
// los de colecciones, repartidos: lo que no es un ítem en `documents` y cada ítem en su tabla. Hacia
// afuera (panel, sitio público) se entregan armados, como los usa el panel. Siempre por medio.
import { and, asc, eq, inArray } from 'drizzle-orm'
import type { Db } from '../db/client'
import { bannerPositions, documents, menus, modulePlacements, noteTemplates, portadaObjects, portadaPages, portadaTemplates, reusableModules } from '../db/schema'
import { assemble, collectionFields, COLLECTIONS, isCollectionModule, isRecordField, itemColumns, itemsOf, type CollectionModule, type CollectionTable, type Item } from './collections'
import { DOCUMENT_MODULES, type DocumentModule } from './rules'

export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

// Las tablas de ítems tienen las mismas columnas comunes (`itemColumns` del esquema); las de consulta
// (`page_type`, `module_id`…) se completan con `itemColumns` de collections.ts. Por eso se tratan con
// el tipo de la más simple.
type ItemTable = typeof menus
const TABLES: Record<CollectionTable, ItemTable> = {
  note_templates: noteTemplates as unknown as ItemTable,
  reusable_modules: reusableModules as unknown as ItemTable,
  module_placements: modulePlacements as unknown as ItemTable,
  menus,
  banner_positions: bannerPositions as unknown as ItemTable,
  portada_templates: portadaTemplates as unknown as ItemTable,
  portada_objects: portadaObjects as unknown as ItemTable,
  portada_pages: portadaPages as unknown as ItemTable,
}

const tableOf = (module: CollectionModule, field: string): ItemTable => TABLES[(COLLECTIONS[module] as Record<string, CollectionTable>)[field]]

export interface ModuleItems {
  items: Record<string, Item[]>
  /** Versión de cada ítem, por campo. */
  versions: Record<string, Record<string, number>>
}

export async function loadItems(db: Db | Tx, tenantId: string, module: CollectionModule): Promise<ModuleItems> {
  const out: ModuleItems = { items: {}, versions: {} }
  for (const field of collectionFields(module)) {
    const t = tableOf(module, field)
    const rows = await db.select().from(t).where(eq(t.tenantId, tenantId)).orderBy(asc(t.position), asc(t.id))
    out.items[field] = rows.map((r) => r.data as Item)
    out.versions[field] = Object.fromEntries(rows.map((r) => [r.id, r.version]))
  }
  return out
}

export interface StoredDocument {
  data: Record<string, unknown>
  savedAt: string | null
  /** Versión de lo que no es un ítem (o del documento entero, en Portada y General). 0 = no existe. */
  version: number
  /** Solo en los de colecciones: versión de cada ítem, por campo. */
  items?: Record<string, Record<string, number>>
}

/** Todos los documentos del medio, armados. Un documento sin nada guardado no aparece. */
export async function loadDocuments(db: Db | Tx, tenantId: string): Promise<Partial<Record<DocumentModule, StoredDocument>>> {
  const rows = await db.select().from(documents).where(eq(documents.tenantId, tenantId))
  const byModule = new Map(rows.map((r) => [r.module, r]))
  const out: Partial<Record<DocumentModule, StoredDocument>> = {}
  for (const module of DOCUMENT_MODULES) {
    const row = byModule.get(module)
    if (!isCollectionModule(module)) {
      if (row) out[module] = { data: row.data as Record<string, unknown>, savedAt: row.savedAt, version: row.version }
      continue
    }
    const { items, versions } = await loadItems(db, tenantId, module)
    const empty = Object.values(items).every((l) => l.length === 0)
    if (!row && empty) continue
    out[module] = { data: assemble(module, row?.data ?? {}, items), savedAt: row?.savedAt ?? null, version: row?.version ?? 0, items: versions }
  }
  return out
}

export interface ItemChange {
  field: string
  upserts: { item: Item; position: number; baseVersion: number | null }[]
  deletes: { id: string; baseVersion: number }[]
}

/** Aplica los cambios de ítems ya validados. Devuelve la versión nueva de cada ítem guardado, por campo. */
export async function writeItems(tx: Tx, tenantId: string, module: CollectionModule, changes: ItemChange[], userId: string | null) {
  const versions: Record<string, Record<string, number>> = {}
  for (const c of changes) {
    const t = tableOf(module, c.field)
    const table = (COLLECTIONS[module] as Record<string, CollectionTable>)[c.field]
    versions[c.field] = {}
    if (c.deletes.length) await tx.delete(t).where(and(eq(t.tenantId, tenantId), inArray(t.id, c.deletes.map((d) => d.id))))
    for (const u of c.upserts) {
      const version = (u.baseVersion ?? 0) + 1
      const row = { tenantId, id: u.item.id, position: u.position, data: u.item, version, updatedAt: new Date(), updatedBy: userId, ...itemColumns(table, u.item) } as typeof menus.$inferInsert
      await tx.insert(t).values(row).onConflictDoUpdate({ target: [t.tenantId, t.id], set: row })
      versions[c.field][u.item.id] = version
    }
  }
  return versions
}

/** Reemplaza todos los ítems de un documento (importar un respaldo). */
export async function replaceItems(tx: Tx, tenantId: string, module: CollectionModule, data: unknown, userId: string | null) {
  for (const field of collectionFields(module)) {
    await tx.delete(tableOf(module, field)).where(eq(tableOf(module, field).tenantId, tenantId))
    const seen = new Set<string>()
    const record = isRecordField(module, field)
    const upserts = itemsOf(module, field, data)
      .filter((i) => !seen.has(i.id) && seen.add(i.id))
      .map((item, position) => ({ item, position: record ? 0 : position, baseVersion: null }))
    await writeItems(tx, tenantId, module, [{ field, upserts, deletes: [] }], userId)
  }
}

/** Borra los ítems de un documento (volver a los de ejemplo). */
export async function deleteItems(tx: Tx, tenantId: string, module: CollectionModule) {
  for (const field of collectionFields(module)) await tx.delete(tableOf(module, field)).where(eq(tableOf(module, field).tenantId, tenantId))
}
