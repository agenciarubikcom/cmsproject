// Colecciones de los documentos (ADR 0028): qué listas de cada documento viven en su propia tabla, una
// fila por ítem. Puro: lo usan las rutas, el sitio público, la importación y las pruebas.
import type { DocumentModule } from './rules'

/** Campo del documento (lista de ítems con `id`) → tabla. */
export const COLLECTIONS = {
  portada: { templates: 'portada_templates', objects: 'portada_objects', pages: 'portada_pages' },
  noteTemplates: { templates: 'note_templates' },
  modulos: { modules: 'reusable_modules', placements: 'module_placements' },
  menus: { menus: 'menus' },
  banners: { positions: 'banner_positions' },
} as const satisfies Partial<Record<DocumentModule, Record<string, string>>>

export type CollectionModule = keyof typeof COLLECTIONS
type ValueOf<T> = T extends Record<string, infer V> ? V : never
export type CollectionTable = ValueOf<(typeof COLLECTIONS)[CollectionModule]>

export const isCollectionModule = (m: string): m is CollectionModule => m in COLLECTIONS

export const collectionFields = (m: CollectionModule): string[] => Object.keys(COLLECTIONS[m])

/** Campos que en el documento son un mapa por id (no una lista). Igual que en el panel. */
export const RECORD_FIELDS: Partial<Record<CollectionModule, readonly string[]>> = { portada: ['objects'] }

export const isRecordField = (m: CollectionModule, field: string) => Boolean(RECORD_FIELDS[m]?.includes(field))

/** Los ítems de un campo del documento, en orden (de una lista o de un mapa por id). */
export function itemsOf(module: CollectionModule, field: string, data: unknown): Item[] {
  const v = obj(data)[field]
  const list = isRecordField(module, field) ? Object.values(obj(v)) : Array.isArray(v) ? v : []
  return list.filter((i): i is Item => Boolean(i) && typeof i === 'object' && typeof (i as Item).id === 'string')
}

/** Ids de ítem aceptados (los del panel: `nt-…`, `mod-…`, ids de anclas de Portada y plantillas). */
export const ITEM_ID = /^[\w.:-]{1,160}$/

export type Item = Record<string, unknown> & { id: string }

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

/** Lo que no es un ítem: el documento sin sus colecciones. */
export function metaOf(module: CollectionModule, data: unknown): Record<string, unknown> {
  const meta = { ...obj(data) }
  for (const f of collectionFields(module)) delete meta[f]
  return meta
}

/** El documento como lo usa el panel: lo que no es un ítem más cada colección en su orden. */
export function assemble(module: CollectionModule, meta: unknown, items: Record<string, Item[]>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...obj(meta) }
  for (const f of collectionFields(module)) out[f] = isRecordField(module, f) ? Object.fromEntries((items[f] ?? []).map((i) => [i.id, i])) : (items[f] ?? [])
  return out
}

/** Columnas para consultar, sacadas del ítem (el ítem completo va en `data`). */
export function itemColumns(table: CollectionTable, item: Item): Record<string, unknown> {
  const text = (v: unknown) => (typeof v === 'string' ? v : null)
  const bool = (v: unknown) => (typeof v === 'boolean' ? v : null)
  const base = { name: (text(item.name) ?? '').slice(0, 200) }
  switch (table) {
    case 'note_templates':
      return { ...base, pageType: text(item.pageType), active: bool(item.active) }
    case 'reusable_modules':
      return { ...base, type: text(item.type), active: bool(item.active) }
    case 'module_placements':
      return { ...base, moduleId: text(item.moduleId) }
    case 'banner_positions':
      return { ...base, key: text(item.key), enabled: bool(item.enabled) }
    case 'menus':
      return base
    case 'portada_pages':
      return { ...base, slug: text(item.slug), templateId: text(item.templateId), categoryId: text(item.categoryId) }
    case 'portada_templates':
      return { name: (text(item.description) ?? '').slice(0, 200), pageType: text(item.pageType) }
    case 'portada_objects':
      return { ...base, type: text(item.type) }
  }
}
