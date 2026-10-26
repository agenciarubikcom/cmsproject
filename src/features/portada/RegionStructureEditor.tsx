import { AlignVerticalJustifyStart, Check, LayoutPanelTop, Plus, Trash2, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { Field, TextInput } from '../../components/ui/Field'
import { Notice } from '../../components/ui/Notice'
import { useToast } from '../../components/ui/toastContext'
import { uid } from '../../lib/ids'
import { compactCells, resolveCollisions, rowUsage, type CellEntry } from './blockLayout'
import { GRID_COLUMNS, OBJECT_TYPES } from './catalog'
import { GridCanvas } from './GridCanvas'
import { usePortada } from './portadaStoreContext'
import {
  CUSTOM_PLANTILLA,
  freeRegionSpot,
  plantillaLayout,
  REGION_MAX_ROWS,
  REGION_PRESETS,
  regionCell,
  regionMinSpan,
  remapObjects,
  sortRegions,
  structureLabel,
  templateRegions,
  validateRegionLayout,
  type RegionPreset,
} from './regionLayout'
import { pagesUsingTemplate, templateLabel } from './selectors'
import type { GridCell, RegionLayout, Template } from './types'

const ROW_HEIGHT = 84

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

/** Nombre de la región: se aplica mientras no esté vacío (una región sin nombre no es válida). */
function RegionNameField({ name, onRename }: { name: string; onRename: (name: string) => void }) {
  const [value, setValue] = useState(name)
  const empty = !value.trim()
  return (
    <Field label="Nombre" htmlFor="region-name" error={empty ? 'El nombre es obligatorio.' : undefined}>
      <TextInput
        id="region-name"
        value={value}
        aria-invalid={empty}
        onChange={(e) => {
          setValue(e.target.value)
          if (e.target.value.trim()) onRename(e.target.value)
        }}
      />
    </Field>
  )
}

/**
 * Editor de la estructura de regiones de un template, sobre una grilla de 12 columnas (GridCanvas).
 * Reemplaza a las grillas de objetos mientras está abierto: nunca hay grillas anidadas (ADR 0005).
 */
export function RegionStructureEditor({ template, onDone }: { template: Template; onDone: () => void }) {
  const { data, savedDoc, dispatch } = usePortada()
  const toast = useToast()
  const confirm = useConfirm()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  const regions = templateRegions(template)
  const selected = regions.find((r) => r.id === selectedId) ?? null
  const usedBy = pagesUsingTemplate(data, template.id)
  const saved = savedDoc.templates.find((t) => t.id === template.id)
  const savedRegions = saved ? (saved.regionLayout ?? plantillaLayout(saved.plantillaId)) : null
  const dirty = !saved || JSON.stringify(sortRegions(savedRegions ?? [])) !== JSON.stringify(regions) || saved.plantillaId !== template.plantillaId || JSON.stringify(saved.regions) !== JSON.stringify(template.regions)
  const objectsOf = (id: string) => (template.regions[id] ?? []).filter((o) => data.objects[o])

  /** Valida y aplica una estructura nueva. Si no es válida, avisa y la grilla vuelve atrás. */
  const commit = (next: RegionLayout[], plantillaId: string = CUSTOM_PLANTILLA, assignment?: Record<string, string[]>) => {
    const mapped = assignment ?? remapObjects(template, next, data.objects)
    const error = mapped ? validateRegionLayout(next, mapped, data.objects) : 'Hay objetos que no entran en ninguna región.'
    if (error) {
      toast.error(error)
      setVersion((v) => v + 1)
      return false
    }
    dispatch({ type: 'setRegionLayout', templateId: template.id, regions: next, plantillaId, assignment })
    return true
  }

  const withCells = (cells: Map<string, GridCell>) =>
    regions.map((r) => {
      const c = cells.get(r.id)
      return c ? { ...r, x: c.x, y: c.y, span: c.w, h: Math.min(REGION_MAX_ROWS, c.h) } : r
    })

  const changeCell = (id: string, patch: Partial<GridCell>) => {
    const entries: CellEntry[] = regions.map((r) => [r.id, r.id === id ? { ...regionCell(r), ...patch } : regionCell(r)])
    commit(withCells(new Map(resolveCollisions(entries, id))))
  }

  const rename = (id: string, name: string) =>
    dispatch({ type: 'setRegionLayout', templateId: template.id, regions: regions.map((r) => (r.id === id ? { ...r, name } : r)), plantillaId: template.plantillaId, assignment: template.regions })

  const applyPreset = async (preset: RegionPreset) => {
    const lost = regions.filter((r) => objectsOf(r.id).length > 0 && !preset.regions.some((p) => p.id === r.id))
    if (lost.length > 0) {
      const ok = await confirm({
        title: 'Cambiar estructura',
        tone: 'primary',
        confirmLabel: 'Cambiar estructura',
        message: `“${preset.name}” no tiene ${lost.map((r) => r.name.toLowerCase()).join(' ni ')}. Sus objetos pasarán a la primera región donde entren.`,
      })
      if (!ok) return
    }
    if (commit(structuredClone(preset.regions), preset.id)) {
      setSelectedId(null)
      toast.info(`Se aplicó “${preset.name}”. Podés ajustarla arrastrando las regiones.`)
    }
  }

  const addRegion = () => {
    const cell = freeRegionSpot(regions, 4)
    const region: RegionLayout = { id: uid('reg'), name: `Región ${regions.length + 1}`, x: cell.x, y: cell.y, span: cell.w, h: cell.h }
    if (commit([...regions, region])) {
      setSelectedId(region.id)
      toast.info('Se agregó una región. Cambiale el nombre y el tamaño en el panel.')
    }
  }

  const removeRegion = async (region: RegionLayout) => {
    const rest = regions.filter((r) => r.id !== region.id)
    const mapped = remapObjects(template, rest, data.objects)
    const objects = objectsOf(region.id)
    if (!mapped) {
      toast.error(`Los objetos de “${region.name}” no entran en ninguna otra región. Ensanchá otra región o mové los objetos primero.`)
      return
    }
    const destination = rest.find((r) => objects.length > 0 && mapped[r.id].includes(objects[0]))
    const ok = await confirm({
      title: 'Eliminar región',
      message:
        objects.length > 0
          ? `Se eliminará “${region.name}”. Sus ${objects.length} ${objects.length === 1 ? 'objeto pasa' : 'objetos pasan'} a “${destination?.name}”. Afecta a ${usedBy.map((p) => p.name).join(', ') || 'este template'}.`
          : `Se eliminará “${region.name}” (está vacía).`,
      confirmLabel: 'Eliminar región',
    })
    if (ok && commit(rest)) {
      setSelectedId(null)
      toast.info('Se eliminó la región.')
    }
  }

  const undo = () => {
    if (!saved || !savedRegions) return
    if (commit(savedRegions, saved.plantillaId, saved.regions)) {
      setSelectedId(null)
      toast.info('Se deshicieron los cambios sin guardar de la estructura.')
    }
  }

  const usage = rowUsage(regions.map(regionCell))

  return (
    <div className="space-y-4" data-testid="structure-editor">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-ink">Estructura de “{templateLabel(template)}”</h3>
          <p className="text-xs text-ink-secondary">
            {structureLabel(template)} · {regions.length} {regions.length === 1 ? 'región' : 'regiones'}
            {usedBy.length > 1 && <span className="text-warning-ink"> · afecta a {usedBy.map((p) => p.name).join(', ')}</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={addRegion} data-testid="region-add">
            <Plus className="size-4" aria-hidden /> Agregar región
          </Button>
          <Button onClick={undo} disabled={!dirty || !saved} title="Vuelve la estructura a lo último guardado">
            <Undo2 className="size-4" aria-hidden /> Deshacer cambios
          </Button>
          <Button variant="primary" onClick={onDone} data-testid="structure-done">
            <Check className="size-4" aria-hidden /> Listo
          </Button>
        </div>
      </div>

      <section aria-label="Plantillas de estructura" className="rounded-lg border border-line-soft bg-white p-3 shadow-sm">
        <h4 className="mb-2 text-xs font-semibold text-ink-secondary">Plantillas (punto de partida; después se pueden ajustar)</h4>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 2xl:grid-cols-7">
          {REGION_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => void applyPreset(p)}
              aria-pressed={template.plantillaId === p.id}
              data-testid={`structure-preset-${p.id}`}
              className={`flex flex-col gap-1.5 rounded-md p-2 text-left ring-1 ring-inset transition-colors ${template.plantillaId === p.id ? 'bg-primary-soft ring-primary' : 'ring-line-soft hover:bg-canvas'}`}
            >
              <PresetThumb preset={p} />
              <span className="text-[11px] leading-snug font-semibold text-ink">{p.name}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section aria-label="Regiones" className="min-w-0 rounded-lg border border-line-soft bg-white p-3 shadow-sm">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs text-ink-secondary">Arrastrá una región para moverla; usá sus bordes para cambiar el ancho y el alto.</p>
            <Button size="sm" variant="ghost" onClick={() => commit(withCells(new Map(compactCells(regions.map((r) => [r.id, regionCell(r)])))))}>
              <AlignVerticalJustifyStart className="size-3.5" aria-hidden /> Reacomodar
            </Button>
          </div>
          <div className="mb-1 grid grid-cols-12 text-center text-[10px] font-semibold text-ink-secondary tabular-nums" aria-hidden>
            {Array.from({ length: GRID_COLUMNS }, (_, i) => (
              <span key={i}>{i + 1}</span>
            ))}
          </div>
          <GridCanvas
            items={regions.map((r) => {
              const objects = objectsOf(r.id)
              return {
                id: r.id,
                cell: regionCell(r),
                label: r.name,
                minW: regionMinSpan(objects, data.objects),
                render: () => (
                  <div className="flex h-full flex-col rounded bg-white p-2 pt-8 ring-1 ring-line-soft">
                    <p className="flex items-center gap-1 truncate text-sm font-semibold text-ink">
                      <LayoutPanelTop className="size-4 shrink-0 text-ink-muted" aria-hidden /> {r.name}
                    </p>
                    <ul className="mt-1 min-h-0 flex-1 space-y-0.5 overflow-hidden text-[11px] text-ink-secondary">
                      {objects.length === 0 && <li>Sin objetos</li>}
                      {objects.map((id) => (
                        <li key={id} className="truncate">
                          · {data.objects[id].name} <span className="text-ink-muted">({OBJECT_TYPES[data.objects[id].type].label})</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ),
              }
            })}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onChange={(cells) => commit(withCells(cells))}
            version={version}
            rowHeight={ROW_HEIGHT}
            maxRows={REGION_MAX_ROWS}
            testIds={{ grid: 'structure-grid', item: 'structure-item-', badge: 'region-badge-' }}
          />
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Uso de columnas por fila" data-testid="structure-usage">
            {usage.map((u) => (
              <li key={u.from} className={u.used === GRID_COLUMNS ? 'text-success-ink' : 'text-warning-ink'}>
                {u.from === u.to ? `Fila ${u.from + 1}` : `Filas ${u.from + 1}–${u.to + 1}`}: {u.used}/{GRID_COLUMNS} columnas
                {u.used < GRID_COLUMNS && ` · hueco de ${GRID_COLUMNS - u.used}`}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink-secondary">
            El alto indica cuántas filas de la estructura ocupa la región (por ejemplo, un lateral junto a dos regiones apiladas). En el sitio, cada región crece según su contenido.
          </p>
        </section>

        <aside className="rounded-lg border border-line-soft bg-white p-4 shadow-sm" aria-label="Propiedades de la región" data-testid="structure-panel">
          {!selected ? (
            <div className="text-sm text-ink-secondary">
              <p className="font-semibold text-ink">Ninguna región seleccionada</p>
              <p className="mt-1">Hacé clic en una región para cambiar su nombre, tamaño y posición.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <RegionNameField key={selected.id} name={selected.name} onRename={(name) => rename(selected.id, name)} />
              <div className="grid grid-cols-2 gap-3">
                <Field label="Ancho (columnas)" htmlFor="region-w" hint={`Mínimo ${regionMinSpan(objectsOf(selected.id), data.objects)}`}>
                  <TextInput id="region-w" type="number" min={1} max={GRID_COLUMNS} value={selected.span} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeCell(selected.id, { w: e.target.valueAsNumber })} />
                </Field>
                <Field label="Alto (filas)" htmlFor="region-h">
                  <TextInput id="region-h" type="number" min={1} max={REGION_MAX_ROWS} value={selected.h} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeCell(selected.id, { h: Math.min(REGION_MAX_ROWS, e.target.valueAsNumber) })} />
                </Field>
                <Field label="Columna inicial" htmlFor="region-x">
                  <TextInput id="region-x" type="number" min={1} max={GRID_COLUMNS - selected.span + 1} value={selected.x + 1} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeCell(selected.id, { x: e.target.valueAsNumber - 1 })} />
                </Field>
                <Field label="Fila" htmlFor="region-y">
                  <TextInput id="region-y" type="number" min={1} value={selected.y + 1} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeCell(selected.id, { y: e.target.valueAsNumber - 1 })} />
                </Field>
              </div>
              {objectsOf(selected.id).some((id) => OBJECT_TYPES[data.objects[id].type].minSpan > 3) && (
                <Notice tone="info">Algunos objetos de esta región (carrusel, widget o bloque en grilla) necesitan al menos 6 columnas.</Notice>
              )}
              <Button variant="danger" size="sm" onClick={() => void removeRegion(selected)} disabled={regions.length === 1} data-testid="region-remove">
                <Trash2 className="size-3.5" aria-hidden /> Eliminar región
              </Button>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
