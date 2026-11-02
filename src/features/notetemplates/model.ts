// Reglas puras de las plantillas de notas (ADR 0010): normalización de lo guardado, operaciones de
// edición (agregar, mover, duplicar, quitar), copias con ids nuevos y validaciones antes de guardar.
// Sin React. Las operaciones nunca mutan: devuelven una plantilla nueva.
import { HEX } from '../../lib/color'
import { normalizeSelection } from '../contenidos/selection'
import { SYSTEM_FONTS } from '../general/defaults'
import { DEFAULT_BLOCK_CONFIG, applyPreset, defaultTile, ensureGridItems, findFreeSpot, isValidCell, presetCells, resolveCollisions, withCells, type CellEntry } from '../portada/blockLayout'
import { defaultBlockDesign, normalizeBlockDesign } from '../portada/blockDesign'
import { freeRegionSpot, REGION_MAX_ROWS, type RegionPreset } from '../portada/regionLayout'
import type { BlockLayoutConfig, GridCell, LayoutPresetId, PortadaItem, ResponsiveMode, TileLayout } from '../portada/types'
import { allowedIn, ELEMENT_TYPES, NEWS_PRESETS } from './catalog'
import type { Align, Breakpoint, ElementConfig, ElementInstance, ElementStyle, ElementType, ImageRatio, ImageWidth, NewsPreset, NoteTemplate, NoteTemplatesData, PageStyles, RegionCell, RegionGrid, RegionMode, RegionStyle, SectionListStyle, TemplateColumn, TemplateContainer, TemplatePageKind, TemplateRegion } from './types'

/**
 * v2 (ADR 0012): los filtros de las listas de noticias usan ids de categorías y tags.
 * v3 (ADR 0020): plantillas de sección (`pageType: 'seccion'`) y su predeterminada (`defaultSectionId`).
 * v4: regiones opcionales en modo grilla, con layout y diseño reutilizados de Portada/Módulos.
 * v5: el título del encabezado de las regiones en grilla nace oculto.
 * v6: la cabecera y el pie del sitio se muestran siempre salvo que el diseño los deshabilite.
 * v7: las plantillas dejan de fijar su propio «Ancho del contenedor» (salvo que se elija uno a mano):
 *     por defecto miden lo mismo que el contenedor del sitio, como el resto de las páginas.
 */
export const NOTE_TEMPLATES_SCHEMA_VERSION = 7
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
const TILE_VARIANTS: readonly TileLayout['variant'][] = ['imagen-arriba', 'superpuesta', 'imagen-izquierda', 'solo-texto']
const TILE_ASPECTS: readonly TileLayout['aspect'][] = ['libre', '16:9', '4:3', '1:1']
const LAYOUT_PRESETS: readonly LayoutPresetId[] = ['una', 'dos', 'tres', 'cuatro', 'principal-dos', 'principal-tres']
const RESPONSIVE_MODES: readonly ResponsiveMode[] = ['igual', 'apilado', 'personalizado']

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
    bgImageFrom: oneOf(r.bgImageFrom, ['imagen-principal'] as const) ?? (typeof r.bgImage === 'string' && r.bgImage ? 'imagen-principal' : undefined),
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
  return Object.fromEntries(Object.entries(all).filter(([k]) => allowed.has(k))) as ElementStyle
}

export function normalizeConfig(type: ElementType, raw: unknown): ElementConfig {
  const r = obj(raw)
  const d = ELEMENT_TYPES[type].defaults()
  switch (type) {
    case 'metadatos':
      return {
        showAuthor: bool(r.showAuthor) ?? d.showAuthor,
        showAuthorName: bool(r.showAuthorName) ?? d.showAuthorName,
        showAuthorPhoto: bool(r.showAuthorPhoto) ?? d.showAuthorPhoto,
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
    case 'redes':
      return {
        showWhatsapp: bool(r.showWhatsapp) ?? d.showWhatsapp,
        showFacebook: bool(r.showFacebook) ?? d.showFacebook,
        showX: bool(r.showX) ?? d.showX,
        showTelegram: bool(r.showTelegram) ?? d.showTelegram,
        showCopy: bool(r.showCopy) ?? d.showCopy,
      }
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

function normalizeElements(raw: unknown, pageType: TemplatePageKind, nextId: ReturnType<typeof idFactory>): ElementInstance[] {
  return (Array.isArray(raw) ? raw : [])
    .map(obj)
    .filter((e) => typeof e.type === 'string' && e.type in ELEMENT_TYPES && allowedIn(e.type as ElementType, pageType))
    .slice(0, MAX_ELEMENTS_PER_COLUMN)
    .map((e) => {
      const type = e.type as ElementType
      return { id: nextId(e.id, 'el'), type, config: normalizeConfig(type, e.config), style: normalizeElementStyle(e.style, type), hidden: hiddenList(e.hidden) }
    })
}

function presetForCount(count: number): LayoutPresetId {
  if (count <= 1) return 'una'
  if (count === 2) return 'dos'
  if (count === 4) return 'cuatro'
  return 'tres'
}

function normalizeBlockConfig(raw: unknown): BlockLayoutConfig {
  const r = obj(raw)
  const initialPreset = oneOf(r.initialPreset, LAYOUT_PRESETS) ?? DEFAULT_BLOCK_CONFIG.initialPreset
  const preset = oneOf(r.preset, [...LAYOUT_PRESETS, 'personalizado'] as const) ?? initialPreset
  return {
    preset,
    initialPreset,
    tablet: oneOf(r.tablet, RESPONSIVE_MODES) ?? DEFAULT_BLOCK_CONFIG.tablet,
    mobile: oneOf(r.mobile, RESPONSIVE_MODES) ?? DEFAULT_BLOCK_CONFIG.mobile,
  }
}

function normalizeTile(raw: unknown, fallback: GridCell): TileLayout {
  const r = obj(raw)
  const base = defaultTile(fallback)
  const desktopRaw = r.desktop as GridCell | undefined
  const tabletRaw = r.tablet as GridCell | undefined
  const mobileRaw = r.mobile as GridCell | undefined
  const show = obj(r.show)
  return {
    desktop: isValidCell(desktopRaw) ? desktopRaw : fallback,
    tablet: isValidCell(tabletRaw) ? tabletRaw : undefined,
    mobile: isValidCell(mobileRaw) ? mobileRaw : undefined,
    variant: oneOf(r.variant, TILE_VARIANTS) ?? base.variant,
    aspect: oneOf(r.aspect, TILE_ASPECTS) ?? base.aspect,
    show: {
      image: bool(show.image) ?? base.show.image,
      title: bool(show.title) ?? base.show.title,
      copete: bool(show.copete) ?? base.show.copete,
      section: bool(show.section) ?? base.show.section,
    },
  }
}

function gridItems(cells: RegionCell[]): PortadaItem[] {
  return cells.map((cell) => ({ id: cell.id, noteId: cell.id, layout: cell.layout }))
}

function gridLayouts(cells: RegionCell[]): Map<string, TileLayout> {
  return new Map(ensureGridItems(gridItems(cells)).map((item) => [item.id!, item.layout!]))
}

function gridCellsFromColumns(columns: TemplateColumn[], makeId: (prefix: string) => string): RegionCell[] {
  const source = columns.length ? columns : [{ id: '', span: 12, elements: [] }]
  let x = 0
  return withGridLayouts(
    source.map((column) => {
      const cell = { x, y: 0, w: column.span, h: 1 }
      x += column.span
      return { id: makeId('cell'), layout: defaultTile(cell), elements: structuredClone(column.elements) }
    }),
  )
}

function gridFromColumns(columns: TemplateColumn[], makeId: (prefix: string) => string, tablet: TemplateRegion['tablet'] = 'columnas'): RegionGrid {
  const initialPreset = presetForCount(Math.max(1, columns.length))
  return {
    cells: gridCellsFromColumns(columns, makeId),
    config: { ...DEFAULT_BLOCK_CONFIG, preset: 'personalizado', initialPreset, tablet: tablet === 'apiladas' ? 'apilado' : 'igual', mobile: 'apilado' },
    design: defaultBlockDesign(),
  }
}

function normalizeRegionGrid(raw: unknown, fallbackColumns: TemplateColumn[], pageType: TemplatePageKind, nextId: ReturnType<typeof idFactory>, tablet: TemplateRegion['tablet']): RegionGrid {
  const r = obj(raw)
  const rawCells = Array.isArray(r.cells) ? r.cells.map(obj) : []
  const baseCount = Math.max(1, rawCells.length || fallbackColumns.length)
  const defaults = presetCells(presetForCount(baseCount), baseCount)
  const fallbackGrid = rawCells.length ? null : gridFromColumns(fallbackColumns, (prefix) => nextId(undefined, prefix), tablet)
  const normalizedConfig = normalizeBlockConfig(r.config)
  const hasStoredConfig = r.config !== undefined
  const initialCells: RegionCell[] = rawCells.length
    ? rawCells.map((cell, index) => ({
        id: nextId(cell.id, 'cell'),
        layout: normalizeTile(cell.layout, defaults[index] ?? defaults[defaults.length - 1]),
        elements: normalizeElements(cell.elements, pageType, nextId),
      }))
    : fallbackGrid!.cells
  const layouts = gridLayouts(initialCells)
  const initialPreset = presetForCount(baseCount)
  return {
    cells: initialCells.map((cell) => ({ ...cell, layout: layouts.get(cell.id) ?? cell.layout })),
    config: hasStoredConfig ? { ...(fallbackGrid?.config ?? normalizedConfig), ...normalizedConfig, initialPreset } : { ...(fallbackGrid?.config ?? normalizedConfig), initialPreset },
    design: rawCells.length ? normalizeBlockDesign(r.design) : fallbackGrid?.design ?? normalizeBlockDesign(r.design),
  }
}

export function isGridRegion(region: TemplateRegion): boolean {
  return region.mode === 'grilla' && Boolean(region.grid)
}

/** Celda de la región en la estructura de 12 columnas (mismo formato que las regiones de Portada). */
export function regionCell(region: TemplateRegion): GridCell {
  return { x: region.x, y: region.y, w: region.span, h: region.h }
}

/** Orden de lectura de las regiones (fila y después columna). */
export function regionOrder(a: TemplateRegion, b: TemplateRegion): number {
  return a.y - b.y || a.x - b.x
}

/** Regiones de una plantilla en orden de lectura. */
export function regionsInReadingOrder(t: NoteTemplate): TemplateRegion[] {
  return [...t.regions].sort(regionOrder)
}

/**
 * Posición guardada de una región. Si falta o no es válida (datos anteriores al modelo de grilla),
 * se apila una por fila: la migración conserva el diseño de una región por fila sin perder contenido.
 */
function readRegionCell(raw: unknown, index: number): { cell: Pick<TemplateRegion, 'x' | 'y' | 'span' | 'h'>; valid: boolean } {
  const r = obj(raw)
  const g = { x: r.x as number, y: r.y as number, w: r.span as number, h: r.h as number }
  if (isValidCell(g) && g.h <= REGION_MAX_ROWS) return { cell: { x: g.x, y: g.y, span: g.w, h: g.h }, valid: true }
  return { cell: { x: 0, y: index, span: 12, h: 1 }, valid: false }
}

export function regionContainers(region: TemplateRegion): TemplateContainer[] {
  return isGridRegion(region) ? (region.grid?.cells ?? []) : region.columns
}

export function regionElements(region: TemplateRegion): ElementInstance[] {
  return regionContainers(region).flatMap((container) => container.elements)
}

function regionElementsInReadingOrder(region: TemplateRegion): ElementInstance[] {
  if (!isGridRegion(region)) return region.columns.flatMap((column) => column.elements)
  const cells = region.grid?.cells ?? []
  const byId = new Map(cells.map((cell) => [cell.id, cell]))
  return ensureGridItems(gridItems(cells))
    .sort((a, b) => {
      const ca = a.layout?.desktop
      const cb = b.layout?.desktop
      if (!ca || !cb) return 0
      return ca.y - cb.y || ca.x - cb.x
    })
    .flatMap((item) => byId.get(item.id ?? '')?.elements ?? [])
}

export function normalizeTemplate(raw: unknown, now: string): NoteTemplate | null {
  const r = obj(raw)
  if (typeof r.id !== 'string' || !/^[\w-]{1,64}$/.test(r.id)) return null
  const pageType: TemplatePageKind = r.pageType === 'seccion' ? 'seccion' : 'articulo'
  const nextId = idFactory()
  const regionsRaw = Array.isArray(r.regions) ? r.regions.slice(0, MAX_REGIONS) : []
  // Posición de cada región: se conserva la guardada; si a alguna le falta, se apilan todas (migración).
  const readCells = regionsRaw.map((rg, i) => readRegionCell(rg, i))
  const cells = readCells.every((c) => c.valid) ? readCells.map((c) => c.cell) : readCells.map((_, i) => ({ x: 0, y: i, span: 12, h: 1 }))
  const regions: TemplateRegion[] = regionsRaw.map((rg, i) => {
    const g = obj(rg)
    const colsRaw = (Array.isArray(g.columns) ? g.columns : []).slice(0, MAX_COLUMNS).map(obj)
    const spans = fitSpans(colsRaw.length ? colsRaw.map((c) => (typeof c.span === 'number' ? c.span : 12 / colsRaw.length)) : [12])
    const columns: TemplateColumn[] = (colsRaw.length ? colsRaw : [{}]).map((c, k) => ({
      id: nextId(c.id, 'col'),
      span: spans[k],
      elements: normalizeElements(c.elements, pageType, nextId),
    }))
    const tablet: TemplateRegion['tablet'] = g.tablet === 'apiladas' ? 'apiladas' : 'columnas'
    const grid = normalizeRegionGrid(g.grid, columns, pageType, nextId, tablet)
    return {
      id: nextId(g.id, 'reg'),
      name: str(g.name, 60) || `Región ${i + 1}`,
      ...cells[i],
      columns: columns.map((column) => ({ ...column, elements: [] })),
      mode: 'grilla',
      grid,
      style: normalizeRegionStyle(g.style),
      hidden: hiddenList(g.hidden),
      tablet,
      stackOrder: g.stackOrder === 'invertido' ? 'invertido' : 'normal',
    }
  })
  return {
    id: r.id,
    name: str(r.name, 80).trim() || 'Plantilla sin nombre',
    description: str(r.description, 240),
    pageType,
    active: typeof r.active === 'boolean' ? r.active : true,
    // v6: por defecto la cabecera y el pie del sitio se ven (solo un diseño puede deshabilitarlos).
    showHeader: bool(r.showHeader) ?? true,
    showFooter: bool(r.showFooter) ?? true,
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
  column: TemplateContainer
  element: ElementInstance
  index: number
}

export function findElement(t: NoteTemplate, id: string): ElementLocation | null {
  for (const region of t.regions) {
    for (const column of regionContainers(region)) {
      const index = column.elements.findIndex((e) => e.id === id)
      if (index >= 0) return { region, column, element: column.elements[index], index }
    }
  }
  return null
}

export function findColumn(t: NoteTemplate, id: string): { region: TemplateRegion; column: TemplateContainer } | null {
  for (const region of t.regions) {
    const column = regionContainers(region).find((c) => c.id === id)
    if (column) return { region, column }
  }
  return null
}

export function allElements(t: NoteTemplate): ElementInstance[] {
  return t.regions.flatMap(regionElements)
}

function allIds(t: NoteTemplate): Set<string> {
  return new Set(
    t.regions.flatMap((region) => [region.id, ...region.columns.map((column) => column.id), ...(isGridRegion(region) ? [] : region.columns.flatMap((column) => column.elements.map((element) => element.id))), ...(region.grid?.cells.flatMap((cell) => [cell.id, ...cell.elements.map((element) => element.id)]) ?? [])]),
  )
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

const mapContainers = (t: NoteTemplate, fn: (container: TemplateContainer, region: TemplateRegion) => TemplateContainer): NoteTemplate => ({
  ...t,
  regions: t.regions.map((region) =>
    isGridRegion(region)
      ? { ...region, grid: region.grid ? { ...region.grid, cells: region.grid.cells.map((cell) => fn(cell, region) as RegionCell) } : region.grid }
      : { ...region, columns: region.columns.map((column) => fn(column, region) as TemplateColumn) },
  ),
})

function mapRegion(t: NoteTemplate, regionId: string, fn: (region: TemplateRegion) => TemplateRegion): NoteTemplate {
  return { ...t, regions: t.regions.map((region) => (region.id === regionId ? fn(region) : region)) }
}

function withGridLayouts(cells: RegionCell[]): RegionCell[] {
  const layouts = gridLayouts(cells)
  const byId = new Map(cells.map((cell) => [cell.id, cell]))
  return cells.map((cell) => ({ ...(byId.get(cell.id) ?? cell), layout: layouts.get(cell.id) ?? cell.layout }))
}

export function createElement(type: ElementType, id: string, preset?: NewsPreset): ElementInstance {
  const config = ELEMENT_TYPES[type].defaults()
  if (type === 'noticias' && preset) Object.assign(config, { preset, title: NEWS_PRESETS[preset].title, selection: NEWS_PRESETS[preset].selection() })
  return { id, type, config, style: {}, hidden: [] }
}

export function insertElement(t: NoteTemplate, columnId: string, index: number, element: ElementInstance): NoteTemplate {
  return mapContainers(t, (column) => {
    if (column.id !== columnId || column.elements.length >= MAX_ELEMENTS_PER_COLUMN) return column
    const at = Math.max(0, Math.min(index, column.elements.length))
    return { ...column, elements: [...column.elements.slice(0, at), element, ...column.elements.slice(at)] }
  })
}

/** Mueve un elemento a otra posición (mismo u otro contenedor). `index` es en el destino, antes de quitarlo. */
export function moveElement(t: NoteTemplate, elementId: string, columnId: string, index: number): NoteTemplate {
  const loc = findElement(t, elementId)
  const target = findColumn(t, columnId)
  if (!loc || !target) return t
  if (target.column.id !== loc.column.id && target.column.elements.length >= MAX_ELEMENTS_PER_COLUMN) return t
  let at = index
  if (loc.column.id === columnId && loc.index < index) at -= 1
  const without = mapContainers(t, (column) => (column.id === loc.column.id ? { ...column, elements: column.elements.filter((e) => e.id !== elementId) } : column))
  return insertElement(without, columnId, at, loc.element)
}

export function removeElement(t: NoteTemplate, elementId: string): NoteTemplate {
  return mapContainers(t, (column) => ({ ...column, elements: column.elements.filter((e) => e.id !== elementId) }))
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
  return mapContainers(t, (column) => ({
    ...column,
    elements: column.elements.map((element) =>
      element.id !== elementId
        ? element
        : {
            ...element,
            config: patch.config ? normalizeConfig(element.type, patch.config) : element.config,
            style: patch.style ? normalizeElementStyle(patch.style, element.type) : element.style,
            hidden: patch.hidden ? hiddenList(patch.hidden) : element.hidden,
          },
    ),
  }))
}

/**
 * Región nueva. `cell` es su lugar en la estructura de 12 columnas (mismo modelo que Portada):
 * por defecto una región de ancho completo en la primera fila.
 */
export function createRegion(name: string, spans: number[], makeId: (prefix: string) => string, cell?: Partial<Pick<TemplateRegion, 'x' | 'y' | 'span' | 'h'>>): TemplateRegion {
  const columns = fitSpans(spans).map((span) => ({ id: makeId('col'), span, elements: [] }))
  return {
    id: makeId('reg'),
    name,
    x: cell?.x ?? 0,
    y: cell?.y ?? 0,
    span: cell?.span ?? 12,
    h: cell?.h ?? 1,
    columns: columns.map((column) => ({ ...column, elements: [] })),
    mode: 'grilla',
    grid: gridFromColumns(columns, makeId),
    style: {},
    hidden: [],
    tablet: 'columnas',
    stackOrder: 'normal',
  }
}

export function insertRegion(t: NoteTemplate, index: number, region: TemplateRegion): NoteTemplate {
  if (t.regions.length >= MAX_REGIONS) return t
  const at = Math.max(0, Math.min(index, t.regions.length))
  return { ...t, regions: [...t.regions.slice(0, at), region, ...t.regions.slice(at)] }
}

/** Sube o baja una región en el orden de lectura: intercambia su lugar en la estructura con la vecina. */
export function moveRegion(t: NoteTemplate, regionId: string, delta: -1 | 1): NoteTemplate {
  const ordered = regionsInReadingOrder(t)
  const i = ordered.findIndex((r) => r.id === regionId)
  const j = i + delta
  if (i < 0 || j < 0 || j >= ordered.length) return t
  const a = ordered[i]
  const b = ordered[j]
  const ca = regionCell(a)
  const cb = regionCell(b)
  const at = (r: TemplateRegion, c: GridCell): TemplateRegion => ({ ...r, x: c.x, y: c.y, span: c.w, h: c.h })
  return { ...t, regions: t.regions.map((r) => (r.id === a.id ? at(r, cb) : r.id === b.id ? at(r, ca) : r)) }
}

export function removeRegion(t: NoteTemplate, regionId: string): NoteTemplate {
  return { ...t, regions: t.regions.filter((r) => r.id !== regionId) }
}

/** Copia la región con ids nuevos para ella, sus columnas/celdas y sus elementos. Va a la primera
 * posición libre de la estructura (mismo modelo que Portada), así no se superpone con la original. */
export function duplicateRegion(t: NoteTemplate, regionId: string, makeId: (prefix: string) => string): NoteTemplate {
  const i = t.regions.findIndex((r) => r.id === regionId)
  if (i < 0 || t.regions.length >= MAX_REGIONS) return t
  const src = structuredClone(t.regions[i])
  const cell = freeRegionSpot(t.regions, src.span, src.h)
  const copy: TemplateRegion = {
    ...src,
    id: makeId('reg'),
    x: cell.x,
    y: cell.y,
    span: cell.w,
    h: Math.min(REGION_MAX_ROWS, cell.h),
    name: `${src.name} (copia)`.slice(0, 60),
    columns: src.columns.map((column) => ({ ...column, id: makeId('col'), elements: column.elements.map((element) => markCopy(element, makeId('el'))) })),
    grid: src.grid
      ? {
          ...src.grid,
          cells: src.grid.cells.map((cell) => ({ ...cell, id: makeId('cell'), elements: cell.elements.map((element) => markCopy(element, makeId('el'))) })),
        }
      : undefined,
  }
  return insertRegion(t, i + 1, copy)
}

export function updateRegion(t: NoteTemplate, regionId: string, patch: Partial<Pick<TemplateRegion, 'name' | 'style' | 'hidden' | 'tablet' | 'stackOrder' | 'mode' | 'grid'>>): NoteTemplate {
  return {
    ...t,
    regions: t.regions.map((region) =>
      region.id !== regionId
        ? region
        : {
            ...region,
            ...(patch.name !== undefined ? { name: patch.name.slice(0, 60) } : {}),
            ...(patch.style ? { style: normalizeRegionStyle(patch.style) } : {}),
            ...(patch.hidden ? { hidden: hiddenList(patch.hidden) } : {}),
            ...(patch.tablet ? { tablet: patch.tablet } : {}),
            ...(patch.stackOrder ? { stackOrder: patch.stackOrder } : {}),
            ...(patch.mode ? { mode: patch.mode } : {}),
            ...(patch.grid !== undefined ? { grid: patch.grid ? { ...patch.grid, config: normalizeBlockConfig(patch.grid.config), design: normalizeBlockDesign(patch.grid.design), cells: withGridLayouts(patch.grid.cells) } : undefined } : {}),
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
    regions: t.regions.map((region) => {
      if (region.id !== regionId || isGridRegion(region)) return region
      const kept = region.columns.slice(0, fitted.length)
      const dropped = region.columns.slice(fitted.length).flatMap((column) => column.elements)
      const columns = fitted.map((span, index) => (kept[index] ? { ...kept[index], span } : { id: makeId('col'), span, elements: [] }))
      if (dropped.length) {
        const last = columns[columns.length - 1]
        columns[columns.length - 1] = { ...last, elements: [...last.elements, ...dropped] }
      }
      return { ...region, columns }
    }),
  }
}

export function setRegionMode(t: NoteTemplate, regionId: string, mode: RegionMode, makeId: (prefix: string) => string): NoteTemplate {
  return mapRegion(t, regionId, (region) => {
    if (mode === region.mode) return region
    if (mode === 'grilla') {
      return {
        ...region,
        mode,
        columns: region.columns.map((column) => ({ ...column, elements: [] })),
        grid: gridFromColumns(region.columns, makeId, region.tablet),
      }
    }
    return {
      ...region,
      mode,
      columns: [{ id: region.columns[0]?.id ?? makeId('col'), span: 12, elements: regionElementsInReadingOrder(region) }],
      grid: undefined,
    }
  })
}

export function addRegionGridCell(t: NoteTemplate, regionId: string, makeId: (prefix: string) => string): NoteTemplate {
  return mapRegion(t, regionId, (region) => {
    if (!isGridRegion(region) || !region.grid) return region
    const desktopCells = region.grid.cells.map((cell) => cell.layout.desktop)
    const desktop = findFreeSpot(desktopCells, 4, 4)
    return {
      ...region,
      grid: {
        ...region.grid,
        cells: [...region.grid.cells, { id: makeId('cell'), layout: defaultTile(desktop), elements: [] }],
      },
    }
  })
}

export function removeRegionGridCell(t: NoteTemplate, regionId: string, cellId: string): NoteTemplate {
  return mapRegion(t, regionId, (region) => {
    if (!isGridRegion(region) || !region.grid || region.grid.cells.length <= 1) return region
    const current = region.grid.cells.find((cell) => cell.id === cellId)
    if (!current) return region
    const rest = region.grid.cells.filter((cell) => cell.id !== cellId)
    const target = rest[0]
    return {
      ...region,
      grid: {
        ...region.grid,
        cells: rest.map((cell) => (cell.id !== target.id ? cell : { ...cell, elements: [...cell.elements, ...current.elements] })),
      },
    }
  })
}

export function setRegionGridCells(t: NoteTemplate, regionId: string, bp: Breakpoint, cells: Map<string, GridCell>): NoteTemplate {
  return mapRegion(t, regionId, (region) => {
    if (!isGridRegion(region) || !region.grid) return region
    const updated = withCells(gridItems(region.grid.cells), bp, cells)
    const layouts = new Map(updated.map((item) => [item.id!, item.layout!]))
    const order = bp === 'desktop' ? updated.map((item) => item.id!) : region.grid.cells.map((cell) => cell.id)
    const byId = new Map(region.grid.cells.map((cell) => [cell.id, cell]))
    return {
      ...region,
      grid: {
        ...region.grid,
        cells: order.map((id) => ({ ...(byId.get(id) as RegionCell), layout: layouts.get(id) ?? (byId.get(id) as RegionCell).layout })),
      },
    }
  })
}

export function applyRegionGridPreset(t: NoteTemplate, regionId: string, preset: LayoutPresetId): NoteTemplate {
  return mapRegion(t, regionId, (region) => {
    if (!isGridRegion(region) || !region.grid) return region
    const updated = applyPreset(gridItems(region.grid.cells), preset)
    const layouts = new Map(updated.map((item) => [item.id!, item.layout!]))
    return {
      ...region,
      grid: {
        ...region.grid,
        config: { ...region.grid.config, preset, initialPreset: preset },
        cells: region.grid.cells.map((cell) => ({ ...cell, layout: layouts.get(cell.id) ?? cell.layout })),
      },
    }
  })
}

/** Primera posición libre para una región nueva de `w` × `h` columnas (como Portada). */
export function freeRegionCell(t: NoteTemplate, w: number, h = 1): GridCell {
  return freeRegionSpot(t.regions, w, h)
}

/** Aplica a cada región la posición ya resuelta por el editor de estructura (Gridstack, como Portada). */
export function setRegionCells(t: NoteTemplate, cells: Map<string, GridCell>): NoteTemplate {
  return {
    ...t,
    regions: t.regions.map((r) => {
      const c = cells.get(r.id)
      return c ? { ...r, x: c.x, y: c.y, span: c.w, h: Math.min(REGION_MAX_ROWS, c.h) } : r
    }),
  }
}

/**
 * Ubica una región en la estructura de 12 columnas (mismo modelo que Portada, ADR 0005). Las demás
 * regiones corren de lugar si hace falta, así nunca quedan superpuestas.
 */
export function setRegionCell(t: NoteTemplate, regionId: string, patch: Partial<GridCell>): NoteTemplate {
  if (!t.regions.some((r) => r.id === regionId)) return t
  const entries: CellEntry[] = t.regions.map((r) => [r.id, r.id === regionId ? { ...regionCell(r), ...patch } : regionCell(r)])
  const resolved = new Map(resolveCollisions(entries, regionId))
  return {
    ...t,
    regions: t.regions.map((r) => {
      const c = resolved.get(r.id)
      return c ? { ...r, x: c.x, y: c.y, span: c.w, h: Math.min(REGION_MAX_ROWS, c.h) } : r
    }),
  }
}

/**
 * Aplica una estructura de Portada a la plantilla: las regiones toman la posición de la plantilla
 * elegida, en orden de lectura. Las que ya existían conservan su contenido (columnas y elementos);
 * las que sobran quedan apiladas debajo, así nunca se pierde nada.
 */
export function applyStructurePreset(t: NoteTemplate, preset: RegionPreset, makeId: (prefix: string) => string): NoteTemplate {
  const ordered = regionsInReadingOrder(t)
  const regions = preset.regions.map((p, i) => {
    const existing = ordered[i]
    const cell = { x: p.x, y: p.y, span: p.span, h: Math.min(REGION_MAX_ROWS, p.h) }
    return existing ? { ...existing, ...cell } : createRegion(p.name, [12], makeId, cell)
  })
  const bottom = regions.reduce((m, r) => Math.max(m, r.y + r.h), 0)
  ordered.slice(preset.regions.length).forEach((r, i) => regions.push({ ...r, x: 0, y: bottom + i, span: 12, h: 1 }))
  return { ...t, regions }
}

/** Copia completa de una plantilla con ids nuevos (regiones, columnas/celdas y elementos). */
export function cloneTemplate(t: NoteTemplate, id: string, name: string, now: string, makeId: (prefix: string) => string): NoteTemplate {
  const src = structuredClone(t)
  return {
    ...src,
    id,
    name: name.slice(0, 80),
    createdAt: now,
    updatedAt: now,
    regions: src.regions.map((region) => ({
      ...region,
      id: makeId('reg'),
      columns: region.columns.map((column) => ({ ...column, id: makeId('col'), elements: column.elements.map((element) => markCopy(element, makeId('el'))) })),
      grid: region.grid
        ? {
            ...region.grid,
            cells: region.grid.cells.map((cell) => ({ ...cell, id: makeId('cell'), elements: cell.elements.map((element) => markCopy(element, makeId('el'))) })),
          }
        : undefined,
    })),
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
  source: 'propia' | 'heredada' | 'predeterminada'
  from?: SectionRef
}

export function resolveSectionTemplate(categoryId: string, categories: SectionRef[], templates: NoteTemplate[], defaultSectionId: string): SectionTemplateChoice | null {
  const usable = (id: string | undefined) => (id ? templates.find((t) => t.id === id && t.pageType === 'seccion' && t.active) : undefined)
  const byId = new Map(categories.map((c) => [c.id, c]))
  let current = byId.get(categoryId)
  for (let depth = 0; current && depth < 32; depth++) {
    const template = usable(current.templateId)
    if (template) return depth === 0 ? { template, source: 'propia' } : { template, source: 'heredada', from: current }
    current = current.parentId ? byId.get(current.parentId) : undefined
  }
  const fallback = templates.find((t) => t.id === defaultSectionId && t.pageType === 'seccion') ?? templates.find((t) => t.pageType === 'seccion')
  return fallback ? { template: fallback, source: 'predeterminada' } : null
}

export function listingTemplate(kind: 'tag' | 'autor', data: Pick<NoteTemplatesData, 'templates' | 'defaultSectionId' | 'tagTemplateId' | 'authorTemplateId'>): NoteTemplate | null {
  const chosen = kind === 'tag' ? data.tagTemplateId : data.authorTemplateId
  const sections = data.templates.filter((t) => t.pageType === 'seccion')
  return sections.find((t) => t.id === chosen && t.active) ?? sections.find((t) => t.id === data.defaultSectionId) ?? sections[0] ?? null
}
