// Motor de selección de contenidos (ADR 0009). Funciones puras, sin React: deciden QUÉ noticias
// muestra un bloque. Lo usan los objetos de Portada (listas, destacados, carruseles, grillas), y los
// bloques insertados dentro de una nota. Cómo se presentan las noticias es responsabilidad de cada bloque.
import { isLive } from './selectors'
import type { Note } from './types'

/**
 * - manual: exactamente las noticias elegidas, en su orden.
 * - automatico: las que cumplen los filtros.
 * - mixto: primero las fijadas a mano (en su orden) y después las automáticas hasta el límite.
 */
export type SelectionMode = 'manual' | 'automatico' | 'mixto'

/**
 * Orden de los resultados automáticos. Las noticias fijadas (manual y mixto) conservan el orden
 * editorial. No hay “prioridad editorial”: el modelo de noticias no tiene ese dato.
 */
export type SelectionOrder = 'publicacion-desc' | 'publicacion-asc' | 'actualizacion-desc'

/** Valor especial: “la del contexto” (la sección de la página, o la sección/autor/tags de la nota). */
export const CONTEXT_VALUE = '@contexto'

export interface FilterSet {
  authors: string[]
  sections: string[]
  tags: string[]
}

export interface SelectionConfig {
  mode: SelectionMode
  /** Vacío en un criterio = ese criterio no restringe. */
  include: FilterSet
  /** Las exclusiones tienen prioridad sobre las inclusiones. */
  exclude: FilterSet
  /**
   * Tags incluidos: 'any' = basta con uno de los tags; 'all' = tiene que tener todos.
   * Autor y sección son únicos por noticia: con varios valores, siempre es “alguno”.
   */
  tagsMatch: 'any' | 'all'
  order: SelectionOrder
  /** Cantidad máxima de noticias del bloque (todos los modos). */
  limit: number
  /** Saltea las primeras N noticias automáticas (p. ej. para no repetir la apertura). */
  offset: number
  /**
   * Modo mixto: si es true, las noticias fijadas se muestran aunque cumplan una exclusión
   * (excepción editorial explícita). Por defecto las exclusiones también se les aplican.
   */
  pinnedIgnoreExclusions: boolean
  /**
   * Si los filtros no alcanzan para llegar al límite, completar con las últimas publicadas
   * (respetando las exclusiones). Por defecto no: el bloque muestra solo lo que cumple.
   */
  fillWithLatest: boolean
}

/** Datos del lugar donde se muestra el bloque, para resolver CONTEXT_VALUE. */
export interface SelectionContext {
  /** Id de la categoría del lugar (la de la página o la de la nota). */
  categoryId?: string
  /** Id del usuario que firma la nota (ADR 0017). */
  author?: string
  /** Ids de los tags de la nota. */
  tagIds?: string[]
  /** Noticias que nunca se muestran (p. ej. la propia nota en “relacionadas”). */
  excludeNoteIds?: string[]
}

export const LIMIT_RANGE = [1, 20] as const
export const OFFSET_RANGE = [0, 99] as const

export function emptyFilters(): FilterSet {
  return { authors: [], sections: [], tags: [] }
}

export function defaultSelection(mode: SelectionMode = 'automatico', limit = 5): SelectionConfig {
  return { mode, include: emptyFilters(), exclude: emptyFilters(), tagsMatch: 'any', order: 'publicacion-desc', limit, offset: 0, pinnedIgnoreExclusions: false, fillWithLatest: false }
}

// ---------------------------------------------------------------------------
// Normalización
// ---------------------------------------------------------------------------

type Raw = Record<string, unknown>
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {})
const list = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()))].slice(0, 50) : [])
const int = (v: unknown, fallback: number, [min, max]: readonly [number, number]) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(max, Math.max(min, v))) : fallback)

function normalizeFilters(v: unknown): FilterSet {
  const r = obj(v)
  return { authors: list(r.authors), sections: list(r.sections), tags: list(r.tags) }
}

/** Completa una configuración guardada (o vieja) con valores predeterminados. */
export function normalizeSelection(raw: unknown, fallback: SelectionConfig = defaultSelection()): SelectionConfig {
  const r = obj(raw)
  return {
    mode: (['manual', 'automatico', 'mixto'] as const).includes(r.mode as SelectionMode) ? (r.mode as SelectionMode) : fallback.mode,
    include: r.include === undefined ? fallback.include : normalizeFilters(r.include),
    exclude: r.exclude === undefined ? fallback.exclude : normalizeFilters(r.exclude),
    tagsMatch: r.tagsMatch === 'all' ? 'all' : r.tagsMatch === 'any' ? 'any' : fallback.tagsMatch,
    order: (['publicacion-desc', 'publicacion-asc', 'actualizacion-desc'] as const).includes(r.order as SelectionOrder) ? (r.order as SelectionOrder) : fallback.order,
    limit: int(r.limit, fallback.limit, LIMIT_RANGE),
    offset: int(r.offset, fallback.offset, OFFSET_RANGE),
    pinnedIgnoreExclusions: typeof r.pinnedIgnoreExclusions === 'boolean' ? r.pinnedIgnoreExclusions : fallback.pinnedIgnoreExclusions,
    fillWithLatest: typeof r.fillWithLatest === 'boolean' ? r.fillWithLatest : fallback.fillWithLatest,
  }
}

// ---------------------------------------------------------------------------
// Filtros
// ---------------------------------------------------------------------------

const norm = (s: string) => s.trim().toLocaleLowerCase('es')

/** Reemplaza CONTEXT_VALUE por el valor del contexto (si no hay contexto, el valor se descarta). */
function resolveValues(values: string[], fromContext: string[] | undefined): string[] {
  return [...new Set(values.flatMap((v) => (v === CONTEXT_VALUE ? (fromContext ?? []) : [v])).map(norm))]
}

interface ResolvedFilters {
  authors: string[]
  sections: string[]
  tags: string[]
  /** Un criterio que pedía el contexto pero el contexto no lo tiene: no hay coincidencias posibles. */
  impossible: boolean
}

function resolveFilters(f: FilterSet, ctx: SelectionContext, isInclude: boolean): ResolvedFilters {
  const authors = resolveValues(f.authors, ctx.author ? [ctx.author] : undefined)
  const sections = resolveValues(f.sections, ctx.categoryId ? [ctx.categoryId] : undefined)
  const tags = resolveValues(f.tags, ctx.tagIds)
  // Si una inclusión solo tenía “la del contexto” y el contexto no la tiene, no se incluye nada
  // (no se amplía en silencio a “todas”).
  const lost = (orig: string[], res: string[]) => orig.length > 0 && res.length === 0
  const impossible = isInclude && (lost(f.authors, authors) || lost(f.sections, sections) || lost(f.tags, tags))
  return { authors, sections, tags, impossible }
}

/**
 * Autores por id (ADR 0017). Las selecciones guardadas antes de que los autores fueran usuarios tienen
 * el nombre: también se acepta (sin distinguir mayúsculas).
 */
function isAuthor(n: Note, values: string[]): boolean {
  return (Boolean(n.authorId) && values.includes(norm(n.authorId))) || (Boolean(n.author) && values.includes(norm(n.author ?? '')))
}

function matchesInclude(n: Note, inc: ResolvedFilters, tagsMatch: 'any' | 'all'): boolean {
  if (inc.impossible) return false
  if (inc.authors.length && !isAuthor(n, inc.authors)) return false
  // Secciones (categorías), tags y autores se comparan por id (ADR 0012 y 0017).
  if (inc.sections.length && !inc.sections.includes(norm(n.categoryId ?? ''))) return false
  if (inc.tags.length) {
    const tags = new Set((n.tagIds ?? []).map(norm))
    if (tagsMatch === 'all' ? !inc.tags.every((t) => tags.has(t)) : !inc.tags.some((t) => tags.has(t))) return false
  }
  return true
}

/** Motivo por el que una noticia queda excluida, o null. */
function exclusionReason(n: Note, exc: ResolvedFilters): string | null {
  if (exc.authors.length && isAuthor(n, exc.authors)) return `autor excluido (${n.author})`
  if (exc.sections.includes(norm(n.categoryId ?? ''))) return `sección excluida (${n.section || 'sin nombre'})`
  const ids = n.tagIds ?? []
  const i = ids.findIndex((t) => exc.tags.includes(norm(t)))
  if (i < 0) return null
  // Los nombres van en el mismo orden que los ids (si alguno ya no existe, no se puede emparejar).
  const name = n.tags?.length === ids.length ? n.tags[i] : ''
  return `tag excluido${name ? ` (${name})` : ''}`
}

function timeOf(n: Note, key: 'date' | 'updatedAt'): number {
  const t = Date.parse(n[key] ?? '')
  return Number.isNaN(t) ? 0 : t
}

const SORTERS: Record<SelectionOrder, (a: Note, b: Note) => number> = {
  'publicacion-desc': (a, b) => timeOf(b, 'date') - timeOf(a, 'date'),
  'publicacion-asc': (a, b) => timeOf(a, 'date') - timeOf(b, 'date'),
  'actualizacion-desc': (a, b) => timeOf(b, 'updatedAt') - timeOf(a, 'updatedAt'),
}

// ---------------------------------------------------------------------------
// Selección
// ---------------------------------------------------------------------------

export interface SelectedNote {
  note: Note
  /** true si la eligió el editor (manual o fijada en mixto). */
  pinned: boolean
  /** true si no cumple los filtros y se agregó para completar (fillWithLatest). */
  filler?: boolean
}

export interface SelectionResult {
  items: SelectedNote[]
  /** Fijadas que no se muestran y por qué (no existe, excluida, repetida, sobra del límite). */
  skipped: Array<{ noteId: string; reason: string }>
  /** Cuántas noticias automáticas cumplían los filtros (antes del límite). */
  available: number
}

export interface SelectOptions {
  /** Noticias elegidas a mano, en orden (manual y mixto). */
  pinned?: string[]
  context?: SelectionContext
  now?: number
  /** Solo las publicadas también en las fijadas (vista del sitio). En el editor se muestran todas. */
  liveOnlyPinned?: boolean
}

/**
 * Elige las noticias de un bloque. Nunca modifica las noticias; no repite ninguna; respeta el límite;
 * las automáticas son solo las publicadas (o programadas cuya fecha ya llegó).
 */
export function selectNotes(notes: Note[], config: SelectionConfig, opts: SelectOptions = {}): SelectionResult {
  const ctx = opts.context ?? {}
  const now = opts.now ?? Date.now()
  const byId = new Map(notes.map((n) => [n.id, n]))
  const never = new Set(ctx.excludeNoteIds ?? [])
  const exc = resolveFilters(config.exclude, ctx, false)
  const skipped: SelectionResult['skipped'] = []
  const items: SelectedNote[] = []
  const used = new Set<string>()
  const limit = Math.max(0, config.limit)

  if (config.mode !== 'automatico') {
    for (const id of opts.pinned ?? []) {
      const note = byId.get(id)
      if (!note) {
        skipped.push({ noteId: id, reason: 'la noticia ya no existe' })
        continue
      }
      if (used.has(id)) {
        skipped.push({ noteId: id, reason: 'repetida' })
        continue
      }
      if (never.has(id)) {
        skipped.push({ noteId: id, reason: 'es la nota actual' })
        continue
      }
      if (opts.liveOnlyPinned && !isLive(note, now)) {
        skipped.push({ noteId: id, reason: 'no está publicada' })
        continue
      }
      // Manual: lo elegido manda. Mixto: las exclusiones también se aplican, salvo excepción editorial.
      const excluded = config.mode === 'mixto' && !config.pinnedIgnoreExclusions ? exclusionReason(note, exc) : null
      if (excluded) {
        skipped.push({ noteId: id, reason: excluded })
        continue
      }
      if (items.length >= limit) {
        skipped.push({ noteId: id, reason: 'supera el límite del bloque' })
        continue
      }
      used.add(id)
      items.push({ note, pinned: true })
    }
  }

  let available = 0
  if (config.mode !== 'manual') {
    const inc = resolveFilters(config.include, ctx, true)
    const candidates = notes
      .filter((n) => isLive(n, now) && !used.has(n.id) && !never.has(n.id) && matchesInclude(n, inc, config.tagsMatch) && !exclusionReason(n, exc))
      .sort(SORTERS[config.order])
      .slice(config.offset)
    available = candidates.length
    for (const note of candidates) {
      if (items.length >= limit) break
      used.add(note.id)
      items.push({ note, pinned: false })
    }
    // Completar: si los filtros no alcanzan, las últimas publicadas (las exclusiones siguen ganando).
    if (config.fillWithLatest && items.length < limit) {
      const fillers = notes.filter((n) => isLive(n, now) && !used.has(n.id) && !never.has(n.id) && !exclusionReason(n, exc)).sort(SORTERS[config.order])
      for (const note of fillers) {
        if (items.length >= limit) break
        used.add(note.id)
        items.push({ note, pinned: false, filler: true })
      }
    }
  }
  return { items, skipped, available }
}

/** Resumen legible de una configuración (para listados y tarjetas). */
/** Nombre para mostrar de un valor de filtro (categorías y tags se guardan por id). */
export type FilterLabel = (kind: keyof FilterSet, value: string) => string

export function describeSelection(c: SelectionConfig, labelOf: FilterLabel = (_k, v) => v): string {
  const modo = { manual: 'Manual', automatico: 'Automática', mixto: 'Mixta' }[c.mode]
  if (c.mode === 'manual') return `${modo} · hasta ${c.limit}`
  const label = (kind: keyof FilterSet) => (v: string) => (v === CONTEXT_VALUE ? 'la del contexto' : labelOf(kind, v))
  const parts: string[] = []
  if (c.include.sections.length) parts.push(c.include.sections.map(label('sections')).join(' o '))
  if (c.include.authors.length) parts.push(`de ${c.include.authors.map(label('authors')).join(' o ')}`)
  if (c.include.tags.length) parts.push(`tags ${c.include.tags.map(label('tags')).join(c.tagsMatch === 'all' ? ' y ' : ' o ')}`)
  const excl = c.exclude.authors.length + c.exclude.sections.length + c.exclude.tags.length
  return `${modo} · ${parts.length ? parts.join(' · ') : 'todas las secciones'}${excl ? ` · ${excl} exclusión${excl === 1 ? '' : 'es'}` : ''}${c.offset ? ` · desde ${c.offset}` : ''} · ${c.limit} notas${c.fillWithLatest ? ' · completa con últimas' : ''}`
}

export interface FilterOption {
  value: string
  label: string
  /** Inactiva: se puede seguir usando en un filtro, pero se marca. */
  inactive?: boolean
}

export interface SelectionOptions {
  authors: FilterOption[]
  sections: FilterOption[]
  tags: FilterOption[]
}

/** Valores para los filtros: autores (de Usuarios), categorías en orden de árbol y tags (de Taxonomía). */
export function selectionOptions(
  users: Array<{ id: string; name: string; active: boolean }>,
  taxonomy: { categories: Array<{ id: string; label: string; active: boolean }>; tags: Array<{ id: string; name: string; active: boolean }> },
): SelectionOptions {
  return {
    authors: [...users].sort((a, b) => a.name.localeCompare(b.name, 'es')).map((u) => ({ value: u.id, label: u.name, inactive: !u.active })),
    sections: taxonomy.categories.map((c) => ({ value: c.id, label: c.label, inactive: !c.active })),
    tags: [...taxonomy.tags].sort((a, b) => a.name.localeCompare(b.name, 'es')).map((t) => ({ value: t.id, label: t.name, inactive: !t.active })),
  }
}

/** Etiquetas de los filtros con la taxonomía (para describeSelection). */
export function filterLabeler(options: SelectionOptions): FilterLabel {
  const maps = { authors: new Map(options.authors.map((o) => [o.value, o.label])), sections: new Map(options.sections.map((o) => [o.value, o.label])), tags: new Map(options.tags.map((o) => [o.value, o.label])) }
  // Autores: las selecciones anteriores a ADR 0017 guardan el nombre (se muestra tal cual).
  return (kind, value) => maps[kind].get(value) ?? (kind === 'authors' && !value.startsWith('usr-') ? value : '(eliminado)')
}
