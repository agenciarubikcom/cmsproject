import { isTypeAllowedInRegion, OBJECT_TYPES } from './catalog'
import { CUSTOM_PLANTILLA, plantillaLayout, remapObjects, templateRegions, validateRegionLayout } from './regionLayout'
import { appendGridItem, DEFAULT_BLOCK_CONFIG, ensureGridItems, validateBlockItems } from './blockLayout'
import { findRegionOfObject } from './selectors'
import { defaultPlacement } from '../banners/placement'
import { normalizeBlockDesign } from './blockDesign'
import { objectSelection } from './objectSelection'
import type { TemplatePageType, SelectionOverride, BlockDesign, BlockLayoutConfig, RegionLayout, ObjectType, PortadaData, PortadaItem, PortadaObject, Template } from './types'

export type PortadaAction =
  | { type: 'replace'; data: PortadaData }
  /** Copia en memoria de las noticias del módulo Contenidos (no es un cambio de Portada). */
  | { type: 'syncNotes'; notes: PortadaData['notes']; categories: PortadaData['categories'] }
  | { type: 'moveObject'; templateId: string; objectId: string; toRegionId: string; toIndex: number }
  | { type: 'addObject'; templateId: string; regionId: string; objectType: ObjectType; index?: number; newId: string }
  | { type: 'duplicateObject'; templateId: string; objectId: string; newId: string }
  | { type: 'deleteObject'; templateId: string; objectId: string }
  | { type: 'updateObject'; objectId: string; patch: Partial<PortadaObject> }
  | { type: 'placeNote'; pageId: string; noteId: string; toObjectId: string; toIndex: number; fromObjectId?: string }
  | { type: 'removeNotes'; pageId: string; objectId: string; noteIds: string[] }
  /** Cambia una nota por otra en el mismo lugar (posición y presentación en grillas); validar antes con validateReplaceNote. */
  | { type: 'replaceNote'; pageId: string; objectId: string; fromNoteId: string; toNoteId: string }
  | { type: 'setItems'; pageId: string; objectId: string; items: PortadaItem[] }
  | { type: 'updateItem'; pageId: string; objectId: string; noteId: string; patch: Partial<PortadaItem> }
  /**
   * Layout completo de un bloque en grilla en una página (lo emite el editor de layout).
   * El reducer lo valida: si la distribución de escritorio no es válida, no aplica el cambio.
   */
  | { type: 'setBlockLayout'; pageId: string; objectId: string; items: PortadaItem[]; config: BlockLayoutConfig }
  /**
   * Diseño, encabezado y sponsor de un bloque en grilla en una página (null = valores predeterminados).
   * Se guarda aparte del layout: no cambia las noticias, sus celdas ni la configuración responsive.
   */
  | { type: 'setBlockDesign'; pageId: string; objectId: string; design: BlockDesign | null }
  /**
   * Configuración de selección particular de una página para un objeto de su template (null = usar
   * la del template). No modifica el template compartido. Ver ADR 0009.
   */
  | { type: 'setSelectionOverride'; pageId: string; objectId: string; override: SelectionOverride | null }
  | { type: 'createTemplate'; newId: string; description: string; plantillaId: string }
  | { type: 'duplicateTemplate'; templateId: string; newId: string }
  | { type: 'deleteTemplate'; templateId: string }
  | { type: 'updateTemplate'; templateId: string; description?: string; plantillaId?: string; pageType?: TemplatePageType; showHeader?: boolean; showFooter?: boolean }
  | { type: 'assignTemplate'; pageId: string; templateId: string }
  /** Menú de la página (ADR 0022); vacío = heredar. */
  | { type: 'setPageMenu'; pageId: string; menuId: string }
  /**
   * Estructura de regiones del template (la emite el editor de estructura). Los objetos de las
   * regiones eliminadas pasan a la primera región donde entren; si la estructura no es válida, no se aplica.
   */
  | { type: 'setRegionLayout'; templateId: string; regions: RegionLayout[]; plantillaId?: string; assignment?: Record<string, string[]> }
  /** Disposición completa de un template (la emite Gridstack en Modo Template). Las entradas `newType` crean objetos. */
  | { type: 'setTemplateLayout'; templateId: string; layout: Record<string, Array<{ id: string; newType?: ObjectType }>> }

function mapTemplate(data: PortadaData, templateId: string, fn: (t: Template) => Template): PortadaData {
  return { ...data, templates: data.templates.map((t) => (t.id === templateId ? fn(t) : t)) }
}

function mapPageAssignments(
  data: PortadaData,
  pageId: string,
  fn: (a: Record<string, PortadaItem[]>) => Record<string, PortadaItem[]>,
): PortadaData {
  return { ...data, pages: data.pages.map((p) => (p.id === pageId ? { ...p, assignments: fn(p.assignments) } : p)) }
}

function isGrid(data: PortadaData, objectId: string): boolean {
  return data.objects[objectId]?.type === 'grilla'
}

function newObject(id: string, type: ObjectType): PortadaObject {
  const def = OBJECT_TYPES[type]
  return {
    id,
    name: type === 'banner' ? 'Nuevo banner' : type === 'modulo' ? 'Nuevo módulo reutilizable' : `Nuevo ${def.label.toLowerCase()}`,
    type,
    source: 'manual',
    section: '',
    offset: 0,
    count: def.defaultCount,
    order: 'manual',
    style: type === 'destacado' ? 'imagen-grande' : 'normal',
    showCopete: type !== 'ultimas',
    showImage: type !== 'ultimas',
    showAuthor: false,
    showDate: type === 'ultimas',
    ...(type === 'banner' ? { banner: defaultPlacement() } : {}),
    ...(type === 'modulo' ? { module: { moduleId: '' } } : {}),
  }
}

/** Aplica la estructura de una plantilla: los objetos de regiones que desaparecen pasan a la primera región. */
function remapRegions(template: Template, plantillaId: string): Template {
  const regionLayout = plantillaLayout(plantillaId)
  const regionIds = regionLayout.map((r) => r.id)
  const next: Record<string, string[]> = Object.fromEntries(regionIds.map((id) => [id, [...(template.regions[id] ?? [])]]))
  const orphans = Object.entries(template.regions)
    .filter(([id]) => !regionIds.includes(id))
    .flatMap(([, ids]) => ids)
  next[regionIds[0]].push(...orphans)
  return { ...template, plantillaId, regionLayout, regions: next }
}

export function portadaReducer(data: PortadaData, action: PortadaAction): PortadaData {
  switch (action.type) {
    case 'replace':
      return action.data

    case 'syncNotes':
      return { ...data, notes: action.notes, categories: action.categories }

    case 'moveObject':
      return mapTemplate(data, action.templateId, (t) => {
        const from = findRegionOfObject(t, action.objectId)
        if (!from) return t
        const regions = { ...t.regions }
        const fromList = [...regions[from]]
        const fromIndex = fromList.indexOf(action.objectId)
        fromList.splice(fromIndex, 1)
        regions[from] = fromList
        const toList = from === action.toRegionId ? fromList : [...(regions[action.toRegionId] ?? [])]
        let index = action.toIndex
        if (from === action.toRegionId && fromIndex < index) index -= 1
        toList.splice(Math.max(0, Math.min(index, toList.length)), 0, action.objectId)
        regions[action.toRegionId] = toList
        return { ...t, regions }
      })

    case 'addObject': {
      const created = newObject(action.newId, action.objectType)
      const next = { ...data, objects: { ...data.objects, [created.id]: created } }
      return mapTemplate(next, action.templateId, (t) => {
        const list = [...(t.regions[action.regionId] ?? [])]
        list.splice(action.index ?? list.length, 0, created.id)
        return { ...t, regions: { ...t.regions, [action.regionId]: list } }
      })
    }

    case 'duplicateObject': {
      const source = data.objects[action.objectId]
      if (!source) return data
      const copy: PortadaObject = { ...source, id: action.newId, name: `${source.name} (copia)`, ...(source.type === 'modulo' ? { module: { moduleId: source.module?.moduleId ?? '', copyOf: source.id } } : {}) }
      const next = { ...data, objects: { ...data.objects, [copy.id]: copy } }
      return mapTemplate(next, action.templateId, (t) => {
        const regionId = findRegionOfObject(t, action.objectId)
        if (!regionId) return t
        const list = [...t.regions[regionId]]
        list.splice(list.indexOf(action.objectId) + 1, 0, copy.id)
        return { ...t, regions: { ...t.regions, [regionId]: list } }
      })
    }

    case 'deleteObject': {
      const objects = { ...data.objects }
      delete objects[action.objectId]
      const next: PortadaData = {
        ...data,
        objects,
        pages: data.pages.map((p) => {
          const assignments = { ...p.assignments }
          delete assignments[action.objectId]
          if (!p.blockLayouts?.[action.objectId] && !p.blockDesigns?.[action.objectId] && !p.selectionOverrides?.[action.objectId]) return { ...p, assignments }
          const blockLayouts = { ...p.blockLayouts }
          delete blockLayouts[action.objectId]
          const blockDesigns = { ...p.blockDesigns }
          delete blockDesigns[action.objectId]
          const selectionOverrides = { ...p.selectionOverrides }
          delete selectionOverrides[action.objectId]
          return { ...p, assignments, blockLayouts, blockDesigns, selectionOverrides }
        }),
      }
      return mapTemplate(next, action.templateId, (t) => ({
        ...t,
        regions: Object.fromEntries(Object.entries(t.regions).map(([r, ids]) => [r, ids.filter((id) => id !== action.objectId)])),
      }))
    }

    case 'updateObject': {
      const current = data.objects[action.objectId]
      if (!current) return data
      const next = { ...data, objects: { ...data.objects, [action.objectId]: { ...current, ...action.patch } } }
      if (action.patch.type !== 'grilla' || current.type === 'grilla') return next
      // Al convertir un objeto en grilla, sus notas reciben id y una celda libre, y es manual.
      next.objects[action.objectId] = { ...next.objects[action.objectId], source: 'manual', order: 'manual' }
      return {
        ...next,
        pages: next.pages.map((p) =>
          p.assignments[action.objectId]
            ? {
                ...p,
                assignments: { ...p.assignments, [action.objectId]: ensureGridItems(p.assignments[action.objectId]) },
                blockLayouts: { ...p.blockLayouts, [action.objectId]: { ...DEFAULT_BLOCK_CONFIG, preset: 'personalizado' } },
              }
            : p,
        ),
      }
    }

    case 'placeNote':
      return mapPageAssignments(data, action.pageId, (a) => {
        const assignments = { ...a }
        let moved: PortadaItem = { noteId: action.noteId }
        let index = action.toIndex
        if (action.fromObjectId) {
          const fromList = [...(assignments[action.fromObjectId] ?? [])]
          const fromIndex = fromList.findIndex((i) => i.noteId === action.noteId)
          if (fromIndex >= 0) {
            moved = fromList[fromIndex]
            fromList.splice(fromIndex, 1)
            if (action.fromObjectId === action.toObjectId && fromIndex < index) index -= 1
          }
          assignments[action.fromObjectId] = fromList
        }
        const toList = [...(assignments[action.toObjectId] ?? [])]
        // Invariante: una nota no se repite dentro del mismo objeto.
        if (toList.some((i) => i.noteId === action.noteId)) return a
        if (isGrid(data, action.toObjectId)) {
          // En un bloque en grilla la noticia entra en el primer lugar libre (el orden es el de lectura).
          const { id: _id, layout: _layout, ...rest } = moved
          assignments[action.toObjectId] = appendGridItem(toList, action.noteId, { ...rest, noteId: action.noteId })
          return assignments
        }
        // Fuera de una grilla, la presentación en grilla no aplica.
        const { id: _id, layout: _layout, ...plain } = moved
        toList.splice(Math.max(0, Math.min(index, toList.length)), 0, plain)
        assignments[action.toObjectId] = toList
        return assignments
      })

    case 'setBlockLayout': {
      const object = data.objects[action.objectId]
      if (!object || object.type !== 'grilla') return data
      const target = data.pages.find((p) => p.id === action.pageId)
      if (validateBlockItems(action.items, objectSelection(object, target).limit)) return data
      return {
        ...data,
        pages: data.pages.map((p) =>
          p.id === action.pageId
            ? { ...p, assignments: { ...p.assignments, [action.objectId]: action.items }, blockLayouts: { ...p.blockLayouts, [action.objectId]: action.config } }
            : p,
        ),
      }
    }

    case 'setBlockDesign': {
      const object = data.objects[action.objectId]
      if (!object || object.type !== 'grilla') return data
      return {
        ...data,
        pages: data.pages.map((p) => {
          if (p.id !== action.pageId) return p
          const blockDesigns = { ...p.blockDesigns }
          if (action.design) blockDesigns[action.objectId] = normalizeBlockDesign(action.design)
          else delete blockDesigns[action.objectId]
          return { ...p, blockDesigns }
        }),
      }
    }

    case 'setSelectionOverride': {
      if (!data.objects[action.objectId]) return data
      return {
        ...data,
        pages: data.pages.map((p) => {
          if (p.id !== action.pageId) return p
          const selectionOverrides = { ...p.selectionOverrides }
          if (action.override) selectionOverrides[action.objectId] = action.override
          else delete selectionOverrides[action.objectId]
          return { ...p, selectionOverrides }
        }),
      }
    }

    case 'removeNotes':
      return mapPageAssignments(data, action.pageId, (a) => ({
        ...a,
        [action.objectId]: (a[action.objectId] ?? []).filter((i) => !action.noteIds.includes(i.noteId)),
      }))

    case 'replaceNote':
      return mapPageAssignments(data, action.pageId, (a) => ({
        ...a,
        // Se conservan la posición, el id y la presentación del elemento (incluido el tamaño del título);
        // los textos propios de portada y lo ocultado eran de la nota anterior.
        [action.objectId]: (a[action.objectId] ?? []).map((i) =>
          i.noteId === action.fromNoteId ? { ...(i.id ? { id: i.id } : {}), ...(i.layout ? { layout: i.layout } : {}), ...(i.titleSize ? { titleSize: i.titleSize } : {}), noteId: action.toNoteId } : i,
        ),
      }))

    case 'setItems':
      return mapPageAssignments(data, action.pageId, (a) => ({ ...a, [action.objectId]: action.items }))

    case 'updateItem':
      return mapPageAssignments(data, action.pageId, (a) => ({
        ...a,
        [action.objectId]: (a[action.objectId] ?? []).map((i) => (i.noteId === action.noteId ? { ...i, ...action.patch } : i)),
      }))

    case 'createTemplate': {
      const regionLayout = plantillaLayout(action.plantillaId)
      const template: Template = {
        id: action.newId,
        description: action.description,
        plantillaId: action.plantillaId,
        regionLayout,
        showHeader: true,
        showFooter: true,
        regions: Object.fromEntries(regionLayout.map((r) => [r.id, []])),
      }
      return { ...data, templates: [...data.templates, template] }
    }

    case 'duplicateTemplate': {
      const source = data.templates.find((t) => t.id === action.templateId)
      if (!source) return data
      const objects = { ...data.objects }
      const regions: Record<string, string[]> = {}
      let n = 0
      for (const [regionId, ids] of Object.entries(source.regions)) {
        regions[regionId] = ids
          .filter((id) => objects[id])
          .map((id) => {
            // Id derivado del template nuevo: el reducer se mantiene puro y determinista.
            const copyId = `${action.newId}-obj${++n}`
            objects[copyId] = { ...objects[id], id: copyId, ...(objects[id].type === 'modulo' ? { module: { moduleId: objects[id].module?.moduleId ?? '', copyOf: id } } : {}) }
            return copyId
          })
      }
      const copy: Template = { ...source, id: action.newId, description: `${source.description} (copia)`, regions }
      return { ...data, objects, templates: [...data.templates, copy] }
    }

    case 'deleteTemplate': {
      const template = data.templates.find((t) => t.id === action.templateId)
      if (!template || data.pages.some((p) => p.templateId === template.id)) return data
      const objects = { ...data.objects }
      Object.values(template.regions)
        .flat()
        .forEach((id) => delete objects[id])
      return { ...data, objects, templates: data.templates.filter((t) => t.id !== action.templateId) }
    }

    case 'updateTemplate':
      return mapTemplate(data, action.templateId, (t) => {
        let next = action.description !== undefined ? { ...t, description: action.description } : t
        if (action.pageType) next = { ...next, pageType: action.pageType }
        if (action.showHeader !== undefined) next = { ...next, showHeader: action.showHeader }
        if (action.showFooter !== undefined) next = { ...next, showFooter: action.showFooter }
        if (action.plantillaId && action.plantillaId !== t.plantillaId) next = remapRegions(next, action.plantillaId)
        return next
      })

    case 'setRegionLayout': {
      const template = data.templates.find((t) => t.id === action.templateId)
      if (!template) return data
      // Una asignación explícita (deshacer) se usa solo si contiene exactamente los mismos objetos.
      const current = Object.values(template.regions).flat().sort().join()
      const explicit =
        action.assignment && Object.values(action.assignment).flat().sort().join() === current && Object.keys(action.assignment).every((id) => action.regions.some((r) => r.id === id))
          ? { ...Object.fromEntries(action.regions.map((r) => [r.id, [] as string[]])), ...action.assignment }
          : null
      const regions = explicit ?? remapObjects(template, action.regions, data.objects)
      if (!regions || validateRegionLayout(action.regions, regions, data.objects)) return data
      return mapTemplate(data, template.id, (t) => ({
        ...t,
        plantillaId: action.plantillaId ?? CUSTOM_PLANTILLA,
        regionLayout: action.regions.map((r) => ({ ...r })),
        regions,
      }))
    }

    case 'assignTemplate':
      return { ...data, pages: data.pages.map((p) => (p.id === action.pageId ? { ...p, templateId: action.templateId } : p)) }

    case 'setPageMenu':
      return { ...data, pages: data.pages.map((p) => (p.id === action.pageId ? (({ menuId: _old, ...rest }) => (action.menuId ? { ...rest, menuId: action.menuId } : rest))(p) : p)) }

    case 'setTemplateLayout': {
      const template = data.templates.find((t) => t.id === action.templateId)
      if (!template) return data
      const owned = new Set(Object.values(template.regions).flat())
      const objects = { ...data.objects }
      const regions: Record<string, string[]> = {}
      for (const region of templateRegions(template)) {
        const entries = action.layout[region.id] ?? []
        const ids: string[] = []
        for (const entry of entries) {
          if (entry.newType) {
            // Invariante: un tipo incompatible con la región nunca entra en la disposición.
            if (!isTypeAllowedInRegion(entry.newType, region.span) || objects[entry.id]) return data
            objects[entry.id] = newObject(entry.id, entry.newType)
          } else {
            const object = objects[entry.id]
            if (!object || !owned.has(entry.id) || !isTypeAllowedInRegion(object.type, region.span)) return data
          }
          ids.push(entry.id)
        }
        regions[region.id] = ids
      }
      // Todos los objetos que tenía el template deben seguir presentes (Gridstack no elimina).
      const placed = new Set(Object.values(regions).flat())
      if ([...owned].some((id) => data.objects[id] && !placed.has(id))) return data
      return { ...data, objects, templates: data.templates.map((t) => (t.id === template.id ? { ...t, regions } : t)) }
    }
  }
}
