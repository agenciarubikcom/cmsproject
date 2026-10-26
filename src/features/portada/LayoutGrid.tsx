// Grilla del editor de layout de un bloque en grilla: noticias sobre GridCanvas (Gridstack, 12
// columnas). Es una grilla independiente: no está anidada en la del template, así que arrastrar
// una noticia nunca puede mover objetos ni regiones (ADR 0004).
import { displayTitle } from './selectors'
import { GridTile } from './BlockGridView'
import { GRID_MAX_ROWS } from './catalog'
import { GridCanvas } from './GridCanvas'
import type { ResolvedItem } from './selectors'
import type { GridCell } from './types'

export const LAYOUT_ROW_HEIGHT = 44

interface LayoutGridProps {
  items: ResolvedItem[]
  cells: Map<string, GridCell>
  selectedId: string | null
  onSelect: (id: string) => void
  onChange: (cells: Map<string, GridCell>) => void
  version?: number
}

export function LayoutGrid({ items, cells, selectedId, onSelect, onChange, version }: LayoutGridProps) {
  return (
    <GridCanvas
      items={items.flatMap((r) => {
        const id = r.item.id!
        const cell = cells.get(id)
        const layout = r.item.layout
        if (!cell || !layout) return []
        return [{ id, cell, label: displayTitle(r), render: () => <GridTile r={r} layout={layout} videoMode="poster" /> }]
      })}
      selectedId={selectedId}
      onSelect={onSelect}
      onChange={onChange}
      version={version}
      rowHeight={LAYOUT_ROW_HEIGHT}
      maxRows={GRID_MAX_ROWS}
      testIds={{ grid: 'layout-grid', item: 'layout-item-', badge: 'width-badge-' }}
    />
  )
}
