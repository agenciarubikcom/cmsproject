// Widgets → módulos reutilizables (ADR 0021). Función pura: recibe un documento de Portada (v6) y
// devuelve el documento sin widgets, con cada objeto “Widget” convertido en un ancla de módulo, más
// las definiciones de módulo (en grilla) que reemplazan a cada widget.
//
// Conversión (aproximada: un módulo en grilla no es una minipágina con regiones):
// - las regiones del widget se recorren por filas; dentro de cada región, sus objetos de arriba abajo;
// - cada objeto da tantas posiciones como noticias muestra (destacado: grande; listado y últimas:
//   filas de texto; carrusel: en fila; bloque en grilla: sus celdas escaladas al ancho de la región);
// - las notas ubicadas a mano quedan fijas en sus posiciones; el resto lo llena la selección del
//   módulo, que es la del primer objeto automático del widget;
// - banners, módulos y widgets dentro del widget no se pueden convertir: se informan.
import { defaultSelection, type SelectionConfig } from '../contenidos/selection'
import { defaultTile } from '../portada/blockLayout'
import { defaultBlockDesign } from '../portada/blockDesign'
import { GRID_COLUMNS, GRID_MAX_ROWS } from '../portada/catalog'
import { objectSelection } from '../portada/objectSelection'
import { sortRegions, templateRegions } from '../portada/regionLayout'
import type { GridCell, Page, PortadaItem, PortadaObject, Template, TileLayout } from '../portada/types'
import { normalizeGrid, SLOT_RANGE } from './grid'
import { MODULE_LIMITS, normalizeModule } from './model'
import type { ModuleDefinition, ModuleSlot } from './types'

/** Fondo del módulo según el color que tenía el widget (en el sitio, colores suaves). */
export const WIDGET_BACKGROUNDS: Record<string, string> = { ninguno: '', gris: '#f2f2f2', azul: '#e8f0fe', verde: '#e6f4ea', ambar: '#fef7e0', rojo: '#fce8e6' }

/** Id del módulo que reemplaza a un widget (estable: si la conversión se repite, no se duplica). */
export const moduleIdForWidget = (widgetId: string) => `mod-${widgetId}`.replace(/[^A-Za-z0-9_~-]/g, '-').slice(0, 100)

type Raw = Record<string, unknown>
/** Objetos y páginas tal como estaban guardados en la v6 (con el tipo y la clase “widget”). */
type LegacyObject = Omit<PortadaObject, 'type'> & { type: PortadaObject['type'] | 'widget'; widgetId?: string }
type LegacyPage = Omit<Page, 'kind'> & { kind: 'page' | 'widget'; color?: string }
type Doc = Raw & { templates: Template[]; pages: LegacyPage[]; objects: Record<string, LegacyObject> }

export interface WidgetConversion {
  doc: Raw
  modules: ModuleDefinition[]
  /** Qué se hizo y qué no se pudo convertir, en texto legible. */
  report: string[]
}

const isWidgetPage = (p: { kind?: unknown }) => p.kind === 'widget'

function tile(cell: GridCell, patch: Partial<TileLayout> = {}): TileLayout {
  return { ...defaultTile(cell), ...patch, desktop: cell }
}

/** Posiciones de un objeto del widget, a partir de la fila `y` de una región de ancho `w` en la columna `x`. */
function objectSlots(o: PortadaObject, page: LegacyPage, region: { x: number; w: number }, y: number): { slots: Array<Omit<ModuleSlot, 'id'>>; height: number } {
  const sel = objectSelection(o, page as Page)
  const manual = (page.assignments[o.id] ?? []).map((i) => i.noteId)
  // Fijas: las ubicadas a mano (en manual y mixto). El resto, la selección del módulo.
  const fixed = sel.mode === 'automatico' ? [] : manual
  const count = Math.max(1, Math.min(sel.mode === 'manual' ? Math.max(manual.length, 1) : sel.limit, SLOT_RANGE[1]))
  const noteAt = (k: number) => (fixed[k] ? { noteId: fixed[k] } : {})
  const out: Array<Omit<ModuleSlot, 'id'>> = []
  const show = { image: o.showImage, title: true, copete: o.showCopete, section: true }
  if (o.type === 'destacado') {
    let row = y
    for (let k = 0; k < count; k++) {
      out.push({ layout: tile({ x: region.x, y: row, w: region.w, h: 5 }, { variant: region.w >= 6 && o.showImage ? 'superpuesta' : o.showImage ? 'imagen-arriba' : 'solo-texto', show }), ...noteAt(k) })
      row += 5
    }
    return { slots: out, height: row - y }
  }
  if (o.type === 'listado' || o.type === 'ultimas') {
    const compact = o.style === 'compacto' || o.style === 'solo-texto' || !o.showImage || o.type === 'ultimas'
    const h = compact ? 2 : 3
    for (let k = 0; k < count; k++) out.push({ layout: tile({ x: region.x, y: y + k * h, w: region.w, h }, { variant: compact ? 'solo-texto' : 'imagen-izquierda', show: { ...show, image: !compact && o.showImage, copete: !compact && o.showCopete } }), ...noteAt(k) })
    return { slots: out, height: count * h }
  }
  if (o.type === 'carrusel') {
    const per = Math.max(1, Math.min(count, Math.floor(region.w / 2)))
    const w = Math.max(1, Math.floor(region.w / per))
    for (let k = 0; k < count; k++) out.push({ layout: tile({ x: region.x + (k % per) * w, y: y + Math.floor(k / per) * 4, w, h: 4 }, { variant: o.showImage ? 'imagen-arriba' : 'solo-texto', show }), ...noteAt(k) })
    return { slots: out, height: Math.ceil(count / per) * 4 }
  }
  if (o.type === 'grilla') {
    const items: PortadaItem[] = page.assignments[o.id] ?? []
    const scale = region.w / GRID_COLUMNS
    let bottom = 0
    for (const it of items.slice(0, SLOT_RANGE[1])) {
      const c = it.layout?.desktop
      if (!c) continue
      const cell = { x: region.x + Math.round(c.x * scale), y: y + c.y, w: Math.max(1, Math.round(c.w * scale)), h: Math.min(GRID_MAX_ROWS, c.h) }
      bottom = Math.max(bottom, c.y + c.h)
      out.push({ layout: { ...it.layout!, desktop: cell, tablet: undefined, mobile: undefined }, ...(it.noteId ? { noteId: it.noteId } : {}) })
    }
    return { slots: out, height: bottom }
  }
  return { slots: [], height: 0 }
}

/** Convierte un widget en la definición de un módulo en grilla. */
function widgetToModule(doc: Doc, w: LegacyPage, takenNames: Set<string>, now: string, report: string[]): ModuleDefinition | null {
  const tpl = doc.templates.find((t) => t.id === w.templateId)
  const slots: Array<Omit<ModuleSlot, 'id'>> = []
  let selection: SelectionConfig | null = null
  const skipped: string[] = []
  if (tpl) {
    const regions = sortRegions(templateRegions(tpl))
    // Filas de regiones: cada fila arranca debajo de lo más bajo de las anteriores.
    const rows = [...new Set(regions.map((r) => r.y))].sort((a, b) => a - b)
    let base = 0
    for (const rowY of rows) {
      let rowBottom = base
      for (const r of regions.filter((x) => x.y === rowY)) {
        let y = base
        for (const id of tpl.regions[r.id] ?? []) {
          const o = doc.objects[id]
          if (!o) continue
          if (o.type === 'banner' || o.type === 'widget' || o.type === 'modulo') {
            skipped.push(`“${o.name}” (${o.type === 'banner' ? 'banner' : o.type === 'widget' ? 'widget dentro del widget' : 'módulo'})`)
            continue
          }
          const obj = o as PortadaObject
          const sel = objectSelection(obj, w as Page)
          if (!selection && sel.mode !== 'manual') selection = sel
          const { slots: s, height } = objectSlots(obj, w, { x: r.x, w: r.span }, y)
          slots.push(...s)
          y += height
        }
        rowBottom = Math.max(rowBottom, y)
      }
      base = rowBottom
    }
  }
  if (slots.length > SLOT_RANGE[1]) report.push(`“${w.name}”: tenía ${slots.length} lugares de notas; el módulo admite ${SLOT_RANGE[1]} (se quitaron los últimos).`)
  if (slots.length === 0) slots.push({ layout: tile({ x: 0, y: 0, w: 12, h: 4 }) })
  if (skipped.length) report.push(`“${w.name}”: no se convirtieron ${skipped.join(', ')}. Se pueden colocar aparte.`)
  // “La sección de la página” queda como “la del lugar” donde se coloque el módulo.
  const sel: SelectionConfig = selection ?? defaultSelection('automatico', 6)
  const design = defaultBlockDesign()
  design.header.title.text = w.name.slice(0, 80)
  design.appearance.backgroundColor = WIDGET_BACKGROUNDS[w.color ?? 'ninguno'] ?? ''
  if (design.appearance.backgroundColor) design.appearance.padding = 12
  const grid = normalizeGrid({ slots: slots.slice(0, SLOT_RANGE[1]).map((s, i) => ({ ...s, id: `pos-${i + 1}` })), config: { preset: 'personalizado', initialPreset: 'tres', tablet: 'igual', mobile: 'apilado' }, design })
  let name = w.name.trim().slice(0, MODULE_LIMITS.name) || 'Widget'
  for (let i = 2; takenNames.has(name.toLocaleLowerCase('es')); i++) name = `${w.name.trim().slice(0, 60)} (widget ${i})`
  takenNames.add(name.toLocaleLowerCase('es'))
  return normalizeModule(
    {
      id: moduleIdForWidget(w.id),
      name,
      description: `Convertido del widget “${w.name}”.`.slice(0, MODULE_LIMITS.description),
      type: 'custom',
      presentation: 'grid',
      capabilities: ['noticias'],
      news: { selection: { ...sel, limit: grid?.slots.length ?? 1 }, pinned: [] },
      display: { title: '', showTitle: false, showImage: true, showCopete: true, showAuthor: false, showDate: false },
      style: { columns: 3, imageRatio: '16/9', framed: false },
      grid,
      reuse: 'shared',
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    now,
  )
}

/**
 * Quita los widgets de un documento de Portada: cada widget pasa a ser un módulo y cada objeto que lo
 * insertaba, un ancla de ese módulo. Se quitan las páginas de widget, sus templates (si ninguna página
 * los usa) y los objetos que quedan sin template. `existingNames`: nombres de módulos ya existentes.
 */
export function convertWidgets(raw: Raw, now: string, existingNames: string[] = []): WidgetConversion {
  const doc = raw as Doc
  const report: string[] = []
  const widgets = (doc.pages ?? []).filter(isWidgetPage)
  const hasWidgetObjects = Object.values(doc.objects ?? {}).some((o) => o?.type === 'widget')
  if (widgets.length === 0 && !hasWidgetObjects) return { doc: raw, modules: [], report }
  const taken = new Set(existingNames.map((n) => n.toLocaleLowerCase('es')))
  const modules: ModuleDefinition[] = []
  for (const w of widgets) {
    const m = widgetToModule(doc, w, taken, now, report)
    if (m) modules.push(m)
  }
  const converted = new Set(widgets.map((w) => w.id))
  // Objetos “Widget” → anclas de módulo (el id del objeto es el de la colocación).
  const objects: Record<string, PortadaObject> = {}
  for (const [id, o] of Object.entries(doc.objects)) {
    if (o.type !== 'widget') {
      objects[id] = o as PortadaObject
      continue
    }
    const { widgetId, ...rest } = o
    const ok = Boolean(widgetId && converted.has(widgetId))
    if (!ok) report.push(`El objeto “${o.name}” no tenía un widget válido: quedó como módulo sin elegir.`)
    objects[id] = { ...rest, type: 'modulo', module: { moduleId: ok ? moduleIdForWidget(widgetId!) : '' } }
  }
  const pages = doc.pages.filter((p) => !isWidgetPage(p))
  const used = new Set(pages.map((p) => p.templateId))
  const templates = doc.templates.filter((t) => used.has(t.id))
  const kept = new Set(templates.flatMap((t) => Object.values(t.regions).flat()))
  for (const id of Object.keys(objects)) if (!kept.has(id)) delete objects[id]
  for (const w of widgets) report.unshift(`El widget “${w.name}” ahora es el módulo “${modules.find((m) => m.id === moduleIdForWidget(w.id))?.name ?? w.name}”.`)
  return { doc: { ...doc, pages, templates, objects }, modules, report }
}
