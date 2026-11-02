// Reglas puras de los módulos reutilizables (ADR 0019): catálogo de tipos y presentaciones,
// normalización, validación, resolución de la configuración y copia independiente. Sin React.
import { defaultSelection, LIMIT_RANGE, normalizeSelection } from '../contenidos/selection'
import { defaultGrid, gridBreakpoint, normalizeGrid, validateGrid } from './grid'
import type {
  CardColumns,
  CardRatio,
  ModuleCapability,
  ModuleDefinition,
  ModuleDisplay,
  ModulePlacement,
  ModulePresentation,
  ModuleStyle,
  ModuleType,
  ModulesData,
  PlacementOverrides,
  PlacementTarget,
  RenderContext,
  ResolvedModule,
} from './types'

export const MODULES_SCHEMA_VERSION = 2
export const MODULE_LIMITS = { name: 80, description: 240, title: 80 } as const

/**
 * Registro de tipos. `available: false` = punto de extensión previsto: se muestra como
 * “próximamente” y no se puede elegir (no hay controles sin comportamiento real).
 */
export const MODULE_TYPES: Record<ModuleType, { label: string; description: string; available: boolean; capabilities: ModuleCapability[] }> = {
  custom: { label: 'Personalizado', description: 'Se arma con capacidades seguras registradas. Hoy: noticias.', available: true, capabilities: ['noticias'] },
  editorial: { label: 'Editorial', description: 'Módulos propios de la redacción.', available: false, capabilities: [] },
  media: { label: 'Multimedia', description: 'Galerías y videos.', available: false, capabilities: [] },
  commercial: { label: 'Comercial', description: 'Contenido patrocinado y publicidad.', available: false, capabilities: [] },
}

export const CAPABILITIES: Record<ModuleCapability, { label: string; description: string }> = {
  noticias: { label: 'Lista de noticias', description: 'Elige las noticias con el motor de selección (manual, automático o mixto).' },
}

/** Registro de presentaciones (mismo criterio que los tipos). */
export const PRESENTATIONS: Record<ModulePresentation, { label: string; description: string; available: boolean }> = {
  cards: { label: 'Tarjetas', description: 'Noticias en tarjetas con imagen, en columnas.', available: true },
  list: { label: 'Lista', description: 'Lista compacta.', available: false },
  'featured-list': { label: 'Lista con destacada', description: 'Una grande y el resto en lista.', available: false },
  grid: { label: 'Grilla', description: 'Posiciones en 12 columnas, como los bloques en grilla de Portada, con encabezado, sponsor y diseño.', available: true },
}

export const COLUMN_OPTIONS: CardColumns[] = [2, 3, 4]
export const RATIO_OPTIONS: CardRatio[] = ['16/9', '4/3', '1/1']

/** Qué ajustes admite una colocación (documentado en el ADR). */
export const OVERRIDABLE: Array<keyof PlacementOverrides> = ['itemCount', 'columns', 'title', 'showTitle', 'showImage', 'showCopete', 'showAuthor', 'showDate']

/**
 * Ajustes que tienen efecto según la presentación. En la grilla, la distribución es del módulo: el
 * lugar solo cambia el título, si se ve, y puede ocultar imágenes o bajadas en todas las posiciones.
 */
export function overridableFor(presentation: ModulePresentation): Array<keyof PlacementOverrides> {
  return presentation === 'grid' ? ['title', 'showTitle', 'showImage', 'showCopete'] : OVERRIDABLE
}

export const DEFAULT_DISPLAY: ModuleDisplay = { title: '', showTitle: false, showImage: true, showCopete: true, showAuthor: false, showDate: true }
export const DEFAULT_STYLE: ModuleStyle = { columns: 3, imageRatio: '16/9', framed: false }

export function emptyModule(id: string, now: string): ModuleDefinition {
  return {
    id,
    name: '',
    description: '',
    type: 'custom',
    presentation: 'cards',
    capabilities: ['noticias'],
    news: { selection: defaultSelection('automatico', 6), pinned: [] },
    display: { ...DEFAULT_DISPLAY },
    style: { ...DEFAULT_STYLE },
    reuse: 'shared',
    active: true,
    createdAt: now,
    updatedAt: now,
  }
}

// ---------------------------------------------------------------------------
// Normalización (datos guardados o alterados)
// ---------------------------------------------------------------------------

type Raw = Record<string, unknown>
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {})
const ID = /^[A-Za-z0-9_~-]{1,100}$/
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
const oneOf = <T,>(v: unknown, opts: readonly T[], d: T): T => (opts.includes(v as T) ? (v as T) : d)
const count = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) && v >= LIMIT_RANGE[0] && v <= LIMIT_RANGE[1] ? v : undefined)

export function normalizeModule(raw: unknown, now: string): ModuleDefinition | null {
  const r = obj(raw)
  if (typeof r.id !== 'string' || !ID.test(r.id)) return null
  const name = str(r.name, MODULE_LIMITS.name)
  if (!name) return null
  const type = oneOf<ModuleType>(r.type, Object.keys(MODULE_TYPES) as ModuleType[], 'custom')
  const news = obj(r.news)
  const display = obj(r.display)
  const style = obj(r.style)
  const pinned = Array.isArray(news.pinned) ? [...new Set(news.pinned.filter((x): x is string => typeof x === 'string' && ID.test(x)))].slice(0, 20) : []
  return syncGridCount({
    id: r.id,
    name,
    description: str(r.description, MODULE_LIMITS.description),
    type,
    presentation: oneOf<ModulePresentation>(r.presentation, Object.keys(PRESENTATIONS) as ModulePresentation[], 'cards'),
    capabilities: MODULE_TYPES[type].capabilities.filter((c) => !Array.isArray(r.capabilities) || r.capabilities.includes(c)),
    news: { selection: normalizeSelection(news.selection, defaultSelection('automatico', 6)), pinned },
    display: {
      title: str(display.title, MODULE_LIMITS.title),
      showTitle: bool(display.showTitle, DEFAULT_DISPLAY.showTitle),
      showImage: bool(display.showImage, DEFAULT_DISPLAY.showImage),
      showCopete: bool(display.showCopete, DEFAULT_DISPLAY.showCopete),
      showAuthor: bool(display.showAuthor, DEFAULT_DISPLAY.showAuthor),
      showDate: bool(display.showDate, DEFAULT_DISPLAY.showDate),
    },
    style: { columns: oneOf<CardColumns>(style.columns, COLUMN_OPTIONS, DEFAULT_STYLE.columns), imageRatio: oneOf<CardRatio>(style.imageRatio, RATIO_OPTIONS, DEFAULT_STYLE.imageRatio), framed: bool(style.framed, DEFAULT_STYLE.framed) },
    ...gridFor(r.presentation, r.grid, news.selection),
    reuse: 'shared',
    ...(typeof r.copiedFrom === 'string' && ID.test(r.copiedFrom) ? { copiedFrom: r.copiedFrom } : {}),
    active: bool(r.active, true),
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : now,
  })
}

/** Grilla normalizada. Con la presentación grilla siempre hay una (si falta o no sirve, la predeterminada). */
function gridFor(presentation: unknown, raw: unknown, selection: unknown): { grid?: ModuleDefinition['grid'] } {
  const grid = normalizeGrid(raw)
  if (grid) return { grid }
  if (presentation !== 'grid') return {}
  return { grid: defaultGrid(count(obj(selection).limit) ?? 6) }
}

/** Con la presentación grilla, la cantidad de noticias es la cantidad de posiciones. */
export function syncGridCount(m: ModuleDefinition): ModuleDefinition {
  if (m.presentation !== 'grid' || !m.grid || m.news.selection.limit === m.grid.slots.length) return m
  return { ...m, news: { ...m.news, selection: { ...m.news.selection, limit: m.grid.slots.length } } }
}

export function normalizeOverrides(raw: unknown): PlacementOverrides {
  const r = obj(raw)
  const o: PlacementOverrides = {}
  const n = count(r.itemCount)
  if (n !== undefined) o.itemCount = n
  if (COLUMN_OPTIONS.includes(r.columns as CardColumns)) o.columns = r.columns as CardColumns
  if (typeof r.title === 'string') o.title = r.title.trim().slice(0, MODULE_LIMITS.title)
  for (const k of ['showTitle', 'showImage', 'showCopete', 'showAuthor', 'showDate'] as const) if (typeof r[k] === 'boolean') o[k] = r[k] as boolean
  return o
}

function normalizeTarget(raw: unknown): PlacementTarget | null {
  const r = obj(raw)
  const ids = (...k: string[]) => k.every((x) => typeof r[x] === 'string' && ID.test(r[x] as string))
  if (r.kind === 'portada' && ids('templateId', 'regionId')) return { kind: 'portada', templateId: r.templateId as string, regionId: r.regionId as string }
  if (r.kind === 'nota' && ids('templateId', 'regionId', 'columnId')) return { kind: 'nota', templateId: r.templateId as string, regionId: r.regionId as string, columnId: r.columnId as string }
  return null
}

export function normalizePlacement(raw: unknown, now: string): ModulePlacement | null {
  const r = obj(raw)
  if (typeof r.id !== 'string' || !ID.test(r.id) || typeof r.moduleId !== 'string' || !ID.test(r.moduleId)) return null
  return {
    id: r.id,
    moduleId: r.moduleId,
    target: normalizeTarget(r.target),
    order: typeof r.order === 'number' && Number.isInteger(r.order) && r.order >= 0 ? r.order : 0,
    status: r.status === 'ubicada' ? 'ubicada' : 'pendiente',
    overrides: normalizeOverrides(r.overrides),
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : now,
  }
}

/**
 * v2: el título del módulo nace oculto. Lo que quedó visible en lo guardado antes de la v2 se apaga
 * una sola vez (desde el editor se puede volver a activar). Los ajustes por lugar son decisiones
 * explícitas: no se tocan.
 */
function hideModuleTitle(m: ModuleDefinition): ModuleDefinition {
  const grid = m.grid
  return {
    ...m,
    display: { ...m.display, showTitle: false },
    ...(grid ? { grid: { ...grid, design: { ...grid.design, header: { ...grid.design.header, title: { ...grid.design.header.title, visible: false } } } } } : {}),
  }
}

export function normalizeModulesData(raw: unknown, now: string): ModulesData | null {
  const r = obj(raw)
  if (!Array.isArray(r.modules)) return null
  // Sin versión guardada se asume anterior a la actual: los títulos se apagan igual.
  const legacy = typeof r.schemaVersion !== 'number' || r.schemaVersion < MODULES_SCHEMA_VERSION
  const seen = new Set<string>()
  const modules: ModuleDefinition[] = []
  for (const m of r.modules) {
    const n = normalizeModule(m, now)
    if (n && !seen.has(n.id)) {
      seen.add(n.id)
      modules.push(legacy ? hideModuleTitle(n) : n)
    }
  }
  const placed = new Set<string>()
  const placements: ModulePlacement[] = []
  for (const p of Array.isArray(r.placements) ? r.placements : []) {
    const n = normalizePlacement(p, now)
    if (n && !placed.has(n.id)) {
      placed.add(n.id)
      placements.push(n)
    }
  }
  return { schemaVersion: MODULES_SCHEMA_VERSION, modules, placements }
}

// ---------------------------------------------------------------------------
// Validación
// ---------------------------------------------------------------------------

export type ModuleErrors = Partial<Record<'name' | 'description' | 'type' | 'presentation' | 'itemCount' | 'title' | 'grid', string>>

export function validateModule(m: ModuleDefinition, all: ModuleDefinition[]): ModuleErrors {
  const e: ModuleErrors = {}
  if (!m.name.trim()) e.name = 'El nombre es obligatorio.'
  else if (m.name.length > MODULE_LIMITS.name) e.name = `Hasta ${MODULE_LIMITS.name} caracteres.`
  else if (all.some((x) => x.id !== m.id && x.name.trim().toLocaleLowerCase('es') === m.name.trim().toLocaleLowerCase('es'))) e.name = 'Ya hay un módulo con ese nombre.'
  if (m.description.length > MODULE_LIMITS.description) e.description = `Hasta ${MODULE_LIMITS.description} caracteres.`
  if (!MODULE_TYPES[m.type]?.available) e.type = 'Ese tipo todavía no está disponible.'
  if (!PRESENTATIONS[m.presentation]?.available) e.presentation = 'Esa presentación todavía no está disponible.'
  const n = m.news.selection.limit
  if (!Number.isInteger(n) || n < LIMIT_RANGE[0] || n > LIMIT_RANGE[1]) e.itemCount = `Entre ${LIMIT_RANGE[0]} y ${LIMIT_RANGE[1]} elementos.`
  if (m.display.title.length > MODULE_LIMITS.title) e.title = `Hasta ${MODULE_LIMITS.title} caracteres.`
  if (m.presentation === 'grid') {
    const g = m.grid ? validateGrid(m.grid) : 'Falta la grilla del módulo.'
    if (g) e.grid = g
  }
  return e
}

// ---------------------------------------------------------------------------
// Resolución de la configuración (orden fijo, documentado en el ADR 0019)
// ---------------------------------------------------------------------------

/** Máximo de columnas según el lugar: el ancho de la región o columna y el tamaño de pantalla. */
export function maxColumns(ctx: RenderContext): number {
  if (ctx.breakpoint === 'mobile') return 1
  const bySpan = ctx.span >= 9 ? 4 : ctx.span >= 6 ? 3 : ctx.span >= 4 ? 2 : 1
  return ctx.breakpoint === 'tablet' ? Math.min(2, bySpan) : bySpan
}

/**
 * Configuración final de una colocación:
 * 1. valores predeterminados del tipo;
 * 2. la definición (compartida por todas sus colocaciones);
 * 3. los overrides de la colocación (solo los de OVERRIDABLE);
 * 4. las restricciones del lugar donde se dibuja (columnas según el ancho).
 * Los overrides nunca cambian el id, el tipo ni la selección compartida.
 */
export function resolveModuleConfig(def: ModuleDefinition, overrides: PlacementOverrides = {}, ctx?: RenderContext): ResolvedModule {
  const o = normalizeOverrides(overrides)
  if (def.presentation === 'grid' && def.grid) return resolveGrid(def, o, ctx)
  const display = { ...DEFAULT_DISPLAY, ...def.display }
  const itemCount = o.itemCount ?? count(def.news.selection.limit) ?? 6
  const wanted = o.columns ?? def.style.columns ?? DEFAULT_STYLE.columns
  const columns = (ctx ? Math.max(1, Math.min(wanted, maxColumns(ctx))) : wanted) as CardColumns
  const title = (o.title !== undefined && o.title !== '' ? o.title : display.title) || def.name
  return {
    moduleId: def.id,
    name: def.name,
    title,
    showTitle: o.showTitle ?? display.showTitle,
    presentation: def.presentation,
    columns,
    imageRatio: def.style.imageRatio,
    framed: def.style.framed,
    showImage: o.showImage ?? display.showImage,
    showCopete: o.showCopete ?? display.showCopete,
    showAuthor: o.showAuthor ?? display.showAuthor,
    showDate: o.showDate ?? display.showDate,
    selection: { ...def.news.selection, limit: itemCount },
    pinned: def.news.pinned,
    active: def.active,
  }
}

/**
 * Grilla: la distribución, el encabezado y el diseño son del módulo. El título del encabezado es el
 * suyo (o el título o el nombre del módulo); el lugar puede cambiarlo u ocultarlo, y ocultar imágenes
 * o bajadas en todas las posiciones. El lugar elige con qué tamaño se dibuja (`gridBreakpoint`).
 */
function resolveGrid(def: ModuleDefinition, o: PlacementOverrides, ctx?: RenderContext): ResolvedModule {
  const grid = def.grid!
  const header = grid.design.header.title
  const baseTitle = header.text || def.display.title || def.name
  const title = o.title || baseTitle
  const showTitle = o.showTitle ?? header.visible
  const design = structuredClone(grid.design)
  design.header.title = { ...design.header.title, text: title, visible: showTitle }
  const slots = grid.slots.map((s) => ({
    ...s,
    layout: { ...s.layout, show: { ...s.layout.show, image: o.showImage === false ? false : s.layout.show.image, copete: o.showCopete === false ? false : s.layout.show.copete } },
  }))
  // Si se ocultan las imágenes, el título queda visible (una tarjeta vacía no tiene sentido).
  for (const s of slots) if (!s.layout.show.image && !s.layout.show.title) s.layout.show.title = true
  return {
    moduleId: def.id,
    name: def.name,
    title,
    showTitle,
    presentation: 'grid',
    columns: def.style.columns,
    imageRatio: def.style.imageRatio,
    framed: def.style.framed,
    showImage: o.showImage ?? true,
    showCopete: o.showCopete ?? true,
    showAuthor: false,
    showDate: false,
    selection: { ...def.news.selection, limit: grid.slots.length },
    pinned: def.news.pinned,
    active: def.active,
    grid: { slots, config: grid.config, design, ...(ctx ? { breakpoint: gridBreakpoint(ctx) } : {}) },
  }
}

/** Ajustes de una colocación que difieren de la definición (para mostrar “ajustado en este lugar”). */
export function overriddenKeys(def: ModuleDefinition, o: PlacementOverrides): Array<keyof PlacementOverrides> {
  const base = resolveModuleConfig(def)
  const n = normalizeOverrides(o)
  return overridableFor(def.presentation).filter((k) => {
    if (n[k] === undefined) return false
    if (k === 'itemCount') return n.itemCount !== base.selection.limit
    if (k === 'title') return n.title !== '' && n.title !== base.title
    return (n as Record<string, unknown>)[k] !== (base as unknown as Record<string, unknown>)[k]
  })
}

/** Copia independiente: otra definición con id y nombre nuevos y la referencia a la original. */
export function copyModule(def: ModuleDefinition, newId: string, now: string, takenNames: string[]): ModuleDefinition {
  const names = new Set(takenNames.map((n) => n.toLocaleLowerCase('es')))
  let name = `${def.name} (copia)`.slice(0, MODULE_LIMITS.name)
  for (let i = 2; names.has(name.toLocaleLowerCase('es')); i++) name = `${def.name} (copia ${i})`.slice(0, MODULE_LIMITS.name)
  return { ...structuredClone(def), id: newId, name, copiedFrom: def.id, createdAt: now, updatedAt: now }
}

export function filterModules(list: ModuleDefinition[], { query = '', type = '', state = '' }: { query?: string; type?: ModuleType | ''; state?: 'activos' | 'inactivos' | '' }): ModuleDefinition[] {
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const q = fold(query.trim())
  return list
    .filter((m) => (!type || m.type === type) && (!state || (state === 'activos') === m.active) && (!q || fold(`${m.name} ${m.description}`).includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
}
