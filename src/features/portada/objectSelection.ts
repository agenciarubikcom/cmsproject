// Puente entre los objetos de Portada y el motor de selección (contenidos/selection.ts, ADR 0009).
// Funciones puras: convierten la configuración guardada (incluida la de objetos anteriores, que solo
// tenían `section` y `order`) en una SelectionConfig, con la configuración particular de la página si existe.
import { CONTEXT_VALUE, defaultSelection, emptyFilters, normalizeSelection, type SelectionConfig, type SelectionMode } from '../contenidos/selection'
import { SECTION_OF_PAGE } from './catalog'
import type { ObjectSelection, ObjectSource, Page, PortadaObject, SelectionOverride } from './types'

export const SOURCE_TO_MODE: Record<ObjectSource, SelectionMode> = { manual: 'manual', automatica: 'automatico', mixta: 'mixto' }
export const MODE_TO_SOURCE: Record<SelectionMode, ObjectSource> = { manual: 'manual', automatico: 'automatica', mixto: 'mixta' }

/** Filtros de un objeto anterior al motor: una sección (o “la de la página”) y el orden por fecha. */
export function legacySelection(object: Pick<PortadaObject, 'section' | 'order'>): ObjectSelection {
  const include = emptyFilters()
  if (object.section) include.sections = [object.section === SECTION_OF_PAGE ? CONTEXT_VALUE : object.section]
  return { include, exclude: emptyFilters(), tagsMatch: 'any', order: object.order === 'antiguas' ? 'publicacion-asc' : 'publicacion-desc', pinnedIgnoreExclusions: false }
}

function toObjectSelection(c: SelectionConfig): ObjectSelection {
  return { include: c.include, exclude: c.exclude, tagsMatch: c.tagsMatch, order: c.order, pinnedIgnoreExclusions: c.pinnedIgnoreExclusions, fillWithLatest: c.fillWithLatest }
}

function build(source: ObjectSource, count: number, offset: number, selection: unknown, fallback: ObjectSelection): SelectionConfig {
  const base: SelectionConfig = { ...defaultSelection(SOURCE_TO_MODE[source] ?? 'manual', count), ...fallback, mode: SOURCE_TO_MODE[source] ?? 'manual', limit: count, offset }
  return normalizeSelection({ ...(selection && typeof selection === 'object' ? selection : {}), mode: base.mode, limit: count, offset }, base)
}

/** Configuración del template (sin la particular de ninguna página). */
export function templateSelection(object: PortadaObject): SelectionConfig {
  return build(object.source, object.count, object.offset, object.selection, legacySelection(object))
}

export function getOverride(page: Page | null | undefined, objectId: string): SelectionOverride | null {
  return page?.selectionOverrides?.[objectId] ?? null
}

/** Configuración efectiva en una página: la particular si la página la tiene; si no, la del template. */
export function objectSelection(object: PortadaObject, page?: Page | null): SelectionConfig {
  const o = getOverride(page, object.id)
  return o ? build(o.source, o.count, o.offset, o.selection, legacySelection(object)) : templateSelection(object)
}

/** Datos que se guardan a partir de una SelectionConfig editada. */
export function toStored(c: SelectionConfig): { source: ObjectSource; count: number; offset: number; selection: ObjectSelection } {
  return { source: MODE_TO_SOURCE[c.mode], count: c.limit, offset: c.offset, selection: toObjectSelection(c) }
}

/** Categoría de la página (contexto de “la sección de la página”). Home y widgets no tienen. */
export function pageContext(page: Page): { categoryId?: string } {
  return page.kind === 'page' && page.categoryId ? { categoryId: page.categoryId } : {}
}
