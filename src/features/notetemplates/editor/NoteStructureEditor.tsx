// Editor de la estructura de regiones de una plantilla de nota o sección (ADR 0010/0020): una grilla
// de 12 columnas con el mismo Gridstack que Portada (ADR 0005). Mueve y redimensiona regiones, aplica
// las plantillas de estructura y deja ajustar el tamaño y la posición a mano.
import { AlignVerticalJustifyStart, Check, LayoutPanelTop, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { Field, TextInput } from '../../../components/ui/Field'
import { compactCells, resolveCollisions, rowUsage, type CellEntry } from '../../portada/blockLayout'
import { GRID_COLUMNS } from '../../portada/catalog'
import { GridCanvas } from '../../portada/GridCanvas'
import { REGION_MAX_ROWS, REGION_PRESETS, regionCell, type RegionPreset } from '../../portada/regionLayout'
import type { GridCell } from '../../portada/types'
import { applyStructurePreset, createRegion, freeRegionCell, insertRegion, regionContainers, regionsInReadingOrder, removeRegion, setRegionCells, updateRegion } from '../model'
import type { NoteTemplate } from '../types'

const ROW_HEIGHT = 84
const MIN_SPAN = 2

/** Miniatura de una plantilla de estructura (varias filas). */
function PresetThumb({ preset }: { preset: RegionPreset }) {
  const rows = preset.regions.reduce((m, r) => Math.max(m, r.y + r.h), 0)
  return (
    <span className="grid h-8 w-full grid-cols-12 gap-0.5" style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }} aria-hidden>
      {preset.regions.map((r) => (
        <span key={r.id} className="rounded-sm bg-primary/60" style={{ gridColumn: `${r.x + 1} / span ${r.span}`, gridRow: `${r.y + 1} / span ${r.h}` }} />
      ))}
    </span>
  )
}

export function NoteStructureEditor({
  template,
  apply,
  makeId,
  onDone,
}: {
  template: NoteTemplate
  apply: (fn: (t: NoteTemplate) => NoteTemplate, key?: string) => void
  makeId: (prefix: string) => string
  onDone: () => void
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const regions = regionsInReadingOrder(template)
  const selected = regions.find((r) => r.id === selectedId) ?? null
  const usage = rowUsage(regions.map(regionCell))

  const changeCell = (id: string, patch: Partial<GridCell>) => {
    const entries: CellEntry[] = regions.map((r) => [r.id, r.id === id ? { ...regionCell(r), ...patch } : regionCell(r)])
    apply((t) => setRegionCells(t, new Map(resolveCollisions(entries, id))), `structure-${id}-cell`)
  }

  const applyPreset = (preset: RegionPreset) => {
    apply((t) => applyStructurePreset(t, preset, makeId), `structure-preset-${preset.id}`)
    setSelectedId(null)
  }

  const addRegion = () => {
    const cell = freeRegionCell(template, 4)
    const r = createRegion(`Región ${regions.length + 1}`, [12], makeId, { x: cell.x, y: cell.y, span: cell.w, h: cell.h })
    apply((t) => insertRegion(t, t.regions.length, r))
    setSelectedId(r.id)
  }

  const removeSelected = (id: string) => {
    apply((t) => removeRegion(t, id))
    setSelectedId(null)
  }

  const count = (r: NoteTemplate['regions'][number]) => regionContainers(r).reduce((n, c) => n + c.elements.length, 0)

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4" data-testid="nt-structure-editor">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink">Estructura de la página</p>
          <p className="text-xs text-ink-secondary">
            {regions.length} {regions.length === 1 ? 'región' : 'regiones'}. Arrastrá una región para moverla y usá sus bordes para cambiar el ancho y el alto, igual que en Portada.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={addRegion} data-testid="nt-structure-add">
            <Plus className="size-4" aria-hidden /> Agregar región
          </Button>
          <Button size="sm" variant="primary" onClick={onDone} data-testid="nt-structure-done">
            <Check className="size-4" aria-hidden /> Listo
          </Button>
        </div>
      </div>

      <section aria-label="Plantillas de estructura" className="rounded-lg border border-line-soft bg-white p-3">
        <h4 className="mb-2 text-xs font-semibold text-ink-secondary">Plantillas (punto de partida; después se pueden ajustar)</h4>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 2xl:grid-cols-7">
          {REGION_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              data-testid={`nt-structure-preset-${p.id}`}
              className="flex flex-col gap-1.5 rounded-md p-2 text-left ring-1 ring-line-soft ring-inset transition-colors hover:bg-canvas"
            >
              <PresetThumb preset={p} />
              <span className="text-[11px] leading-snug font-semibold text-ink">{p.name}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-ink-secondary">Al aplicar una plantilla, las regiones toman esas posiciones en orden de lectura y conservan su contenido; las que sobran quedan apiladas debajo.</p>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section aria-label="Regiones" className="min-w-0 rounded-lg border border-line-soft bg-white p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs text-ink-secondary">Cada región se ve donde la ubiques. En pantallas angostas se apilan en orden de lectura.</p>
            <Button size="sm" variant="ghost" onClick={() => apply((t) => setRegionCells(t, new Map(compactCells(regions.map((r) => [r.id, regionCell(r)])))), 'structure-compact')}>
              <AlignVerticalJustifyStart className="size-3.5" aria-hidden /> Reacomodar
            </Button>
          </div>
          <div className="mb-1 grid grid-cols-12 text-center text-[10px] font-semibold text-ink-secondary tabular-nums" aria-hidden>
            {Array.from({ length: GRID_COLUMNS }, (_, i) => (
              <span key={i}>{i + 1}</span>
            ))}
          </div>
          <GridCanvas
            items={regions.map((r) => ({
              id: r.id,
              cell: regionCell(r),
              label: r.name,
              minW: MIN_SPAN,
              render: () => (
                <div className="flex h-full flex-col rounded bg-white p-2 pt-8 ring-1 ring-line-soft">
                  <p className="flex items-center gap-1 truncate text-sm font-semibold text-ink">
                    <LayoutPanelTop className="size-4 shrink-0 text-ink-muted" aria-hidden /> {r.name}
                  </p>
                  <p className="mt-1 text-[11px] text-ink-secondary">
                    {r.grid?.cells.length ?? 0} celdas · {count(r)} elementos
                  </p>
                </div>
              ),
            }))}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onChange={(cells) => apply((t) => setRegionCells(t, cells), 'structure-cells')}
            rowHeight={ROW_HEIGHT}
            maxRows={REGION_MAX_ROWS}
            testIds={{ grid: 'nt-structure-grid', item: 'nt-structure-item-', badge: 'nt-structure-badge-' }}
          />
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Uso de columnas por fila" data-testid="nt-structure-usage">
            {usage.map((u) => (
              <li key={u.from} className={u.used === GRID_COLUMNS ? 'text-success-ink' : 'text-warning-ink'}>
                {u.from === u.to ? `Fila ${u.from + 1}` : `Filas ${u.from + 1}–${u.to + 1}`}: {u.used}/{GRID_COLUMNS} columnas
              </li>
            ))}
          </ul>
        </section>

        <aside className="rounded-lg border border-line-soft bg-white p-4" aria-label="Propiedades de la región" data-testid="nt-structure-panel">
          {!selected ? (
            <div className="text-sm text-ink-secondary">
              <p className="font-semibold text-ink">Ninguna región seleccionada</p>
              <p className="mt-1">Hacé clic en una región para cambiar su nombre, tamaño y posición.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <Field label="Nombre" htmlFor="nt-region-name">
                <TextInput id="nt-region-name" data-testid="nt-region-name" value={selected.name} maxLength={60} onChange={(e) => apply((t) => updateRegion(t, selected.id, { name: e.target.value }), `structure-${selected.id}-name`)} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Ancho (columnas)" htmlFor="nt-region-w">
                  <TextInput id="nt-region-w" data-testid="nt-region-w" type="number" min={MIN_SPAN} max={GRID_COLUMNS} value={selected.span} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeCell(selected.id, { w: e.target.valueAsNumber })} />
                </Field>
                <Field label="Alto (filas)" htmlFor="nt-region-h">
                  <TextInput id="nt-region-h" data-testid="nt-region-h" type="number" min={1} max={REGION_MAX_ROWS} value={selected.h} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeCell(selected.id, { h: Math.min(REGION_MAX_ROWS, e.target.valueAsNumber) })} />
                </Field>
                <Field label="Columna" htmlFor="nt-region-x">
                  <TextInput id="nt-region-x" data-testid="nt-region-x" type="number" min={1} max={GRID_COLUMNS - selected.span + 1} value={selected.x + 1} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeCell(selected.id, { x: e.target.valueAsNumber - 1 })} />
                </Field>
                <Field label="Fila" htmlFor="nt-region-y">
                  <TextInput id="nt-region-y" data-testid="nt-region-y" type="number" min={1} value={selected.y + 1} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeCell(selected.id, { y: e.target.valueAsNumber - 1 })} />
                </Field>
              </div>
              <Button variant="danger" size="sm" onClick={() => removeSelected(selected.id)} disabled={regions.length === 1} data-testid="nt-region-remove">
                <Trash2 className="size-3.5" aria-hidden /> Eliminar región
              </Button>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
