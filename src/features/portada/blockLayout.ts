// Reglas del layout de los bloques en grilla (12 columnas). Funciones puras, sin React ni
// Gridstack: las usan el reducer (para validar), el editor visual y la vista previa.
// Ver docs/decisions/0004.
import { GRID_COLUMNS, GRID_MAX_ROWS, LAYOUT_PRESETS } from './catalog'
import type { BlockLayoutConfig, Breakpoint, GridCell, LayoutPresetId, Page, PortadaItem, TileLayout } from './types'

export const DEFAULT_BLOCK_CONFIG: BlockLayoutConfig = { preset: 'tres', initialPreset: 'tres', tablet: 'igual', mobile: 'apilado' }

/** Tamaño con que entra una noticia agregada a un bloque (cuatro columnas). */
const NEW_TILE = { w: 4, h: 4 }

export function getBlockConfig(page: Page, objectId: string): BlockLayoutConfig {
  return page.blockLayouts?.[objectId] ?? DEFAULT_BLOCK_CONFIG
}

// ---------------------------------------------------------------------------
// Celdas
// ---------------------------------------------------------------------------

export function collides(a: GridCell, b: GridCell): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/** Celda con enteros, dentro de las 12 columnas y con alto entre 1 y el máximo. */
export function isValidCell(c: GridCell | undefined): c is GridCell {
  return Boolean(
    c &&
      [c.x, c.y, c.w, c.h].every(Number.isInteger) &&
      c.x >= 0 &&
      c.y >= 0 &&
      c.w >= 1 &&
      c.h >= 1 &&
      c.h <= GRID_MAX_ROWS &&
      c.x + c.w <= GRID_COLUMNS,
  )
}

export type CellEntry = [id: string, cell: GridCell]

const byReadingOrder = ([, a]: CellEntry, [, b]: CellEntry) => a.y - b.y || a.x - b.x

/** Devuelve un mensaje si las celdas no son una distribución válida (faltan, salen de las 12 columnas o se solapan). */
export function validateCells(entries: Array<[string, GridCell | undefined]>): string | null {
  for (const [, cell] of entries) {
    if (!cell) return 'Falta la posición de una noticia.'
    if (!isValidCell(cell)) return 'Hay una noticia fuera de las 12 columnas o con un tamaño no válido.'
  }
  const list = entries as CellEntry[]
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      if (collides(list[i][1], list[j][1])) return 'Hay noticias superpuestas.'
    }
  }
  return null
}

/** Sube cada celda hasta donde pueda sin solaparse (como Gridstack con `float: false`). */
export function compactCells(entries: CellEntry[]): CellEntry[] {
  const placed: CellEntry[] = []
  for (const [id, cell] of [...entries].sort(byReadingOrder)) {
    const c = { ...cell }
    while (c.y > 0 && !placed.some(([, p]) => collides(p, { ...c, y: c.y - 1 }))) c.y -= 1
    placed.push([id, c])
  }
  return placed
}

/**
 * Ubica `fixedId` en su celda y baja las demás que choquen con ella (en orden de lectura).
 * Después compacta. Así un cambio de ancho, alto o posición nunca deja solapamientos.
 */
export function resolveCollisions(entries: CellEntry[], fixedId?: string): CellEntry[] {
  const clamp = (c: GridCell): GridCell => {
    const w = Math.min(GRID_COLUMNS, Math.max(1, Math.round(c.w)))
    return { w, h: Math.min(GRID_MAX_ROWS, Math.max(1, Math.round(c.h))), x: Math.min(GRID_COLUMNS - w, Math.max(0, Math.round(c.x))), y: Math.max(0, Math.round(c.y)) }
  }
  const fixed = entries.find(([id]) => id === fixedId)
  const placed: CellEntry[] = fixed ? [[fixed[0], clamp(fixed[1])]] : []
  for (const [id, cell] of [...entries].sort(byReadingOrder)) {
    if (id === fixedId) continue
    const c = clamp(cell)
    while (placed.some(([, p]) => collides(p, c))) c.y += 1
    placed.push([id, c])
  }
  // La celda fija mantiene su fila; el resto se compacta alrededor.
  const compacted = compactCells(placed.filter(([id]) => id !== fixedId).concat(fixed ? [placed[0]] : []))
  return compacted
}

/** Primera posición libre (de arriba hacia abajo, de izquierda a derecha) para una celda de w × h. */
export function findFreeSpot(cells: GridCell[], w: number, h: number): GridCell {
  const width = Math.min(GRID_COLUMNS, Math.max(1, w))
  for (let y = 0; ; y++) {
    for (let x = 0; x + width <= GRID_COLUMNS; x++) {
      const c = { x, y, w: width, h }
      if (!cells.some((o) => collides(o, c))) return c
    }
  }
}

/** Filas (en unidades de alto) agrupadas por columnas ocupadas, para indicar huecos. */
export function rowUsage(cells: GridCell[]): Array<{ from: number; to: number; used: number }> {
  const bottom = cells.reduce((m, c) => Math.max(m, c.y + c.h), 0)
  const out: Array<{ from: number; to: number; used: number }> = []
  for (let row = 0; row < bottom; row++) {
    const used = cells.filter((c) => c.y <= row && row < c.y + c.h).reduce((s, c) => s + c.w, 0)
    const last = out[out.length - 1]
    if (last && last.used === used && last.to === row - 1) last.to = row
    else out.push({ from: row, to: row, used })
  }
  return out
}

// ---------------------------------------------------------------------------
// Elementos (PortadaItem con layout)
// ---------------------------------------------------------------------------

export function defaultTile(cell: GridCell): TileLayout {
  return {
    desktop: cell,
    variant: cell.w >= 6 && cell.h >= 4 ? 'superpuesta' : 'imagen-arriba',
    aspect: 'libre',
    show: { image: true, title: true, copete: cell.w >= 6, section: true },
  }
}

/** Id de elemento para una noticia, único dentro del bloque. */
export function elementIdFor(items: PortadaItem[], noteId: string): string {
  const taken = new Set(items.map((i) => i.id))
  let id = `el-${noteId}`
  let n = 2
  while (taken.has(id)) id = `el-${noteId}-${n++}`
  return id
}

/** Da id y celda a los elementos que no los tienen (por ejemplo, al convertir un objeto en grilla). */
export function ensureGridItems(items: PortadaItem[]): PortadaItem[] {
  if (items.every((i) => i.id && i.layout && isValidCell(i.layout.desktop))) return items
  const out: PortadaItem[] = []
  for (const item of items) {
    const id = item.id ?? elementIdFor([...items, ...out], item.noteId)
    const cells = out.map((o) => o.layout!.desktop)
    const wanted = item.layout?.desktop
    const valid = isValidCell(wanted) && !cells.some((c) => collides(c, wanted))
    const cell = valid ? wanted : findFreeSpot(cells, wanted?.w ?? NEW_TILE.w, Math.min(GRID_MAX_ROWS, Math.max(1, wanted?.h ?? NEW_TILE.h)))
    out.push({ ...item, id, layout: item.layout ? { ...item.layout, desktop: cell } : defaultTile(cell) })
  }
  return out
}

/** Agrega una noticia al final del bloque, en el primer lugar libre. */
export function appendGridItem(items: PortadaItem[], noteId: string, base?: PortadaItem): PortadaItem[] {
  const current = ensureGridItems(items)
  const cells = current.map((i) => i.layout!.desktop)
  const w = base?.layout?.desktop.w ?? NEW_TILE.w
  const h = base?.layout?.desktop.h ?? NEW_TILE.h
  const cell = findFreeSpot(cells, w, h)
  const { id: _id, layout: _layout, ...rest } = base ?? { noteId }
  const layout: TileLayout = base?.layout ? { ...structuredClone(base.layout), desktop: cell, tablet: undefined, mobile: undefined } : defaultTile(cell)
  return [...current, { ...rest, noteId, id: elementIdFor(current, noteId), layout }]
}

/** Ordena los elementos según su posición en escritorio (el orden guardado es el de lectura). */
export function sortByReadingOrder(items: PortadaItem[]): PortadaItem[] {
  return [...items].sort((a, b) => {
    const ca = a.layout?.desktop
    const cb = b.layout?.desktop
    if (!ca || !cb) return 0
    return ca.y - cb.y || ca.x - cb.x
  })
}

/** Reemplaza las celdas de un tamaño de pantalla. En escritorio, además, reordena por lectura. */
export function withCells(items: PortadaItem[], bp: Breakpoint, cells: Map<string, GridCell>): PortadaItem[] {
  const next = items.map((i) => {
    const cell = i.id ? cells.get(i.id) : undefined
    return cell && i.layout ? { ...i, layout: { ...i.layout, [bp]: cell } } : i
  })
  return bp === 'desktop' ? sortByReadingOrder(next) : next
}

/** Celdas de una plantilla para n noticias: si sobran noticias, la plantilla se repite en filas nuevas. */
export function presetCells(presetId: LayoutPresetId, n: number): GridCell[] {
  const { widths, height } = LAYOUT_PRESETS[presetId]
  const cells: GridCell[] = []
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / widths.length)
    const col = i % widths.length
    const x = widths.slice(0, col).reduce((s, w) => s + w, 0)
    cells.push({ x, y: row * height, w: widths[col], h: height })
  }
  return cells
}

/** Aplica una plantilla a los elementos (en su orden actual). Reinicia tablet y móvil personalizados. */
export function applyPreset(items: PortadaItem[], presetId: LayoutPresetId): PortadaItem[] {
  const ready = ensureGridItems(items)
  const cells = presetCells(presetId, ready.length)
  return ready.map((item, i) => {
    const tile = defaultTile(cells[i])
    return { ...item, layout: { ...tile, desktop: cells[i] } }
  })
}

/** Celdas apiladas: una noticia por fila, a todo el ancho. */
export function stackedCells(items: PortadaItem[]): Map<string, GridCell> {
  const map = new Map<string, GridCell>()
  let y = 0
  for (const item of sortByReadingOrder(items)) {
    const h = Math.min(GRID_MAX_ROWS, Math.max(3, item.layout?.desktop.h ?? 4))
    map.set(item.id ?? item.noteId, { x: 0, y, w: GRID_COLUMNS, h })
    y += h
  }
  return map
}

export interface EffectiveLayout {
  cells: Map<string, GridCell>
  /** De dónde salen las celdas de este tamaño. */
  source: 'desktop' | 'apilado' | 'personalizado'
  /** Motivo si la configuración de este tamaño no era válida y se usó otra. */
  fallback?: string
}

/**
 * Celdas que se muestran en un tamaño de pantalla. Una configuración de tablet o móvil inválida
 * nunca afecta a escritorio: se muestra apilada y se informa el motivo.
 */
export function effectiveLayout(items: PortadaItem[], config: BlockLayoutConfig, bp: Breakpoint): EffectiveLayout {
  const ready = ensureGridItems(items)
  const desktop = new Map(ready.map((i) => [i.id!, i.layout!.desktop]))
  if (bp === 'desktop') {
    const error = validateCells([...desktop])
    return error ? { cells: new Map(resolveCollisions([...desktop] as CellEntry[])), source: 'desktop', fallback: error } : { cells: desktop, source: 'desktop' }
  }
  const mode = config[bp]
  if (mode === 'igual') return effectiveLayout(ready, config, 'desktop')
  if (mode === 'apilado') return { cells: stackedCells(ready), source: 'apilado' }
  const custom: Array<[string, GridCell | undefined]> = ready.map((i) => [i.id!, i.layout![bp]])
  const error = validateCells(custom)
  if (error) return { cells: stackedCells(ready), source: 'apilado', fallback: error }
  return { cells: new Map(custom as CellEntry[]), source: 'personalizado' }
}

/** Valida lo que se guarda: ids únicos, capacidad y distribución de escritorio sin errores. */
export function validateBlockItems(items: PortadaItem[], capacity: number): string | null {
  if (items.length > capacity) return `El bloque admite hasta ${capacity} noticias.`
  const ids = items.map((i) => i.id)
  if (ids.some((id) => !id) || new Set(ids).size !== ids.length) return 'Cada elemento necesita un id único.'
  if (items.some((i) => !i.layout)) return 'Falta el layout de un elemento.'
  return validateCells(items.map((i) => [i.id!, i.layout!.desktop]))
}
