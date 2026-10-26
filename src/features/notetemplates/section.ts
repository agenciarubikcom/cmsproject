// Datos de una sección para dibujar su plantilla (ADR 0020). Funciones puras.
import { CONTEXT_VALUE, defaultSelection, selectNotes, type SelectionConfig } from '../contenidos/selection'
import type { Note } from '../contenidos/types'
import type { Category } from '../taxonomy/types'
import type { ElementConfig } from './types'

export interface SectionSubject {
  category: Category
  /** De la raíz hasta la superior inmediata. */
  ancestors: Category[]
  /** Subsecciones activas, en su orden editorial. */
  children: Category[]
  /** La categoría y todas sus subcategorías (para “incluir subsecciones”). */
  withDescendants: string[]
}

export function sectionSubject(categoryId: string, categories: Category[]): SectionSubject | null {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const category = byId.get(categoryId)
  if (!category) return null
  const ancestors: Category[] = []
  for (let p = category.parentId ? byId.get(category.parentId) : undefined, n = 0; p && n < 32; p = p.parentId ? byId.get(p.parentId) : undefined, n++) ancestors.unshift(p)
  const children = categories.filter((c) => c.parentId === category.id && c.active).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'es'))
  const withDescendants: string[] = []
  const walk = (id: string, depth: number) => {
    if (depth > 32 || withDescendants.includes(id)) return
    withDescendants.push(id)
    for (const c of categories) if (c.parentId === id) walk(c.id, depth + 1)
  }
  walk(category.id, 0)
  return { category, ancestors, children, withDescendants }
}

/** Selección del listado de la sección: publicadas de la categoría (y sus subsecciones), las más recientes. */
export function sectionListSelection(subject: SectionSubject, c: ElementConfig, shown: number): SelectionConfig {
  const base = defaultSelection('automatico', shown)
  const sections = c.includeSubsections ? subject.withDescendants : [CONTEXT_VALUE]
  return { ...base, include: { ...base.include, sections }, offset: c.skip ?? 0, limit: shown }
}

/**
 * Noticias del listado de una sección con el motor de selección (ADR 0009): las primeras `shown`
 * después de saltear `skip`, y si hay más (para “Ver más”).
 */
export function sectionListNotes(subject: SectionSubject, notes: Note[], c: ElementConfig, shown: number, now?: number): { items: Note[]; more: boolean } {
  const sel = sectionListSelection(subject, c, shown + 1)
  const result = selectNotes(notes, sel, { context: { categoryId: subject.category.id }, now })
  const items = result.items.map((i) => i.note)
  return { items: items.slice(0, shown), more: items.length > shown }
}

/** Ruta de la vista previa de una sección en el panel (en el sitio sería /seccion/<slug>). */
export const sectionPreviewPath = (categoryId: string) => `/categorias/${categoryId}/vista-previa`

/** Dónde se edita una plantilla, según su clase. */
export const templateEditorPath = (t: { id: string; pageType: 'articulo' | 'seccion' }) => `${t.pageType === 'seccion' ? '/disenos-secciones' : '/disenos-notas'}/${t.id}`
