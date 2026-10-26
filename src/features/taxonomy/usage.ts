// Dónde se usa una categoría o un tag (ADR 0012): notas que la tienen y referencias en Portada,
// en los bloques dentro de las notas y en las plantillas de notas. Lo usan los listados (conteos) y
// la eliminación, que no deja borrar sin resolver antes las relaciones. Funciones puras.
import { normalizeEmbeds } from '../contenidos/embeds'
import { CONTEXT_VALUE, type SelectionConfig } from '../contenidos/selection'
import type { Note, StoredNote } from '../contenidos/types'
import type { NoteTemplate } from '../notetemplates/types'
import type { BlockDesign, PortadaDoc } from '../portada/types'
import type { ModuleDefinition } from '../reutilizables/types'
import type { SiteMenu } from '../menus/types'
import { menusUsingCategory } from '../menus/model'
import type { TaxonomyKind } from './types'

type FilterLike = Pick<SelectionConfig, 'include' | 'exclude'> | undefined
type AnyNote = Pick<StoredNote | Note, 'id' | 'title' | 'categoryId' | 'tagIds' | 'embeds'>

export interface UsageSources {
  notes: AnyNote[]
  portada: Pick<PortadaDoc, 'pages' | 'objects'>
  templates: NoteTemplate[]
  /** Módulos reutilizables (ADR 0019): su selección y los enlaces del encabezado y el sponsor de su grilla. */
  modules?: ModuleDefinition[]
  /** Menús del sitio (ADR 0022): elementos que llevan a una categoría. */
  menus?: SiteMenu[]
}

function filterUses(sel: FilterLike, kind: TaxonomyKind, id: string): boolean {
  if (!sel) return false
  const key = kind === 'category' ? 'sections' : 'tags'
  return [...(sel.include?.[key] ?? []), ...(sel.exclude?.[key] ?? [])].some((v) => v === id && v !== CONTEXT_VALUE)
}

/** Cantidad de notas por id (para los listados). */
export function noteCounts(notes: AnyNote[], kind: TaxonomyKind): Map<string, number> {
  const m = new Map<string, number>()
  for (const n of notes) {
    const ids = kind === 'category' ? (n.categoryId ? [n.categoryId] : []) : [...new Set(n.tagIds ?? [])]
    for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1)
  }
  return m
}

/**
 * Referencias fuera de las notas (texto legible de cada lugar). Mientras haya alguna, no se puede
 * eliminar: hay que cambiarla primero (o desactivar en lugar de eliminar).
 */
export function taxonomyReferences(kind: TaxonomyKind, id: string, src: UsageSources): string[] {
  const out: string[] = []
  const { pages, objects } = src.portada
  for (const o of Object.values(objects)) {
    if ((kind === 'category' && o.section === id) || filterUses(o.selection, kind, id)) out.push(`Portada: filtro del objeto “${o.name}”`)
  }
  for (const p of pages) {
    if (kind === 'category' && p.kind === 'page' && p.categoryId === id) out.push(`Portada: sección de la página “${p.name}”`)
    for (const [objId, ov] of Object.entries(p.selectionOverrides ?? {})) {
      if (filterUses(ov.selection, kind, id)) out.push(`Portada: configuración particular de “${objects[objId]?.name ?? objId}” en ${p.name}`)
    }
    if (kind === 'category') {
      for (const [objId, d] of Object.entries(p.blockDesigns ?? {})) {
        const design = d as Partial<BlockDesign>
        const links = [design.header?.link, ...(design.sponsor?.items ?? []).map((it) => it.link)]
        if (links.some((l) => l?.kind === 'seccion' && l.categoryId === id)) out.push(`Portada: enlace de la grilla “${objects[objId]?.name ?? objId}” en ${p.name}`)
      }
    }
  }
  for (const n of src.notes) {
    for (const e of normalizeEmbeds(n.embeds)) if (e.type !== 'banner' && filterUses(e.selection, kind, id)) out.push(`Bloque “${e.title || 'sin título'}” en la nota “${n.title || 'Sin título'}”`)
  }
  for (const t of src.templates) {
    for (const r of t.regions)
      for (const c of r.columns)
        for (const el of c.elements) if (el.type === 'noticias' && filterUses(el.config.selection, kind, id)) out.push(`Plantilla de nota “${t.name}”: ${el.config.title || 'lista de noticias'}`)
  }
  for (const m of src.modules ?? []) {
    if (filterUses(m.news.selection, kind, id)) out.push(`Módulo “${m.name}”: filtro de noticias`)
    const d = m.grid?.design
    if (kind === 'category' && d && [d.header.link, ...d.sponsor.items.map((it) => it.link)].some((l) => l.kind === 'seccion' && l.categoryId === id)) out.push(`Módulo “${m.name}”: enlace de la grilla`)
  }
  if (kind === 'category') for (const m of menusUsingCategory(src.menus ?? [], id)) out.push(`Menú “${m.name}”`)
  return [...new Set(out)]
}
