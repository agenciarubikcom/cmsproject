// Reglas puras de las plantillas de notas (ADR 0010): normalización de lo guardado, operaciones de
// edición (agregar, mover, duplicar, quitar), copias con ids nuevos y validaciones antes de guardar.
// Sin React. Las operaciones nunca mutan: devuelven una plantilla nueva.
import { HEX } from '../../lib/color'
import { normalizeSelection } from '../contenidos/selection'
import { SYSTEM_FONTS } from '../general/defaults'
import { allowedIn, ELEMENT_TYPES, NEWS_PRESETS } from './catalog'
import type { Align, Breakpoint, ElementConfig, ElementInstance, ElementStyle, ElementType, ImageRatio, ImageWidth, NewsPreset, NoteTemplate, PageStyles, SectionListStyle, TemplatePageKind, RegionStyle, TemplateColumn, TemplateRegion, NoteTemplatesData } from './types'

/**
 * v2 (ADR 0012): los filtros de las listas de noticias usan ids de categorías y tags.
 * v3 (ADR 0020): plantillas de sección (`pageType: 'seccion'`) y su predeterminada (`defaultSectionId`).
 */
export const NOTE_TEMPLATES_SCHEMA_VERSION = 3
export const MAX_REGIONS = 12
export const MAX_ELEMENTS_PER_COLUMN = 20
export const MAX_COLUMNS = 3

type Raw = Record<string, unknown>
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {})
const str = (v: unknown, max = 120): string => (typeof v === 'string' ? v.slice(0, max) : '')
const bool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined)
const oneOf = <T extends string>(v: unknown, options: readonly T[]): T | undefined => (options.includes(v as T) ? (v as T) : undefined)
const BREAKPOINTS: readonly Breakpoint[] = ['desktop', 'tablet', 'mobile']
const ALIGNS: readonly Align[] = ['left', 'center', 'right']

/** Rangos válidos (también los usa el formulario). */
export const RANGES = {
  page: {
    titleSize: [16, 96, 1],
    titleWeight: [300, 900, 100],
    titleLineHeight: [1, 2, 0.05],
    summarySize: [12, 40, 1],
    summaryLineHeight: [1, 2.4, 0.05],
    bodySize: [12, 28, 1],
    bodyLineHeight: [1.2, 2.4, 0.05],
    metaSize: [10, 20, 1],
    readingWidth: [480, 2400, 10],
    contentMaxWidth: [600, 2400, 10],
    columnGap: [0, 96, 2],
    outerMargin: [0, 96, 2],
    regionGap: [0, 120, 2],
    elementGap: [0, 80, 2],
  },
  region: { paddingY: [0, 160, 2], paddingX: [0, 120, 2], elementGap: [0, 80, 2] },
  element: { fontSize: [10, 96, 1], fontWeight: [300, 900, 100], lineHeight: [1, 2.4, 0.05], marginTop: [0, 160, 2], marginBottom: [0, 160, 2], padding: [0, 120, 2], borderWidth: [0, 12, 1], radius: [0, 48, 1] },
  height: [4, 240, 4],
  /** seccion-listado: noticias por tanda y cuántas saltear. */
  pageSize: [1, 30, 1],
  skip: [0, 20, 1],
} as const

function numIn(v: unknown, range: readonly [number, number, number]): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined
  const [min, max, step] = range
  const stepped = Math.round(Math.min(max, Math.max(min, v)) / step) * step
  return Math.round(Math.min(max, Math.max(min, stepped)) * 100) / 100
}
const color = (v: unknown): string | undefined => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : undefined)
const font = (v: unknown): string | undefined => (typeof v === 'string' && (SYSTEM_FONTS[v] || /^ext:[\w-]{1,64}$/.test(v)) ? v : undefined)

/** Quita las claves sin valor (undefined = hereda). */
function compact<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
}

export function normalizePageStyles(raw: unknown): PageStyles {
  const r = obj(raw)
  const p = RANGES.page
  return compact<PageStyles>({
    pageBg: color(r.pageBg),
    containerBg: color(r.containerBg),
    text: color(r.text),
    textSecondary: color(r.textSecondary),
    link: color(r.link),
    border: color(r.border),
    accent: color(r.accent),
    headingFont: font(r.headingFont),
    bodyFont: font(r.bodyFont),
    summaryFont: font(r.summaryFont),
    metaFont: font(r.metaFont),
    titleSize: numIn(r.titleSize, p.titleSize),
    titleWeight: numIn(r.titleWeight, p.titleWeight),
    titleLineHeight: numIn(r.titleLineHeight, p.titleLineHeight),
    summarySize: numIn(r.summarySize, p.summarySize),
    summaryLineHeight: numIn(r.summaryLineHeight, p.summaryLineHeight),
    bodySize: numIn(r.bodySize, p.bodySize),
    bodyLineHeight: numIn(r.bodyLineHeight, p.bodyLineHeight),
    metaSize: numIn(r.metaSize, p.metaSize),
    readingWidth: numIn(r.readingWidth, p.readingWidth),
    contentMaxWidth: numIn(r.contentMaxWidth, p.contentMaxWidth),
    columnGap: numIn(r.columnGap, p.columnGap),
    outerMargin: numIn(r.outerMargin, p.outerMargin),
    regionGap: numIn(r.regionGap, p.regionGap),
    elementGap: numIn(r.elementGap, p.elementGap),
    titleAlign: oneOf(r.titleAlign, ALIGNS),
  })
}

export function normalizeRegionStyle(raw: unknown): RegionStyle {
  const r = obj(raw)
  const p = RANGES.region
  return compact<RegionStyle>({
    bg: color(r.bg),
    text: color(r.text),
    textSecondary: color(r.textSecondary),
    paddingY: numIn(r.paddingY, p.paddingY),
    paddingX: numIn(r.paddingX, p.paddingX),
    elementGap: numIn(r.elementGap, p.elementGap),
    fullBleed: bool(r.fullBleed),
    contentWidth: oneOf(r.contentWidth, ['contenedor', 'completo'] as const),
  })
}

export function normalizeElementStyle(raw: unknown, type: ElementType): ElementStyle {
  const r = obj(raw)
  const p = RANGES.element
  const allowed = new Set<string>(ELEMENT_TYPES[type].styles)
  const all = compact<ElementStyle>({
    bg: color(r.bg),
    text: color(r.text),
    fontSize: numIn(r.fontSize, p.fontSize),
    fontWeight: numIn(r.fontWeight, p.fontWeight),
    lineHeight: numIn(r.lineHeight, p.lineHeight),
    align: oneOf(r.align, ALIGNS),
    marginTop: numIn(r.marginTop, p.marginTop),
    marginBottom: numIn(r.marginBottom, p.marginBottom),
    padding: numIn(r.padding, p.padding),
    borderColor: color(r.borderColor),
    borderWidth: numIn(r.borderWidth, p.borderWidth),
    radius: numIn(r.radius, p.radius),
  })
  // Solo los estilos que el tipo admite (un estilo guardado de otro tipo no se aplica).
  return Object.fromEntries(Object.entries(all).filter(([k]) => allowed.has(k))) as ElementStyle
}

export function normalizeConfig(type: ElementType, raw: unknown): ElementConfig {
  const r = obj(raw)
  const d = ELEMENT_TYPES[type].defaults()
  switch (type) {
    case 'metadatos':
      return {
        showAuthor: bool(r.showAuthor) ?? d.showAuthor,
        showDate: bool(r.showDate) ?? d.showDate,
        showUpdated: bool(r.showUpdated) ?? d.showUpdated,
        showReading: bool(r.showReading) ?? d.showReading,
        ruled: bool(r.ruled) ?? d.ruled,
      }
    case 'imagen':
      return {
        showCaption: bool(r.showCaption) ?? d.showCaption,
        showCredit: bool(r.showCredit) ?? d.showCredit,
        imageWidth: oneOf<ImageWidth>(r.imageWidth, ['columna', 'lectura']) ?? d.imageWidth,
        imageRatio: oneOf<ImageRatio>(r.imageRatio, ['16/9', '4/3', '3/2', '1/1', 'original']) ?? d.imageRatio,
      }
    case 'noticias': {
      const preset = oneOf<NewsPreset>(r.preset, ['relacionadas', 'seccion', 'autor']) ?? 'relacionadas'
      return { preset, title: typeof r.title === 'string' ? r.title.slice(0, 80) : NEWS_PRESETS[preset].title, selection: normalizeSelection(r.selection, NEWS_PRESETS[preset].selection()) }
    }
    case 'banner':
      return { positionId: str(r.positionId, 80) }
    case 'modulo':
      return { moduleId: str(r.moduleId, 100), ...(typeof r.copyOf === 'string' && r.copyOf ? { copyOf: str(r.copyOf, 100) } : {}) }
    case 'espacio':
      return { height: numIn(r.height, RANGES.height) ?? d.height }
    case 'tags':
      return { hashPrefix: bool(r.hashPrefix) ?? d.hashPrefix }
    case 'cabecera-sitio':
      return { showSection: bool(r.showSection) ?? d.showSection }
    case 'seccion-encabezado':
      return {
        showDescription: bool(r.showDescription) ?? d.showDescription,
        showImage: bool(r.showImage) ?? d.showImage,
        showSubsections: bool(r.showSubsections) ?? d.showSubsections,
        showPath: bool(r.showPath) ?? d.showPath,
      }
    case 'seccion-listado':
      return {
        title: str(r.title, 80),
        listStyle: oneOf<SectionListStyle>(r.listStyle, ['lista', 'tarjetas']) ?? d.listStyle,
        cardColumns: ([2, 3, 4] as const).find((n) => n === r.cardColumns) ?? d.cardColumns,
        pageSize: numIn(r.pageSize, RANGES.pageSize) ?? d.pageSize,
        skip: numIn(r.skip, RANGES.skip) ?? d.skip,
        includeSubsections: bool(r.includeSubsections) ?? d.includeSubsections,
        showThumb: bool(r.showThumb) ?? d.showThumb,
        showSummary: bool(r.showSummary) ?? d.showSummary,
        showDate: bool(r.showDate) ?? d.showDate,
        showAuthor: bool(r.showAuthor) ?? d.showAuthor,
        loadMore: bool(r.loadMore) ?? d.loadMore,
      }
    default:
      return {}
  }
}

const hiddenList = (v: unknown): Breakpoint[] => (Array.isArray(v) ? BREAKPOINTS.filter((b) => v.includes(b)) : [])

/** Ids únicos dentro de la plantilla: un id repetido o inválido se reemplaza. */
function idFactory() {
  const seen = new Set<string>()
  let n = 0
  return (raw: unknown, prefix: string) => {
    let id = typeof raw === 'string' && /^[\w-]{1,64}$/.test(raw) ? raw : ''
    while (!id || seen.has(id)) id = `${prefix}-${++n}`
    seen.add(id)
    return id
  }
}

/** Reparte 12 columnas entre los anchos dados (respeta proporciones; mínimo 1 cada una). */
export function fitSpans(spans: number[]): number[] {
  const clean = spans.map((s) => (Number.isFinite(s) && s > 0 ? s : 1))
  const total = clean.reduce((a, b) => a + b, 0)
  if (total === 12 && clean.every((s) => Number.isInteger(s))) return clean
  const scaled = clean.map((s) => Math.max(1, Math.round((s / total) * 12)))
  // Corrige el redondeo en la columna más ancha (o la siguiente que pueda achicarse).
  let diff = 12 - scaled.reduce((a, b) => a + b, 0)
  while (diff !== 0) {
    const order = scaled.map((_, i) => i).sort((a, b) => scaled[b] - scaled[a])
    const i = diff > 0 ? order[0] : order.find((k) => scaled[k] > 1)
    if (i === undefined) break
    scaled[i] += diff > 0 ? 1 : -1
    diff += diff > 0 ? -1 : 1
  }
  return scaled
}

export function normalizeTemplate(raw: unknown, now: string): NoteTemplate | null {
  const r = obj(raw)
  if (typeof r.id !== 'string' || !/^[\w-]{1,64}$/.test(r.id)) return null
  // Las plantillas anteriores son todas de nota.
  const pageType: TemplatePageKind = r.pageType === 'seccion' ? 'seccion' : 'articulo'
  const nextId = idFactory()
  const regionsRaw = Array.isArray(r.regions) ? r.regions.slice(0, MAX_REGIONS) : []
  const regions: TemplateRegion[] = regionsRaw.map((rg, i) => {
    const g = obj(rg)
    const colsRaw = (Array.isArray(g.columns) ? g.columns : []).slice(0, MAX_COLUMNS).map(obj)
    const spans = fitSpans(colsRaw.length ? colsRaw.map((c) => (typeof c.span === 'number' ? c.span : 12 / colsRaw.length)) : [12])
    const columns: TemplateColumn[] = (colsRaw.length ? colsRaw : [{}]).map((c, k) => ({
      id: nextId(c.id, 'col'),
      span: spans[k],
      elements: (Array.isArray(c.elements) ? c.elements : [])
        .map(obj)
        // Solo los tipos que esa clase de plantilla admite (un elemento de nota no va en una sección).
        .filter((e) => typeof e.type === 'string' && e.type in ELEMENT_TYPES && allowedIn(e.type as ElementType, pageType))
        .slice(0, MAX_ELEMENTS_PER_COLUMN)
        .map((e) => {
          const type = e.type as ElementType
          return { id: nextId(e.id, 'el'), type, config: normalizeConfig(type, e.config), style: normalizeElementStyle(e.style, type), hidden: hiddenList(e.hidden) }
        }),
    }))
    return {
      id: nextId(g.id, 'reg'),
      name: str(g.name, 60) || `Región ${i + 1}`,
      columns,
      style: normalizeRegionStyle(g.style),
      hidden: hiddenList(g.hidden),
      tablet: g.tablet === 'apiladas' ? 'apiladas' : 'columnas',
      stackOrder: g.stackOrder === 'invertido' ? 'invertido' : 'normal',
    }
  })
  return {
    id: r.id,
    name: str(r.name, 80).trim() || 'Plantilla sin nombre',
    description: str(r.description, 240),
    pageType,
    active: typeof r.active === 'boolean' ? r.active : true,
    regions,
    styles: normalizePageStyles(r.styles),
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : now,
  }
}

// ---------------------------------------------------------------------------
// Búsquedas
// ---------------------------------------------------------------------------

export interface ElementLocation {
  region: TemplateRegion
  column: TemplateColumn
  element: ElementInstance
  index: number
}

export function findElement(t: NoteTemplate, id: string): ElementLocation | null {
  for (const region of t.regions)
    for (const column of region.columns) {
      const index = column.elements.findIndex((e) => e.id === id)
      if (index >= 0) return { region, column, element: column.elements[index], index }
    }
  return null
}

export function findColumn(t: NoteTemplate, id: string): { region: TemplateRegion; column: TemplateColumn } | null {
  for (const region of t.regions) {
    const column = region.columns.find((c) => c.id === id)
    if (column) return { region, column }
  }
  return null
}

export function allElements(t: NoteTemplate): ElementInstance[] {
  return t.regions.flatMap((r) => r.columns.flatMap((c) => c.elements))
}

function allIds(t: NoteTemplate): Set<string> {
  return new Set(t.regions.flatMap((r) => [r.id, ...r.columns.flatMap((c) => [c.id, ...c.elements.map((e) => e.id)])]))
}

/** Generador de ids nuevos que no chocan con los de la plantilla. */
export function idsFor(t: NoteTemplate, makeId: (prefix: string) => string) {
  const used = allIds(t)
  return (prefix: string) => {
    let id = makeId(prefix)
    while (used.has(id)) id = makeId(prefix)
    used.add(id)
    return id
  }
}

// ---------------------------------------------------------------------------
// Operaciones (puras)
// ---------------------------------------------------------------------------

const mapColumns = (t: NoteTemplate, fn: (c: TemplateColumn, r: TemplateRegion) => TemplateColumn): NoteTemplate => ({
  ...t,
  regions: t.regions.map((r) => ({ ...r, columns: r.columns.map((c) => fn(c, r)) })),
})

export function createElement(type: ElementType, id: string, preset?: NewsPreset): ElementInstance {
  const config = ELEMENT_TYPES[type].defaults()
  if (type === 'noticias' && preset) Object.assign(config, { preset, title: NEWS_PRESETS[preset].title, selection: NEWS_PRESETS[preset].selection() })
  return { id, type, config, style: {}, hidden: [] }
}

export function insertElement(t: NoteTemplate, columnId: string, index: number, element: ElementInstance): NoteTemplate {
  return mapColumns(t, (c) => {
    if (c.id !== columnId || c.elements.length >= MAX_ELEMENTS_PER_COLUMN) return c
    const at = Math.max(0, Math.min(index, c.elements.length))
    return { ...c, elements: [...c.elements.slice(0, at), element, ...c.elements.slice(at)] }
  })
}

/** Mueve un elemento a otra posición (misma u otra columna). `index` es en la columna destino, antes de quitarlo. */
export function moveElement(t: NoteTemplate, elementId: string, columnId: string, index: number): NoteTemplate {
  const loc = findElement(t, elementId)
  const target = findColumn(t, columnId)
  if (!loc || !target) return t
  if (target.column.id !== loc.column.id && target.column.elements.length >= MAX_ELEMENTS_PER_COLUMN) return t
  let at = index
  if (loc.column.id === columnId && loc.index < index) at -= 1
  const without = mapColumns(t, (c) => (c.id === loc.column.id ? { ...c, elements: c.elements.filter((e) => e.id !== elementId) } : c))
  return insertElement(without, columnId, at, loc.element)
}

export function removeElement(t: NoteTemplate, elementId: string): NoteTemplate {
  return mapColumns(t, (c) => ({ ...c, elements: c.elements.filter((e) => e.id !== elementId) }))
}

/**
 * Copia de un elemento con id nuevo. Un módulo reutilizable copiado es otra colocación de la misma
 * definición: `copyOf` indica de qué colocación tomar los ajustes (ADR 0019).
 */
function markCopy(e: ElementInstance, newId: string): ElementInstance {
  const copy = { ...structuredClone(e), id: newId }
  return e.type === 'modulo' ? { ...copy, config: { ...copy.config, copyOf: e.id } } : copy
}

/** Copia profunda con id nuevo, justo debajo del original (no comparte configuración). */
export function duplicateElement(t: NoteTemplate, elementId: string, newId: string): NoteTemplate {
  const loc = findElement(t, elementId)
  if (!loc) return t
  const copy: ElementInstance = markCopy(loc.element, newId)
  return insertElement(t, loc.column.id, loc.index + 1, copy)
}

export function updateElement(t: NoteTemplate, elementId: string, patch: { config?: ElementConfig; style?: ElementStyle; hidden?: Breakpoint[] }): NoteTemplate {
  return mapColumns(t, (c) => ({
    ...c,
    elements: c.elements.map((e) =>
      e.id !== elementId
        ? e
        : {
            ...e,
            config: patch.config ? normalizeConfig(e.type, patch.config) : e.config,
            style: patch.style ? normalizeElementStyle(patch.style, e.type) : e.style,
            hidden: patch.hidden ? hiddenList(patch.hidden) : e.hidden,
          },
    ),
  }))
}

export function createRegion(name: string, spans: number[], makeId: (prefix: string) => string): TemplateRegion {
  return { id: makeId('reg'), name, columns: fitSpans(spans).map((span) => ({ id: makeId('col'), span, elements: [] })), style: {}, hidden: [], tablet: 'columnas', stackOrder: 'normal' }
}

export function insertRegion(t: NoteTemplate, index: number, region: TemplateRegion): NoteTemplate {
  if (t.regions.length >= MAX_REGIONS) return t
  const at = Math.max(0, Math.min(index, t.regions.length))
  return { ...t, regions: [...t.regions.slice(0, at), region, ...t.regions.slice(at)] }
}

export function moveRegion(t: NoteTemplate, regionId: string, delta: -1 | 1): NoteTemplate {
  const i = t.regions.findIndex((r) => r.id === regionId)
  const j = i + delta
  if (i < 0 || j < 0 || j >= t.regions.length) return t
  const regions = [...t.regions]
  ;[regions[i], regions[j]] = [regions[j], regions[i]]
  return { ...t, regions }
}

export function removeRegion(t: NoteTemplate, regionId: string): NoteTemplate {
  return { ...t, regions: t.regions.filter((r) => r.id !== regionId) }
}

/** Copia la región con ids nuevos para ella, sus columnas y sus elementos. */
export function duplicateRegion(t: NoteTemplate, regionId: string, makeId: (prefix: string) => string): NoteTemplate {
  const i = t.regions.findIndex((r) => r.id === regionId)
  if (i < 0 || t.regions.length >= MAX_REGIONS) return t
  const src = structuredClone(t.regions[i])
  const copy: TemplateRegion = {
    ...src,
    id: makeId('reg'),
    name: `${src.name} (copia)`.slice(0, 60),
    columns: src.columns.map((c) => ({ ...c, id: makeId('col'), elements: c.elements.map((e) => markCopy(e, makeId('el'))) })),
  }
  return insertRegion(t, i + 1, copy)
}

export function updateRegion(t: NoteTemplate, regionId: string, patch: Partial<Pick<TemplateRegion, 'name' | 'style' | 'hidden' | 'tablet' | 'stackOrder'>>): NoteTemplate {
  return {
    ...t,
    regions: t.regions.map((r) =>
      r.id !== regionId
        ? r
        : {
            ...r,
            ...(patch.name !== undefined ? { name: patch.name.slice(0, 60) } : {}),
            ...(patch.style ? { style: normalizeRegionStyle(patch.style) } : {}),
            ...(patch.hidden ? { hidden: hiddenList(patch.hidden) } : {}),
            ...(patch.tablet ? { tablet: patch.tablet } : {}),
            ...(patch.stackOrder ? { stackOrder: patch.stackOrder } : {}),
          },
    ),
  }
}

/**
 * Cambia las columnas de una región. Si quedan menos, los elementos de las que se quitan pasan a la
 * última que queda (nunca se pierden). Las columnas que siguen conservan su id.
 */
export function setRegionColumns(t: NoteTemplate, regionId: string, spans: number[], makeId: (prefix: string) => string): NoteTemplate {
  const fitted = fitSpans(spans.slice(0, MAX_COLUMNS))
  return {
    ...t,
    regions: t.regions.map((r) => {
      if (r.id !== regionId) return r
      const kept = r.columns.slice(0, fitted.length)
      const dropped = r.columns.slice(fitted.length).flatMap((c) => c.elements)
      const columns = fitted.map((span, k) => (kept[k] ? { ...kept[k], span } : { id: makeId('col'), span, elements: [] }))
      if (dropped.length) {
        const last = columns[columns.length - 1]
        columns[columns.length - 1] = { ...last, elements: [...last.elements, ...dropped] }
      }
      return { ...r, columns }
    }),
  }
}

/** Copia completa de una plantilla con ids nuevos (regiones, columnas, elementos). */
export function cloneTemplate(t: NoteTemplate, id: string, name: string, now: string, makeId: (prefix: string) => string): NoteTemplate {
  const src = structuredClone(t)
  return {
    ...src,
    id,
    name: name.slice(0, 80),
    createdAt: now,
    updatedAt: now,
    regions: src.regions.map((r) => ({ ...r, id: makeId('reg'), columns: r.columns.map((c) => ({ ...c, id: makeId('col'), elements: c.elements.map((e) => markCopy(e, makeId('el'))) })) })),
  }
}

/** Texto canónico (claves ordenadas): dos plantillas iguales dan el mismo texto aunque el orden de sus claves difiera. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v))
}

/** Visible en un tamaño de pantalla. */
export const visibleAt = (hidden: Breakpoint[], bp: Breakpoint) => !hidden.includes(bp)

// ---------------------------------------------------------------------------
// Plantilla de una sección (ADR 0020)
// ---------------------------------------------------------------------------

/** Lo mínimo de una categoría para elegir su plantilla. */
export interface SectionRef {
  id: string
  name: string
  parentId: string | null
  templateId?: string
}

export interface SectionTemplateChoice {
  template: NoteTemplate
  /** De dónde salió: la elegida por la categoría, la de una categoría superior o la predeterminada. */
  source: 'propia' | 'heredada' | 'predeterminada'
  /** Si es heredada, de qué categoría. */
  from?: SectionRef
}

/**
 * Plantilla con la que se dibuja una sección: la que eligió la categoría; si no eligió (o la elegida
 * ya no existe, está inactiva o no es de sección), la de la categoría superior más cercana; si
 * ninguna eligió, la predeterminada de secciones. Nunca entra en ciclo (corta a los 32 niveles).
 */
export function resolveSectionTemplate(categoryId: string, categories: SectionRef[], templates: NoteTemplate[], defaultSectionId: string): SectionTemplateChoice | null {
  const usable = (id: string | undefined) => (id ? templates.find((t) => t.id === id && t.pageType === 'seccion' && t.active) : undefined)
  const byId = new Map(categories.map((c) => [c.id, c]))
  let current = byId.get(categoryId)
  for (let depth = 0; current && depth < 32; depth++) {
    const t = usable(current.templateId)
    if (t) return depth === 0 ? { template: t, source: 'propia' } : { template: t, source: 'heredada', from: current }
    current = current.parentId ? byId.get(current.parentId) : undefined
  }
  const fallback = templates.find((t) => t.id === defaultSectionId && t.pageType === 'seccion') ?? templates.find((t) => t.pageType === 'seccion')
  return fallback ? { template: fallback, source: 'predeterminada' } : null
}

/**
 * Plantilla de las páginas de tags o de autores (ADR 0035): la elegida en Diseño de secciones si existe y
 * está activa; si no, la predeterminada de secciones.
 */
export function listingTemplate(kind: 'tag' | 'autor', data: Pick<NoteTemplatesData, 'templates' | 'defaultSectionId' | 'tagTemplateId' | 'authorTemplateId'>): NoteTemplate | null {
  const chosen = kind === 'tag' ? data.tagTemplateId : data.authorTemplateId
  const sections = data.templates.filter((t) => t.pageType === 'seccion')
  return sections.find((t) => t.id === chosen && t.active) ?? sections.find((t) => t.id === data.defaultSectionId) ?? sections[0] ?? null
}
