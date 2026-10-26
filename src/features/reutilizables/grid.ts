// Presentación en grilla de los módulos reutilizables (ADR 0019). Funciones puras: reutilizan las
// reglas de los bloques en grilla de Portada (12 columnas, plantillas, tablet y móvil; ADR 0004) y su
// diseño (ADR 0007). Una posición es un PortadaItem sin noticia propia: la noticia la pone la
// selección del módulo en orden de lectura, salvo que la posición tenga una nota fija.
import { isPromoTitleSize } from '../contenidos/promo'
import { selectNotes, type SelectionContext } from '../contenidos/selection'
import { isLive } from '../contenidos/selectors'
import type { Note } from '../contenidos/types'
import { applyPreset, defaultTile, ensureGridItems, findFreeSpot, isValidCell, sortByReadingOrder, validateBlockItems } from '../portada/blockLayout'
import { defaultBlockDesign, linkError, normalizeBlockDesign, normalizeLinkData, safeExternalUrl, type LinkContext } from '../portada/blockDesign'
import { sanitizeStoredImage } from '../../lib/imageSafety'
import { GRID_MAX_ROWS, LAYOUT_PRESETS, RESPONSIVE_MODES, TILE_ASPECTS, TILE_VARIANTS } from '../portada/catalog'
import type { ResolvedItem } from '../portada/selectors'
import type { BlockLayoutConfig, Breakpoint, GridCell, LayoutPresetId, PortadaItem, ResponsiveMode, TileAspect, TileLayout, TileVariant } from '../portada/types'
import type { ModuleGrid, ModuleSlot, RenderContext, SlotHtml, SlotImage, SlotKind, SlotVideo } from './types'

/** Posiciones posibles (igual que la cantidad de noticias de un módulo). */
export const SLOT_RANGE = [1, 20] as const
export const DEFAULT_GRID_PRESET: LayoutPresetId = 'tres'

type Raw = Record<string, unknown>
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {})
const ID = /^[A-Za-z0-9_~-]{1,100}$/

// ---------------------------------------------------------------------------
// Conversión con los elementos de los bloques en grilla
// ---------------------------------------------------------------------------

/** Posiciones como elementos de bloque en grilla (para usar las reglas de `blockLayout`). */
export function slotItems(slots: ModuleSlot[]): PortadaItem[] {
  return slots.map((s) => ({ id: s.id, layout: s.layout, noteId: s.noteId ?? '' }))
}

export function itemsToSlots(items: PortadaItem[]): ModuleSlot[] {
  return items.map((i) => ({ id: i.id!, layout: i.layout!, ...(i.noteId ? { noteId: i.noteId } : {}) }))
}

/** Posiciones con las celdas de `items` (en ese orden), conservando el contenido de cada una. */
function relayout(slots: ModuleSlot[], items: PortadaItem[]): ModuleSlot[] {
  const byId = new Map(slots.map((s) => [s.id, s]))
  return items.map((i) => ({ ...byId.get(i.id!)!, layout: i.layout! }))
}

/** ¿La posición muestra noticias? (sin tipo = noticia, por los datos anteriores). */
export const isNewsSlot = (s: Pick<ModuleSlot, 'kind'>) => (s.kind ?? 'noticia') === 'noticia'

/** Id libre para una posición nueva (`pos-1`, `pos-2`…). */
export function nextSlotId(slots: ModuleSlot[]): string {
  const taken = new Set(slots.map((s) => s.id))
  let n = slots.length + 1
  while (taken.has(`pos-${n}`)) n++
  return `pos-${n}`
}

// ---------------------------------------------------------------------------
// Creación y cambios
// ---------------------------------------------------------------------------

/** Grilla nueva con `n` posiciones en una plantilla (que se repite en filas si sobran posiciones). */
export function defaultGrid(n: number, preset: LayoutPresetId = DEFAULT_GRID_PRESET): ModuleGrid {
  const count = Math.max(SLOT_RANGE[0], Math.min(SLOT_RANGE[1], n))
  const blank = Array.from({ length: count }, (_, i) => ({ id: `pos-${i + 1}`, noteId: '' }))
  return {
    slots: itemsToSlots(applyPreset(blank, preset)),
    config: { preset, initialPreset: preset, tablet: 'igual', mobile: 'apilado' },
    design: defaultBlockDesign(),
  }
}

/** Aplica una plantilla a las posiciones actuales (conserva las notas fijas). Tablet y móvil personalizados vuelven a su valor predeterminado. */
export function applyGridPreset(grid: ModuleGrid, preset: LayoutPresetId): ModuleGrid {
  const laid = applyPreset(slotItems(grid.slots), preset)
  return {
    ...grid,
    slots: relayout(grid.slots, laid),
    config: { ...grid.config, preset, tablet: grid.config.tablet === 'personalizado' ? 'igual' : grid.config.tablet, mobile: grid.config.mobile === 'personalizado' ? 'apilado' : grid.config.mobile },
  }
}

/**
 * Agrega una posición en el primer lugar libre, con el tamaño y la presentación de `base` si se
 * indica. Con `copyContent` (Duplicar) copia también su contenido, salvo la nota fija (no se repite).
 */
export function addSlot(grid: ModuleGrid, base?: ModuleSlot, copyContent = false): ModuleGrid {
  if (grid.slots.length >= SLOT_RANGE[1]) return grid
  const cells = grid.slots.map((s) => s.layout.desktop)
  const cell = findFreeSpot(cells, base?.layout.desktop.w ?? 4, base?.layout.desktop.h ?? 4)
  const layout: TileLayout = base ? { ...structuredClone(base.layout), desktop: cell, tablet: undefined, mobile: undefined } : defaultTile(cell)
  // En tablet o móvil personalizados, la posición nueva entra abajo de todo.
  for (const bp of ['tablet', 'mobile'] as const) {
    if (grid.config[bp] !== 'personalizado') continue
    const bottom = grid.slots.reduce((m, s) => Math.max(m, (s.layout[bp]?.y ?? 0) + (s.layout[bp]?.h ?? 0)), 0)
    layout[bp] = { x: 0, y: bottom, w: 12, h: Math.min(GRID_MAX_ROWS, cell.h) }
  }
  const content = base && copyContent ? (({ id: _id, layout: _l, noteId: _n, ...rest }) => structuredClone(rest))(base) : {}
  return { ...grid, slots: [...grid.slots, { ...content, id: nextSlotId(grid.slots), layout }], config: { ...grid.config, preset: 'personalizado' } }
}

export function removeSlot(grid: ModuleGrid, id: string): ModuleGrid {
  if (grid.slots.length <= SLOT_RANGE[0]) return grid
  return { ...grid, slots: grid.slots.filter((s) => s.id !== id), config: { ...grid.config, preset: 'personalizado' } }
}

/**
 * Cambia la cantidad de posiciones (cuando se cambia la cantidad de noticias del módulo). Con una
 * plantilla elegida se vuelve a aplicar; si no, se agregan en lugares libres o se quitan las últimas.
 */
export function resizeSlots(grid: ModuleGrid, n: number): ModuleGrid {
  const target = Math.max(SLOT_RANGE[0], Math.min(SLOT_RANGE[1], n))
  if (target === grid.slots.length) return grid
  let next = grid
  if (target < grid.slots.length) {
    const keep = new Set(sortByReadingOrder(slotItems(grid.slots)).slice(0, target).map((i) => i.id))
    next = { ...grid, slots: grid.slots.filter((s) => keep.has(s.id)) }
  } else {
    while (next.slots.length < target) next = addSlot(next, next.slots[next.slots.length - 1])
    next = { ...next, config: { ...next.config, preset: grid.config.preset } }
  }
  return grid.config.preset === 'personalizado' ? { ...next, config: { ...next.config, preset: 'personalizado' } } : applyGridPreset(next, grid.config.preset)
}

/** Reemplaza las celdas de un tamaño de pantalla. En escritorio, además, reordena por lectura. */
export function withSlotCells(grid: ModuleGrid, bp: Breakpoint, cells: Map<string, GridCell>): ModuleGrid {
  const slots = grid.slots.map((s) => {
    const cell = cells.get(s.id)
    return cell ? { ...s, layout: { ...s.layout, [bp]: cell } } : s
  })
  return { ...grid, slots: bp === 'desktop' ? relayout(slots, sortByReadingOrder(slotItems(slots))) : slots, config: { ...grid.config, preset: 'personalizado' } }
}

// ---------------------------------------------------------------------------
// Normalización y validación
// ---------------------------------------------------------------------------

function normalizeCell(v: unknown): GridCell | undefined {
  const c = obj(v)
  const cell = { x: c.x, y: c.y, w: c.w, h: c.h } as GridCell
  return isValidCell(cell) ? cell : undefined
}

function normalizeTile(raw: unknown): TileLayout {
  const r = obj(raw)
  const desktop = normalizeCell(r.desktop) ?? { x: 0, y: 0, w: 0, h: 0 } // inválida: ensureGridItems la reubica
  const show = obj(r.show)
  const b = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
  const tile: TileLayout = {
    desktop,
    variant: (Object.keys(TILE_VARIANTS) as TileVariant[]).includes(r.variant as TileVariant) ? (r.variant as TileVariant) : 'imagen-arriba',
    aspect: (Object.keys(TILE_ASPECTS) as TileAspect[]).includes(r.aspect as TileAspect) ? (r.aspect as TileAspect) : 'libre',
    show: { image: b(show.image, true), title: b(show.title, true), copete: b(show.copete, false), section: b(show.section, true) },
  }
  if (!tile.show.image && !tile.show.title) tile.show.title = true
  const tablet = normalizeCell(r.tablet)
  const mobile = normalizeCell(r.mobile)
  if (tablet) tile.tablet = tablet
  if (mobile) tile.mobile = mobile
  return tile
}

export const SLOT_LIMITS = { alt: 150, caption: 200, title: 120, html: 20_000 } as const
const KINDS: SlotKind[] = ['noticia', 'imagen', 'video', 'html']
const YT_ID = /^[A-Za-z0-9_-]{11}$/
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export const emptySlotImage = (): SlotImage => ({ src: '', alt: '', caption: '', link: normalizeLinkData(null) })
export const emptySlotVideo = (): SlotVideo => ({ youtubeId: '', title: '', caption: '' })
export const emptySlotHtml = (): SlotHtml => ({ title: '', code: '' })

/** Contenido guardado de una posición. Lo que no sirve queda vacío (y la validación lo marca). */
function normalizeContent(x: Raw): Pick<ModuleSlot, 'kind' | 'image' | 'video' | 'html'> {
  const out: Pick<ModuleSlot, 'kind' | 'image' | 'video' | 'html'> = {}
  if (KINDS.includes(x.kind as SlotKind) && x.kind !== 'noticia') out.kind = x.kind as SlotKind
  if (x.image !== undefined) {
    const i = obj(x.image)
    const link = normalizeLinkData(i.link)
    // Solo página o URL externa: un destino de sección quedaría fuera de las referencias de Categorías.
    out.image = { src: sanitizeStoredImage(i.src), alt: text(i.alt, SLOT_LIMITS.alt), caption: text(i.caption, SLOT_LIMITS.caption), link: link.kind === 'seccion' ? { ...link, kind: 'ninguno' } : link }
  }
  if (x.video !== undefined) {
    const v = obj(x.video)
    const start = typeof v.start === 'number' && Number.isInteger(v.start) && v.start > 0 ? v.start : undefined
    out.video = { youtubeId: typeof v.youtubeId === 'string' && YT_ID.test(v.youtubeId) ? v.youtubeId : '', ...(start ? { start } : {}), title: text(v.title, SLOT_LIMITS.title), caption: text(v.caption, SLOT_LIMITS.caption) }
  }
  if (x.html !== undefined) {
    const h = obj(x.html)
    // El código se guarda tal cual (texto): nunca se interpreta en el panel.
    out.html = { title: text(h.title, SLOT_LIMITS.title), code: typeof h.code === 'string' ? h.code.slice(0, SLOT_LIMITS.html) : '' }
  }
  return out
}

function normalizeConfig(raw: unknown): BlockLayoutConfig {
  const r = obj(raw)
  const presets = Object.keys(LAYOUT_PRESETS) as LayoutPresetId[]
  const modes = Object.keys(RESPONSIVE_MODES) as ResponsiveMode[]
  return {
    preset: r.preset === 'personalizado' || presets.includes(r.preset as LayoutPresetId) ? (r.preset as LayoutPresetId | 'personalizado') : 'personalizado',
    initialPreset: presets.includes(r.initialPreset as LayoutPresetId) ? (r.initialPreset as LayoutPresetId) : DEFAULT_GRID_PRESET,
    tablet: modes.includes(r.tablet as ResponsiveMode) ? (r.tablet as ResponsiveMode) : 'igual',
    mobile: modes.includes(r.mobile as ResponsiveMode) ? (r.mobile as ResponsiveMode) : 'apilado',
  }
}

/**
 * Grilla guardada o alterada: ids únicos, celdas dentro de las 12 columnas y sin solaparse (las que no
 * sirven se reubican en el primer lugar libre), notas fijas sin repetir y diseño normalizado.
 * Devuelve undefined si no hay ninguna posición utilizable.
 */
export function normalizeGrid(raw: unknown): ModuleGrid | undefined {
  const r = obj(raw)
  if (!Array.isArray(r.slots)) return undefined
  const ids = new Set<string>()
  const fixed = new Set<string>()
  const items: PortadaItem[] = []
  const contents = new Map<string, Pick<ModuleSlot, 'kind' | 'image' | 'video' | 'html' | 'titleSize'>>()
  for (const s of r.slots.slice(0, SLOT_RANGE[1])) {
    const x = obj(s)
    if (typeof x.id !== 'string' || !ID.test(x.id) || ids.has(x.id)) continue
    ids.add(x.id)
    const content = normalizeContent(x)
    const news = !content.kind
    const noteId = news && typeof x.noteId === 'string' && ID.test(x.noteId) && !fixed.has(x.noteId) ? x.noteId : ''
    if (noteId) fixed.add(noteId)
    items.push({ id: x.id, layout: normalizeTile(x.layout), noteId })
    contents.set(x.id, news && isPromoTitleSize(x.titleSize) ? { ...content, titleSize: x.titleSize } : content)
  }
  if (items.length === 0) return undefined
  // ensureGridItems reubica las celdas inválidas o superpuestas sin tocar las que sirven.
  const ready = ensureGridItems(items.map((i) => (isValidCell(i.layout!.desktop) ? i : { ...i, layout: { ...i.layout!, desktop: undefined as unknown as GridCell } })))
  const slots = itemsToSlots(sortByReadingOrder(ready)).map((sl) => ({ ...sl, ...contents.get(sl.id) }))
  return { slots, config: normalizeConfig(r.config), design: normalizeBlockDesign(r.design) }
}

/** Motivo por el que la grilla no se puede guardar, o null. */
export function validateGrid(grid: ModuleGrid, links?: LinkContext): string | null {
  if (grid.slots.length < SLOT_RANGE[0] || grid.slots.length > SLOT_RANGE[1]) return `La grilla admite entre ${SLOT_RANGE[0]} y ${SLOT_RANGE[1]} posiciones.`
  const error = validateBlockItems(slotItems(grid.slots), SLOT_RANGE[1])
  if (error) return error.replace('noticias superpuestas', 'posiciones superpuestas')
  const fixed = grid.slots.filter(isNewsSlot).map((s) => s.noteId).filter(Boolean)
  if (new Set(fixed).size !== fixed.length) return 'Una nota está fija en dos posiciones.'
  for (const [i, s] of grid.slots.entries()) {
    const problem = slotProblem(s, links)
    if (problem) return `Posición ${i + 1}: ${problem}`
  }
  return null
}

/** Qué le falta al contenido de una posición, o null. `links`: páginas para validar enlaces internos. */
export function slotProblem(s: ModuleSlot, links?: LinkContext): string | null {
  const kind = s.kind ?? 'noticia'
  if (kind === 'imagen') {
    if (!s.image?.src) return 'elegí la imagen.'
    if (!s.image.alt.trim()) return 'escribí el texto alternativo de la imagen.'
    const link = s.image.link
    if (link.kind !== 'ninguno' && links) return linkError(link, links)
    if (link.kind === 'externo' && !safeExternalUrl(link.url)) return 'el enlace no es una dirección http o https válida.'
    if (link.kind === 'pagina' && !link.pageId) return 'elegí la página de destino del enlace.'
  }
  if (kind === 'video' && !s.video?.youtubeId) return 'pegá el enlace de un video de YouTube.'
  if (kind === 'html') {
    if (!s.html?.code.trim()) return 'falta el código HTML.'
    if (!s.html.title.trim()) return 'describí el contenido HTML (se usa como título accesible).'
  }
  return null
}

/** Firma del HTML de la grilla (qué posiciones tienen HTML y con qué código): cambiarla requiere `modulos.codigo`. */
export function htmlSignature(grid: ModuleGrid | undefined): string {
  return JSON.stringify((grid?.slots ?? []).filter((s) => s.kind === 'html').map((s) => [s.id, s.html?.code ?? '']))
}

// ---------------------------------------------------------------------------
// Dibujo
// ---------------------------------------------------------------------------

const ORDER: Breakpoint[] = ['mobile', 'tablet', 'desktop']

/**
 * Con qué tamaño se dibuja la grilla en un lugar: el más angosto entre la pantalla y el ancho de la
 * región o columna (8 o más columnas = escritorio, 6 o 7 = tablet, menos = móvil).
 */
export function gridBreakpoint(ctx: RenderContext): Breakpoint {
  const bySpan: Breakpoint = ctx.span >= 8 ? 'desktop' : ctx.span >= 6 ? 'tablet' : 'mobile'
  return ORDER[Math.min(ORDER.indexOf(ctx.breakpoint), ORDER.indexOf(bySpan))]
}

export interface FilledGrid {
  /** Posiciones con noticia, en el orden de las posiciones (listas para `BlockGridView`). */
  items: ResolvedItem[]
  /** Noticia de cada posición (las vacías no figuran). */
  bySlot: Map<string, ResolvedItem>
}

/**
 * Llena las posiciones: primero las notas fijas (si existen y, en el sitio, están publicadas); el
 * resto, con la selección del módulo en orden de lectura. Nunca repite una nota.
 */
export function fillSlots(slots: ModuleSlot[], notes: Note[], selection: Parameters<typeof selectNotes>[1], opts: { pinned?: string[]; context?: SelectionContext; site?: boolean; now?: number } = {}): FilledGrid {
  const now = opts.now ?? Date.now()
  const byId = new Map(notes.map((n) => [n.id, n]))
  const exclude = new Set(opts.context?.excludeNoteIds ?? [])
  const bySlot = new Map<string, ResolvedItem>()
  const used = new Set<string>()
  const item = (s: ModuleSlot, note: Note, pinned: boolean): ResolvedItem => ({ item: { id: s.id, layout: s.layout, noteId: note.id, ...(s.titleSize ? { titleSize: s.titleSize } : {}) }, note, pinned })
  const news = slots.filter(isNewsSlot)
  for (const s of news) {
    const note = s.noteId ? byId.get(s.noteId) : undefined
    if (!note || exclude.has(note.id) || used.has(note.id) || (opts.site && !isLive(note, now))) continue
    used.add(note.id)
    bySlot.set(s.id, item(s, note, true))
  }
  const free = news.filter((s) => !bySlot.has(s.id))
  if (free.length) {
    const result = selectNotes(notes, { ...selection, limit: free.length }, { pinned: opts.pinned, context: { ...opts.context, excludeNoteIds: [...exclude, ...used] }, now, liveOnlyPinned: opts.site })
    result.items.forEach(({ note, pinned }, i) => bySlot.set(free[i].id, item(free[i], note, Boolean(pinned))))
  }
  return { items: news.flatMap((s) => bySlot.get(s.id) ?? []), bySlot }
}
