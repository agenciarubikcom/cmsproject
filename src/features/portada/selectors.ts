import { isPromoTitleSize, promoTitleStyle, promoView, type PromoVideo } from '../contenidos/promo'
import { templateRegions } from './regionLayout'
import { selectNotes } from '../contenidos/selection'
import { appendGridItem } from './blockLayout'
import { isTypeAllowedInRegion, OBJECT_TYPES, SECTION_OF_PAGE, holdsNotes } from './catalog'
import { objectSelection, pageContext } from './objectSelection'
import type { Note, Page, PortalPage, PortadaData, PortadaDoc, PortadaItem, PortadaObject, RegionLayout, Template } from './types'
import { formatInSiteZone } from '../../lib/dates'

export interface ResolvedItem {
  item: PortadaItem
  note: Note
  /** true si la eligió el editor (manual o fijada en mixta); false si la eligieron los filtros. */
  pinned?: boolean
}

export function getPage(data: PortadaDoc, pageId: string | null | undefined): Page {
  return data.pages.find((p) => p.id === pageId) ?? data.pages[0]
}

export function getTemplate(data: PortadaDoc, templateId: string): Template | undefined {
  return data.templates.find((t) => t.id === templateId)
}

/** Nombre visible de un template (con respaldo si la descripción quedó vacía). */
export function templateLabel(t: Template | undefined): string {
  if (!t) return 'sin template'
  return t.description.trim() || 'Template sin descripción'
}

export function pagesUsingTemplate(data: PortadaDoc, templateId: string): Page[] {
  return data.pages.filter((p) => p.templateId === templateId)
}

/** Región de la plantilla del template, por id. */
export function getRegion(template: Template, regionId: string | undefined): RegionLayout | undefined {
  return templateRegions(template).find((r) => r.id === regionId)
}

export function findRegionOfObject(template: Template, objectId: string): string | undefined {
  return Object.keys(template.regions).find((r) => template.regions[r].includes(objectId))
}

/** true si el objeto admite notas asignadas a mano (excluye banners, módulos y objetos automáticos). */
export function acceptsManualNotes(object: PortadaObject | undefined, page?: Page | null): boolean {
  return Boolean(object && holdsNotes(object.type) && objectSelection(object, page).mode !== 'automatico')
}

/** Categoría efectiva (id) de un objeto automático anterior al motor en una página ('' = todas). */
export function effectiveSection(object: PortadaObject, page: Page): string {
  if (object.section === SECTION_OF_PAGE) return page.kind === 'page' ? (page.categoryId ?? '') : ''
  return object.section
}

/**
 * Notas que muestra un objeto en una página, con el motor de selección (ADR 0009):
 * - en el editor (por defecto) las fijadas se muestran todas, aunque no estén publicadas o superen
 *   la cantidad (para poder corregirlas); las automáticas son solo publicadas y completan hasta el límite;
 * - con `site: true` (vista previa del sitio) solo se muestran publicadas y nunca más que el límite.
 * En los bloques en grilla, las automáticas reciben un lugar libre de la grilla, en orden.
 */
export function resolveItems(data: PortadaData, page: Page, object: PortadaObject, opts: { site?: boolean; now?: number } = {}): ResolvedItem[] {
  if (!holdsNotes(object.type)) return []
  const config = objectSelection(object, page)
  const assigned = page.assignments[object.id] ?? []
  const pinnedCount = config.mode === 'automatico' ? 0 : assigned.length
  // En el editor, las fijadas no se recortan (el contador avisa si exceden la cantidad).
  const limit = opts.site ? config.limit : Math.max(config.limit, config.mode === 'manual' ? pinnedCount : 0)
  const result = selectNotes(data.notes, { ...config, limit }, { pinned: assigned.map((i) => i.noteId), context: pageContext(page), now: opts.now, liveOnlyPinned: opts.site })
  const byNote = new Map(assigned.map((i) => [i.noteId, i]))
  let resolved: ResolvedItem[] = result.items.map(({ note, pinned }) => ({ item: pinned ? byNote.get(note.id)! : { noteId: note.id }, note, pinned }))
  if (object.type === 'grilla' && resolved.some((r) => !r.pinned)) {
    // Las automáticas ocupan el primer lugar libre (4 columnas), después de las fijadas.
    let items = resolved.filter((r) => r.pinned).map((r) => r.item)
    resolved = resolved.map((r) => {
      if (r.pinned) return r
      items = appendGridItem(items, r.note.id)
      const placed = items[items.length - 1]
      return { ...r, item: { ...placed, id: `auto-${r.note.id}` } }
    })
  }
  return resolved
}

/** Para cada nota, en qué objetos manuales de la página está ubicada. */
export function noteUsage(data: PortadaDoc, page: Page): Map<string, string[]> {
  const template = getTemplate(data, page.templateId)
  const usage = new Map<string, string[]>()
  if (!template) return usage
  for (const ids of Object.values(template.regions)) {
    for (const objectId of ids) {
      const object = data.objects[objectId]
      if (!acceptsManualNotes(object)) continue
      for (const item of page.assignments[objectId] ?? []) {
        usage.set(item.noteId, [...(usage.get(item.noteId) ?? []), objectId])
      }
    }
  }
  return usage
}

/** Devuelve un mensaje de error si la nota no se puede ubicar en el objeto, o null si es válido. */
export function validatePlaceNote(
  data: PortadaDoc,
  page: Page,
  objectId: string,
  noteId: string,
  fromObjectId?: string,
): string | null {
  const object = data.objects[objectId]
  if (!object) return 'El objeto ya no existe.'
  if (object.type === 'modulo') return `“${object.name}” es un módulo reutilizable: sus notas se eligen en Módulos.`
  if (object.type === 'banner') return `“${object.name}” es un banner: muestra publicidad, no notas.`
  const config = objectSelection(object, page)
  if (config.mode === 'automatico') {
    return `“${object.name}” es automático: sus notas se eligen solas. Cambiá la fuente a Manual o Mixta para fijar notas.`
  }
  const items = page.assignments[objectId] ?? []
  const already = items.some((i) => i.noteId === noteId)
  if (fromObjectId === objectId) return null // reordenamiento dentro del mismo objeto
  if (already) return 'Esa nota ya está en este objeto.'
  if (items.length >= config.limit) {
    return `“${object.name}” admite hasta ${config.limit} ${config.limit === 1 ? 'nota' : 'notas'}. Quitá una o aumentá la cantidad en el editor del objeto.`
  }
  return null
}

/** Si se puede cambiar una nota fijada de un bloque por otra (null = se puede). */
export function validateReplaceNote(data: PortadaDoc, page: Page, objectId: string, fromNoteId: string, toNoteId: string): string | null {
  const object = data.objects[objectId]
  if (!object) return 'El objeto ya no existe.'
  const items = page.assignments[objectId] ?? []
  if (!items.some((i) => i.noteId === fromNoteId)) return 'Esa nota la eligió el bloque automáticamente: solo se pueden cambiar las fijadas.'
  if (fromNoteId === toNoteId) return 'Es la misma nota.'
  if (items.some((i) => i.noteId === toNoteId)) return 'Esa nota ya está en este bloque.'
  return null
}

export function validateMoveObject(data: PortadaDoc, template: Template, objectId: string, toRegionId: string): string | null {
  const object = data.objects[objectId]
  const region = getRegion(template, toRegionId)
  if (!object || !region) return 'Destino no válido.'
  if (!isTypeAllowedInRegion(object.type, region.span)) {
    return `${OBJECT_TYPES[object.type].label} no entra en ${region.name.toLowerCase()} (requiere una región más ancha).`
  }
  return null
}

/**
 * Lo que se muestra de una nota en un bloque. Prioridad: el texto propio de este bloque (Título y
 * Copete Portada) > la promo de la nota (ADR 0014) > la nota.
 */
export function displayTitle(r: ResolvedItem): string {
  return r.item.tituloPortada?.trim() || promoView(r.note).title
}

export function displayCopete(r: ResolvedItem): string {
  return r.item.copetePortada?.trim() || promoView(r.note).copete
}

/**
 * Tamaño del título (estilo en línea): el de este lugar, si se eligió; si no, el de la promo de la nota;
 * vacío si usa el del bloque.
 */
export function displayTitleStyle(r: ResolvedItem): { fontSize?: string } {
  return promoTitleStyle(isPromoTitleSize(r.item.titleSize) ? r.item.titleSize : r.note.promo?.titleSize)
}

/** Antetítulo de la nota en un bloque: la volanta de la promo, si tiene; si no, la sección. */
export function displayKicker(r: ResolvedItem): string {
  return r.note.promo?.volanta?.trim() || r.note.section
}

/** Imagen o video de la nota en un bloque (los de la promo, si tiene). */
export function displayMedia(r: ResolvedItem): { image: string; imageAlt: string; video?: PromoVideo; clip?: string } {
  const v = promoView(r.note)
  return { image: v.image, imageAlt: v.imageAlt, video: v.video, clip: v.clip }
}

export const hasMedia = (r: ResolvedItem) => Boolean(r.note.image || r.note.promo?.image || r.note.promo?.video || r.note.promo?.clip)

export function formatDate(iso: string): string {
  return formatInSiteZone(new Date(iso), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

// ---------------------------------------------------------------------------
// Páginas
// ---------------------------------------------------------------------------

export function isPortalPage(page: Page | undefined): page is PortalPage {
  return page?.kind === 'page'
}

export function getPortalPages(data: PortadaDoc): PortalPage[] {
  return data.pages.filter(isPortalPage)
}

// ---------------------------------------------------------------------------
// Uso de una noticia en Portada (lo consulta el módulo Contenidos)
// ---------------------------------------------------------------------------

export interface NoteLocation {
  pageId: string
  pageName: string
  pageSlug: string
  objectId: string
  objectName: string
  /** Título Portada configurado en ese bloque, si lo hay. */
  tituloPortada?: string
}

/** Para cada noticia, los bloques manuales de las páginas donde está ubicada (borrador actual). */
export function locationsByNote(data: PortadaDoc): Map<string, NoteLocation[]> {
  const out = new Map<string, NoteLocation[]>()
  for (const page of data.pages) {
    const template = getTemplate(data, page.templateId)
    if (!template) continue
    for (const objectId of Object.values(template.regions).flat()) {
      const object = data.objects[objectId]
      if (!acceptsManualNotes(object)) continue
      for (const item of page.assignments[objectId] ?? []) {
        const list = out.get(item.noteId) ?? []
        list.push({
          pageId: page.id,
          pageName: page.name,
          pageSlug: page.slug,
          objectId,
          objectName: object.name,
          tituloPortada: item.tituloPortada?.trim() || undefined,
        })
        out.set(item.noteId, list)
      }
    }
  }
  return out
}
