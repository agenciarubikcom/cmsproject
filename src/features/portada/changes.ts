// Cambios pendientes: comparación entre lo último guardado y el borrador actual.
// Funciones puras (sin React): se usan para el diálogo de guardado y los indicadores.
import { validateDesignsForSave } from './blockDesign'
import { getRegion, templateLabel } from './selectors'
import type { CategoryRef, Page, PortadaDoc, Template } from './types'

export type ChangeKind = 'nuevo' | 'modificado' | 'eliminado'

export interface Change {
  id: string
  label: string
  kind: ChangeKind
  /** Qué cambió, en palabras (p. ej. “notas asignadas”). */
  detail: string
}

export interface ChangeSummary {
  pages: Change[]
  templates: Change[]
  objects: Change[]
  total: number
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function diffById<T extends { id: string }>(saved: T[], draft: T[], label: (x: T) => string, detail: (before: T, after: T) => string): Change[] {
  const before = new Map(saved.map((x) => [x.id, x]))
  const after = new Map(draft.map((x) => [x.id, x]))
  const changes: Change[] = []
  for (const [id, x] of after) {
    const prev = before.get(id)
    if (!prev) changes.push({ id, label: label(x), kind: 'nuevo', detail: '' })
    else if (!same(prev, x)) changes.push({ id, label: label(x), kind: 'modificado', detail: detail(prev, x) })
  }
  for (const [id, x] of before) if (!after.has(id)) changes.push({ id, label: label(x), kind: 'eliminado', detail: '' })
  return changes
}

function pageDetail(a: Page, b: Page): string {
  const parts: string[] = []
  if (!same(a.assignments, b.assignments)) parts.push('notas asignadas, orden o textos de portada')
  if (!same(a.blockLayouts ?? {}, b.blockLayouts ?? {})) parts.push('layout de bloques en grilla')
  if (!same(a.blockDesigns ?? {}, b.blockDesigns ?? {})) parts.push('diseño, encabezado o sponsor de bloques en grilla')
  if (!same(a.selectionOverrides ?? {}, b.selectionOverrides ?? {})) parts.push('configuración particular de selección')
  if (a.templateId !== b.templateId) parts.push('template')
  if (a.name !== b.name) parts.push('datos')
  return parts.join(', ')
}

function templateDetail(a: Template, b: Template): string {
  const parts: string[] = []
  if (!same(a.regions, b.regions)) parts.push('disposición de objetos')
  if (a.plantillaId !== b.plantillaId || JSON.stringify(a.regionLayout) !== JSON.stringify(b.regionLayout)) parts.push('estructura de regiones')
  if (a.description !== b.description) parts.push('descripción')
  return parts.join(', ')
}

/** Las noticias no forman parte del documento de Portada: se guardan en Contenidos. */
export function diffPortada(saved: PortadaDoc, draft: PortadaDoc): ChangeSummary {
  const pages = diffById(saved.pages, draft.pages, (p) => p.name, pageDetail)
  const templates = diffById(saved.templates, draft.templates, (t) => templateLabel(t), templateDetail)
  const objects = diffById(
    Object.values(saved.objects),
    Object.values(draft.objects),
    (o) => o.name,
    () => 'propiedades',
  )
  return { pages, templates, objects, total: pages.length + templates.length + objects.length }
}

/**
 * Ids de páginas con cambios pendientes: los propios (notas asignadas) y los de su
 * estructura (template u objetos del template).
 */
export function containersWithChanges(draft: PortadaDoc, summary: ChangeSummary): Set<string> {
  const ids = new Set(summary.pages.map((c) => c.id))
  const changedTemplates = new Set(summary.templates.map((c) => c.id))
  const changedObjects = new Set(summary.objects.map((c) => c.id))
  for (const page of draft.pages) {
    const template = draft.templates.find((t) => t.id === page.templateId)
    if (!template) continue
    if (changedTemplates.has(template.id) || Object.values(template.regions).flat().some((id) => changedObjects.has(id))) ids.add(page.id)
  }
  return ids
}

/** Región donde está un objeto (para mostrar contexto en el resumen). */
export function describeObjectLocation(data: PortadaDoc, objectId: string): string {
  for (const t of data.templates) {
    for (const [regionId, ids] of Object.entries(t.regions)) {
      if (ids.includes(objectId)) return `${templateLabel(t)} · ${getRegion(t, regionId)?.name ?? regionId}`
    }
  }
  return ''
}

/** Validaciones que impiden guardar (invariantes que el backend también deberá aplicar). */
export function validateForSave(data: PortadaDoc & { categories?: CategoryRef[] }): string | null {
  const unnamed = data.templates.filter((t) => !t.description.trim())
  if (unnamed.length > 0) return 'Hay templates sin descripción. Completala en Modo Template antes de guardar.'
  const noPosition = Object.values(data.objects).filter((o) => o.type === 'banner' && !o.banner?.positionId)
  if (noPosition.length > 0) {
    return `Hay módulos Banner sin posición publicitaria (${noPosition.map((o) => `“${o.name}”`).join(', ')}). Elegí una en el editor del objeto o eliminalos.`
  }
  const noModule = Object.values(data.objects).filter((o) => o.type === 'modulo' && !o.module?.moduleId)
  if (noModule.length > 0) {
    return `Hay módulos reutilizables sin módulo elegido (${noModule.map((o) => `“${o.name}”`).join(', ')}). Elegí uno en el editor del objeto o eliminalos.`
  }
  return validateDesignsForSave(data)
}
