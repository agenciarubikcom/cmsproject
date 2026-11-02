// Grilla Gridstack genérica de 12 columnas: la usan el editor de layout de los bloques en grilla
// (noticias) y el editor de estructura de los templates (regiones).
//
// React es la fuente de verdad (ADR 0002 y 0004): Gridstack solo maneja el gesto de mover o
// redimensionar. Al terminar se leen las celdas y se avisa con `onChange`; quien la usa valida y
// actualiza el estado, y la grilla se vuelve a montar desde ese estado (la key incluye las celdas).
import type { GridStack as GridStackInstance } from 'gridstack'
import 'gridstack/dist/gridstack.min.css'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { GRID_COLUMNS } from './catalog'
import type { GridCell } from './types'

const MARGIN = 6

export interface CanvasItem {
  id: string
  cell: GridCell
  /** Texto para lectores de pantalla (se le agrega el tamaño y la posición). */
  label: string
  /** Ancho mínimo en columnas (por defecto 1). */
  minW?: number
  render: () => ReactNode
}

interface GridCanvasProps {
  items: CanvasItem[]
  selectedId: string | null
  onSelect: (id: string) => void
  onChange: (cells: Map<string, GridCell>) => void
  rowHeight: number
  maxRows: number
  /** Prefijos de data-testid: grilla, elemento e indicador de tamaño. */
  testIds: { grid: string; item: string; badge: string }
  /** Cambiarlo fuerza un montaje nuevo (por ejemplo, si el cambio se rechazó y hay que volver atrás). */
  version?: number
}

export function GridCanvas(props: GridCanvasProps) {
  // Montaje nuevo cada vez que cambian las celdas o los elementos (descarta el estado interno de Gridstack).
  const key = `${props.version ?? 0}|` + props.items.map((i) => `${i.id}:${i.cell.x},${i.cell.y},${i.cell.w},${i.cell.h}:${i.minW ?? 1}`).join('|')
  return <GridCanvasInner key={key} {...props} />
}

function GridCanvasInner({ items, selectedId, onSelect, onChange, rowHeight, maxRows, testIds }: GridCanvasProps) {
  const ref = useRef<HTMLDivElement>(null)
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])
  // Celda en vivo mientras se arrastra o redimensiona (para mostrar ancho y alto).
  const [live, setLive] = useState<{ id: string; cell: GridCell } | null>(null)
  // Dos filas libres debajo del último elemento, para poder arrastrar hacia abajo.
  const minRow = items.reduce((m, i) => Math.max(m, i.cell.y + i.cell.h), 0) + 2

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let active = true
    let grid: GridStackInstance | null = null

    void import('gridstack').then(({ GridStack }) => {
      if (!active) return
      grid = GridStack.init(
        {
          column: GRID_COLUMNS,
          cellHeight: rowHeight,
          margin: MARGIN,
          mode: 'top',
          animate: false,
          minRow,
          acceptWidgets: false,
          alwaysShowResizeHandle: true,
          resizable: { handles: 'e,w,s,se' },
          draggable: { cancel: 'button, input, select, a' },
        },
        el,
      )
      if (!grid) return
      const currentGrid = grid
      const read = () => new Map(currentGrid.engine.nodes.map((n) => [String(n.id), { x: n.x ?? 0, y: n.y ?? 0, w: n.w ?? 1, h: n.h ?? 1 }]))
      const track = (_e: Event, item: HTMLElement) => {
        const n = (item as HTMLElement & { gridstackNode?: { id?: string; x?: number; y?: number; w?: number; h?: number } }).gridstackNode
        if (n?.id) setLive({ id: String(n.id), cell: { x: n.x ?? 0, y: n.y ?? 0, w: n.w ?? 1, h: n.h ?? 1 } })
      }
      currentGrid.on('drag resize', track)
      currentGrid.on('dragstop resizestop', () => setLive(null))
      currentGrid.on('change', () => onChangeRef.current(read()))
    })

    return () => {
      active = false
      grid?.off('drag resize dragstop resizestop change')
      grid?.destroy(false)
    }
  }, [minRow, rowHeight])

  return (
    <div className="relative">
      {/* Guías de las 12 columnas (alineadas con los márgenes de Gridstack). */}
      <div className="pointer-events-none absolute inset-0 grid grid-cols-12" aria-hidden data-testid="column-guides">
        {Array.from({ length: GRID_COLUMNS }, (_, i) => (
          <div key={i} className="h-full rounded-sm bg-primary-soft/70" style={{ margin: `0 ${MARGIN}px` }} />
        ))}
      </div>
      <div ref={ref} className="grid-stack layout-canvas" data-testid={testIds.grid}>
        {items.map((item) => {
          const { id, cell } = item
          const shown = live?.id === id ? live.cell : cell
          const selected = selectedId === id
          return (
            <div
              key={id}
              className="grid-stack-item"
              gs-id={id}
              gs-x={String(cell.x)}
              gs-y={String(cell.y)}
              gs-w={String(cell.w)}
              gs-h={String(cell.h)}
              gs-min-w={String(item.minW ?? 1)}
              gs-max-h={String(maxRows)}
              data-testid={`${testIds.item}${id}`}
            >
              <div
                className={`grid-stack-item-content cursor-move rounded outline-offset-2 ${selected ? 'outline-3 outline-primary' : 'outline-1 outline-line'}`}
                role="button"
                tabIndex={0}
                aria-pressed={selected}
                aria-label={`${item.label}: ${shown.w} de 12 columnas y ${shown.h} ${shown.h === 1 ? 'fila' : 'filas'} de alto, columna ${shown.x + 1}, fila ${shown.y + 1}`}
                onClick={() => onSelect(id)}
                onKeyDown={(e: KeyboardEvent) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelect(id)
                  }
                }}
              >
                {item.render()}
                <span
                  className={`pointer-events-none absolute top-1.5 left-1.5 rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums shadow-sm ${selected || live?.id === id ? 'bg-primary text-white' : 'bg-white text-ink-2'}`}
                  data-testid={`${testIds.badge}${id}`}
                >
                  {shown.w}/12 · col {shown.x + 1}–{shown.x + shown.w} · alto {shown.h}
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
