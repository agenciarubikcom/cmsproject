// Editor visual de la grilla de un módulo reutilizable (ADR 0019). Usa la misma grilla Gridstack de
// 12 columnas que los bloques en grilla de Portada (`GridCanvas`, ADR 0004) y el mismo panel de
// encabezado, sponsor y diseño (`BlockDesignPanel`, ADR 0007). Las posiciones se llenan con las
// noticias reales de la selección del módulo; una posición puede tener una nota fija.
// React es la fuente de verdad: cada gesto devuelve una grilla nueva con `onChange`.
import { AlignVerticalJustifyStart, ArrowLeft, ArrowRight, Copy, Monitor, Plus, Smartphone, Tablet, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Checkbox, Field, Select, TextInput } from '../../components/ui/Field'
import { PROMO_TITLE_SIZES, type PromoTitleSize } from '../contenidos/promo'
import { Notice } from '../../components/ui/Notice'
import { useToast } from '../../components/ui/toastContext'
import type { Note } from '../contenidos/types'
import { useSettings } from '../general/settingsStoreContext'
import { compactCells, effectiveLayout, resolveCollisions, rowUsage, validateCells, type CellEntry } from '../portada/blockLayout'
import { validateBlockDesign } from '../portada/blockDesign'
import { BlockDesignPanel, type DesignTab } from '../portada/BlockDesignPanel'
import { BlockFrame } from '../portada/BlockFrame'
import { BlockGridView, GridTile } from '../portada/BlockGridView'
import { BREAKPOINTS, GRID_COLUMNS, GRID_MAX_ROWS, LAYOUT_PRESETS, RESPONSIVE_MODES, TILE_ASPECTS, TILE_VARIANTS } from '../portada/catalog'
import { GridCanvas } from '../portada/GridCanvas'
import { PresetThumb } from '../portada/LayoutEditorPage'
import { LAYOUT_ROW_HEIGHT } from '../portada/LayoutGrid'
import { usePortada } from '../portada/portadaStoreContext'
import { displayTitle, type ResolvedItem } from '../portada/selectors'
import type { Breakpoint, GridCell, LayoutPresetId, ResponsiveMode, TileLayout } from '../portada/types'
import { addSlot, applyGridPreset, emptySlotHtml, emptySlotImage, emptySlotVideo, isNewsSlot, removeSlot, SLOT_RANGE, slotItems, withSlotCells } from './grid'
import { SlotContentFields } from './SlotFields'
import { HtmlSlotView, ImageSlotView, VideoSlotView } from './SlotContentView'
import type { ModuleGrid, ModuleSlot, SlotKind } from './types'

const BP_ICON = { desktop: Monitor, tablet: Tablet, mobile: Smartphone }

interface Props {
  grid: ModuleGrid
  onChange: (grid: ModuleGrid) => void
  /** Noticia de cada posición (con la selección del módulo, solo publicadas). */
  bySlot: Map<string, ResolvedItem>
  notes: Note[]
  /** Título del encabezado si no se escribe otro (el título o el nombre del módulo). */
  objectName: string
  error?: string
  /** Permiso `modulos.codigo`: cargar, cambiar o quitar posiciones con HTML. */
  canCode: boolean
}

const KIND_LABEL: Record<SlotKind, string> = { noticia: 'Noticia', imagen: 'Imagen', video: 'Video de YouTube', html: 'Código HTML' }

export function ModuleGridEditor({ grid, onChange, bySlot, notes, objectName, error, canCode }: Props) {
  const toast = useToast()
  const { data } = usePortada()
  const { saved: settings } = useSettings()
  const [bp, setBp] = useState<Breakpoint>('desktop')
  const [version, setVersion] = useState(0)
  const [selectedId, selectSlot] = useState<string | null>(null)
  const [tab, setTab] = useState<'posicion' | DesignTab>('posicion')
  const setSelectedId = (id: string | null) => {
    selectSlot(id)
    if (id) setTab('posicion')
  }

  const { config, design } = grid
  const items = slotItems(grid.slots)
  const effective = effectiveLayout(items, config, bp)
  const editable = bp === 'desktop' || config[bp] === 'personalizado'
  const number = new Map(grid.slots.map((s, i) => [s.id, i + 1]))
  const selected = grid.slots.find((s) => s.id === selectedId) ?? null
  const selectedCell = selected ? effective.cells.get(selected.id) : undefined
  const ordered = [...grid.slots].sort((a, b) => {
    const ca = effective.cells.get(a.id)!
    const cb = effective.cells.get(b.id)!
    return ca.y - cb.y || ca.x - cb.x
  })
  const designErrors = validateBlockDesign(design, data)
  const fixedIds = new Set(grid.slots.map((s) => s.noteId).filter(Boolean))

  /** Celdas nuevas del tamaño actual (desde Gridstack o desde el panel). Si no sirven, la grilla vuelve atrás. */
  const applyCells = (cells: Map<string, GridCell>) => {
    const problem = validateCells([...cells])
    if (problem) {
      toast.error(problem.replace('noticias', 'posiciones').replace('una noticia', 'una posición'))
      setVersion((v) => v + 1)
      return
    }
    onChange(withSlotCells(grid, bp, cells))
  }
  const changeCell = (id: string, patch: Partial<GridCell>) => {
    const entries: CellEntry[] = grid.slots.map((s) => [s.id, s.id === id ? { ...effective.cells.get(s.id)!, ...patch } : effective.cells.get(s.id)!])
    applyCells(new Map(resolveCollisions(entries, id)))
  }
  const swap = (id: string, delta: -1 | 1) => {
    const index = ordered.findIndex((s) => s.id === id)
    const other = ordered[index + delta]
    if (!other) return
    const cells = new Map(effective.cells)
    cells.set(id, { ...effective.cells.get(other.id)! })
    cells.set(other.id, { ...effective.cells.get(id)! })
    applyCells(new Map(resolveCollisions([...cells] as CellEntry[], id)))
  }
  const updateSlot = (id: string, patch: Partial<ModuleSlot>) => onChange({ ...grid, slots: grid.slots.map((s) => (s.id === id ? { ...s, ...patch } : s)), config: patch.layout ? { ...config, preset: 'personalizado' } : config })
  const updateTile = (s: ModuleSlot, patch: Partial<TileLayout>) => updateSlot(s.id, { layout: { ...s.layout, ...patch } })
  const setMode = (target: 'tablet' | 'mobile', mode: ResponsiveMode) => {
    let slots = grid.slots
    if (mode === 'personalizado') {
      // Arranca desde lo que se ve ahora en ese tamaño; después se edita sin tocar escritorio.
      const start = effectiveLayout(items, config, target).cells
      slots = slots.map((s) => ({ ...s, layout: { ...s.layout, [target]: start.get(s.id) } }))
    }
    onChange({ ...grid, slots, config: { ...config, [target]: mode } })
  }
  const add = (base?: ModuleSlot, copyContent = false) => {
    if (grid.slots.length >= SLOT_RANGE[1]) {
      toast.error(`La grilla admite hasta ${SLOT_RANGE[1]} posiciones.`)
      return
    }
    const next = addSlot(grid, base, copyContent)
    onChange(next)
    setSelectedId(next.slots[next.slots.length - 1].id)
  }
  const remove = (id: string) => {
    if (grid.slots.length <= SLOT_RANGE[0]) return
    onChange(removeSlot(grid, id))
    setSelectedId(null)
  }
  const applyTemplate = (preset: LayoutPresetId) => {
    onChange(applyGridPreset(grid, preset))
    toast.info(`Se aplicó “${LAYOUT_PRESETS[preset].label}” a las ${grid.slots.length} posiciones.`)
  }

  const canvasWidth = BREAKPOINTS[bp].canvasWidth
  const usage = rowUsage([...effective.cells.values()])
  const slotNote = (s: ModuleSlot) => bySlot.get(s.id)
  /** Cambiar el tipo conserva lo cargado en los otros (se puede volver atrás). La nota fija es solo de “noticia”. */
  const setKind = (s: ModuleSlot, kind: SlotKind) => {
    if ((kind === 'html' || s.kind === 'html') && !canCode) return
    const patch: Partial<ModuleSlot> = { kind: kind === 'noticia' ? undefined : kind, noteId: kind === 'noticia' ? s.noteId : undefined }
    if (kind === 'imagen' && !s.image) patch.image = emptySlotImage()
    if (kind === 'video' && !s.video) patch.video = emptySlotVideo()
    if (kind === 'html' && !s.html) patch.html = emptySlotHtml()
    updateSlot(s.id, patch)
  }
  const slotPreview = (s: ModuleSlot, r: ResolvedItem | undefined, n: number) => {
    const kind = s.kind ?? 'noticia'
    if (kind === 'imagen') return <ImageSlotView image={s.image} doc={data} />
    if (kind === 'video') return <VideoSlotView video={s.video} interactive={false} />
    if (kind === 'html') return <HtmlSlotView html={s.html} />
    return r ? <GridTile r={r} layout={s.layout} videoMode="poster" /> : <EmptySlot n={n} fixed={Boolean(s.noteId)} />
  }
  const slotSummary = (s: ModuleSlot, r: ResolvedItem | undefined) => {
    const kind = s.kind ?? 'noticia'
    if (kind === 'imagen') return `Imagen${s.image?.alt ? `: ${s.image.alt}` : ''}`
    if (kind === 'video') return `Video${s.video?.title ? `: ${s.video.title}` : ''}`
    if (kind === 'html') return `HTML${s.html?.title ? `: ${s.html.title}` : ''}`
    return `${r ? displayTitle(r) : '(sin noticia)'}${s.noteId ? ' · fija' : ''}`
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden" data-testid="module-grid-editor">
      <div className="min-w-0 flex-1 lg:overflow-y-auto">
        <div className="space-y-4 p-5">
          {error && <Notice tone="warning">{error}</Notice>}
          <Notice tone="info">
            La grilla tiene {grid.slots.length} {grid.slots.length === 1 ? 'posición' : 'posiciones'} (= cantidad de noticias del módulo). Las noticias de la selección las llenan en orden de lectura; una posición puede tener una nota fija. Es la misma en todos los lugares donde se coloque.
          </Notice>
          <section aria-label="Plantillas de distribución" className="rounded-lg border border-line-soft bg-white p-3">
            <h3 className="mb-2 text-xs font-semibold text-ink-secondary">Plantillas (se aplican en escritorio a las posiciones actuales y después se pueden modificar)</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
              {(Object.keys(LAYOUT_PRESETS) as LayoutPresetId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => applyTemplate(id)}
                  aria-pressed={config.preset === id}
                  data-testid={`mgrid-preset-${id}`}
                  className={`flex flex-col gap-1.5 rounded-md p-2 text-left ring-1 ring-inset transition-colors ${config.preset === id ? 'bg-primary-soft ring-primary' : 'ring-line-soft hover:bg-canvas'}`}
                >
                  <PresetThumb widths={LAYOUT_PRESETS[id].widths} />
                  <span className="text-xs font-semibold text-ink">{LAYOUT_PRESETS[id].label}</span>
                  <span className="text-2xs text-ink-secondary tabular-nums">{LAYOUT_PRESETS[id].widths.join(' + ')}</span>
                </button>
              ))}
            </div>
          </section>

          <section aria-label="Grilla" className="rounded-lg border border-line-soft bg-white p-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div role="tablist" aria-label="Tamaño de pantalla" className="flex rounded-md bg-hover p-0.5">
                {(Object.keys(BREAKPOINTS) as Breakpoint[]).map((b) => {
                  const Icon = BP_ICON[b]
                  return (
                    <button
                      key={b}
                      type="button"
                      role="tab"
                      aria-selected={bp === b}
                      onClick={() => setBp(b)}
                      data-testid={`mgrid-bp-${b}`}
                      className={`inline-flex h-8 items-center gap-1.5 rounded px-3 text-sm font-semibold ${bp === b ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
                    >
                      <Icon className="size-4" aria-hidden /> {BREAKPOINTS[b].label}
                    </button>
                  )
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {bp !== 'desktop' && (
                  <label className="flex items-center gap-2 text-xs font-semibold text-ink-2">
                    Distribución en {BREAKPOINTS[bp].label.toLowerCase()}
                    <Select value={config[bp]} onChange={(e) => setMode(bp, e.target.value as ResponsiveMode)} className="w-48" aria-label={`Distribución en ${BREAKPOINTS[bp].label}`} data-testid="mgrid-bp-mode">
                      {(Object.keys(RESPONSIVE_MODES) as ResponsiveMode[]).map((mode) => (
                        <option key={mode} value={mode}>
                          {RESPONSIVE_MODES[mode].label}
                        </option>
                      ))}
                    </Select>
                  </label>
                )}
                {editable && (
                  <Button size="sm" variant="ghost" onClick={() => applyCells(new Map(compactCells([...effective.cells] as CellEntry[])))} title="Sube las posiciones para cerrar huecos verticales">
                    <AlignVerticalJustifyStart className="size-3.5" aria-hidden /> Reacomodar
                  </Button>
                )}
                <Button size="sm" onClick={() => add()} disabled={grid.slots.length >= SLOT_RANGE[1]} data-testid="mgrid-add">
                  <Plus className="size-3.5" aria-hidden /> Agregar posición
                </Button>
              </div>
            </div>
            {bp !== 'desktop' && <p className="mb-2 text-xs text-ink-secondary">{RESPONSIVE_MODES[config[bp]].help}</p>}
            {effective.fallback && (
              <Notice tone="warning" className="mb-2">
                La configuración de {BREAKPOINTS[bp].label.toLowerCase()} no es válida ({effective.fallback}): se muestra apilada. La de escritorio no cambia.
              </Notice>
            )}
            <div className="overflow-x-auto">
              <div className="mx-auto" style={{ width: canvasWidth ?? '100%', maxWidth: canvasWidth ? undefined : 1100 }}>
                <BlockFrame design={design} objectId="modulo" objectName={objectName} pageId="modulo" doc={data} breakpoint={bp} siteBackground={settings.theme.light.background} clip={false} testId="mgrid-frame">
                  <div className="mb-1 grid grid-cols-12 text-center text-2xs font-semibold text-site-text-secondary tabular-nums" aria-hidden>
                    {Array.from({ length: GRID_COLUMNS }, (_, i) => (
                      <span key={i}>{i + 1}</span>
                    ))}
                  </div>
                  {editable ? (
                    <GridCanvas
                      items={grid.slots.map((s) => {
                        const r = slotNote(s)
                        const n = number.get(s.id)!
                        return {
                          id: s.id,
                          cell: effective.cells.get(s.id)!,
                          label: `Posición ${n}${r ? `: ${displayTitle(r)}` : ''}`,
                          render: () => slotPreview(s, r, n),
                        }
                      })}
                      selectedId={selectedId}
                      onSelect={setSelectedId}
                      onChange={applyCells}
                      version={version}
                      rowHeight={LAYOUT_ROW_HEIGHT}
                      maxRows={GRID_MAX_ROWS}
                      testIds={{ grid: 'mgrid-grid', item: 'mgrid-item-', badge: 'mgrid-badge-' }}
                    />
                  ) : (
                    <div className="rounded-md bg-canvas p-1.5" data-testid="mgrid-readonly">
                      <BlockGridView items={[...bySlot.values()]} config={config} breakpoint={bp} videoMode="poster" />
                    </div>
                  )}
                </BlockFrame>
              </div>
            </div>
            {!editable && <p className="mt-2 text-xs text-ink-secondary">Elegí “Personalizado” para mover y redimensionar las posiciones en este tamaño.</p>}
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Uso de columnas por fila" data-testid="mgrid-usage">
              {usage.map((r) => (
                <li key={r.from} className={r.used === GRID_COLUMNS ? 'text-success-ink' : 'text-warning-ink'}>
                  {r.from === r.to ? `Fila ${r.from + 1}` : `Filas ${r.from + 1}–${r.to + 1}`}: {r.used}/{GRID_COLUMNS} columnas
                  {r.used < GRID_COLUMNS && ` · hueco de ${GRID_COLUMNS - r.used}`}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <aside className="flex w-full shrink-0 flex-col border-t border-line-soft bg-white lg:w-96 lg:overflow-y-auto lg:border-t-0 lg:border-l" aria-label="Configuración de la grilla" data-testid="mgrid-panel">
        <div role="tablist" aria-label="Configuración de la grilla" className="sticky top-0 z-10 flex shrink-0 justify-between overflow-x-auto border-b border-line-soft bg-white px-1">
          {(
            [
              ['posicion', 'Posición'],
              ['encabezado', 'Encabezado'],
              ['sponsor', 'Sponsor'],
              ['diseno', 'Diseño'],
              ['responsive', 'Responsive'],
            ] as const
          ).map(([id, label]) => {
            const count = id === 'posicion' ? 0 : Object.keys(designErrors).filter((k) => (id === 'encabezado' ? k.startsWith('header.') : id === 'sponsor' ? k.startsWith('sponsor.') : id === 'diseno' ? k.startsWith('appearance.') : false)).length
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                data-testid={`mgrid-tab-${id}`}
                className={`-mb-px shrink-0 border-b-2 px-2 pt-2.5 pb-2 text-xs font-semibold whitespace-nowrap ${tab === id ? 'border-primary text-primary' : 'border-transparent text-ink-secondary hover:text-ink'}`}
              >
                {label}
                {count > 0 && <span className="ml-0.5 rounded-full bg-danger-soft px-1 text-2xs text-danger-ink">{count}</span>}
              </button>
            )
          })}
        </div>
        {tab === 'posicion' ? (
          <div className="p-4" data-testid="mgrid-tab-panel-posicion">
            {!selected ? (
              <div className="text-sm text-ink-secondary">
                <p className="font-semibold text-ink">Ninguna posición seleccionada</p>
                <p className="mt-1">Hacé clic en una posición para elegir qué muestra (noticia, imagen, video o HTML), su tamaño y su presentación.</p>
                <ol className="mt-3 space-y-1">
                  {grid.slots.map((s) => {
                    const r = slotNote(s)
                    return (
                      <li key={s.id}>
                        <button type="button" className="w-full truncate rounded px-1 py-0.5 text-left text-xs hover:bg-hover" onClick={() => setSelectedId(s.id)} data-testid={`mgrid-list-${s.id}`}>
                          {number.get(s.id)}. {slotSummary(s, r)}
                        </button>
                      </li>
                    )
                  })}
                </ol>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <p className="text-sm font-semibold text-ink" data-testid="mgrid-slot-title">
                    Posición {number.get(selected.id)}
                  </p>
                  {isNewsSlot(selected) && <p className="text-xs text-ink-secondary">{slotNote(selected) ? `Ahora: ${displayTitle(slotNote(selected)!)}` : 'Ahora sin noticia (ninguna publicada cumple los filtros).'}</p>}
                </div>
                <Field label="Contenido" htmlFor="mgrid-kind" hint={selected.kind === 'html' && !canCode ? 'Sin el permiso de código HTML no se puede cambiar.' : 'Las posiciones que no son noticias no usan la selección del módulo.'}>
                  <Select id="mgrid-kind" value={selected.kind ?? 'noticia'} disabled={selected.kind === 'html' && !canCode} onChange={(e) => setKind(selected, e.target.value as SlotKind)} data-testid="mgrid-kind">
                    {(Object.keys(KIND_LABEL) as SlotKind[]).map((k) => (
                      <option key={k} value={k} disabled={k === 'html' && !canCode}>
                        {KIND_LABEL[k]}
                        {k === 'html' && !canCode ? ' (requiere permiso)' : ''}
                      </option>
                    ))}
                  </Select>
                </Field>
                <SlotContentFields slot={selected} onChange={(patch) => updateSlot(selected.id, patch)} doc={data} canCode={canCode} />
                {isNewsSlot(selected) && (
                <Field label="Noticia" htmlFor="mgrid-note" hint={selected.noteId ? 'Fija en esta posición en todos los lugares. En el sitio solo se ve si está publicada.' : 'La siguiente de la selección del módulo, en orden de lectura.'}>
                  <Select id="mgrid-note" value={selected.noteId ?? ''} onChange={(e) => updateSlot(selected.id, { noteId: e.target.value || undefined })} data-testid="mgrid-note">
                    <option value="">Automática (de la selección)</option>
                    {[...notes]
                      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
                      .map((n) => (
                        <option key={n.id} value={n.id} disabled={fixedIds.has(n.id) && n.id !== selected.noteId}>
                          {n.title || 'Sin título'}
                          {fixedIds.has(n.id) && n.id !== selected.noteId ? ' (fija en otra posición)' : ''}
                        </option>
                      ))}
                  </Select>
                </Field>

                )}
                <fieldset className="space-y-3">
                  <legend className="mb-1 text-label font-semibold text-ink">Tamaño y posición · {BREAKPOINTS[bp].label.toLowerCase()}</legend>
                  {!editable && <p className="text-xs text-ink-secondary">En este tamaño la distribución es “{RESPONSIVE_MODES[config[bp as 'tablet' | 'mobile']].label}”.</p>}
                  {selectedCell && (
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Ancho (columnas)" htmlFor="mgrid-w">
                        <TextInput id="mgrid-w" type="number" min={1} max={GRID_COLUMNS} value={selectedCell.w} disabled={!editable} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeCell(selected.id, { w: e.target.valueAsNumber })} />
                      </Field>
                      <Field label="Alto (filas)" htmlFor="mgrid-h">
                        <TextInput id="mgrid-h" type="number" min={1} max={GRID_MAX_ROWS} value={selectedCell.h} disabled={!editable} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeCell(selected.id, { h: e.target.valueAsNumber })} />
                      </Field>
                      <Field label="Columna inicial" htmlFor="mgrid-x">
                        <TextInput id="mgrid-x" type="number" min={1} max={GRID_COLUMNS - selectedCell.w + 1} value={selectedCell.x + 1} disabled={!editable} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeCell(selected.id, { x: e.target.valueAsNumber - 1 })} />
                      </Field>
                      <Field label="Fila" htmlFor="mgrid-y">
                        <TextInput id="mgrid-y" type="number" min={1} value={selectedCell.y + 1} disabled={!editable} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeCell(selected.id, { y: e.target.valueAsNumber - 1 })} />
                      </Field>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => swap(selected.id, -1)} disabled={!editable || ordered[0]?.id === selected.id} data-testid="mgrid-before">
                      <ArrowLeft className="size-3.5" aria-hidden /> Antes
                    </Button>
                    <Button size="sm" onClick={() => swap(selected.id, 1)} disabled={!editable || ordered[ordered.length - 1]?.id === selected.id} data-testid="mgrid-after">
                      Después <ArrowRight className="size-3.5" aria-hidden />
                    </Button>
                  </div>
                </fieldset>

                {isNewsSlot(selected) && (
                <fieldset className="space-y-3">
                  <legend className="mb-1 text-label font-semibold text-ink">Presentación (todos los tamaños)</legend>
                  <Field label="Tamaño del título" htmlFor="mgrid-title-size" hint="Solo en esta posición. Si no, el de la promo de la nota.">
                    <Select id="mgrid-title-size" value={selected.titleSize ?? ''} onChange={(e) => updateSlot(selected.id, { titleSize: (e.target.value || undefined) as PromoTitleSize | undefined })} data-testid="mgrid-title-size">
                      <option value="">El de la promo de la nota</option>
                      {(Object.keys(PROMO_TITLE_SIZES) as PromoTitleSize[]).map((t) => (
                        <option key={t} value={t}>
                          {PROMO_TITLE_SIZES[t].label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Variante" htmlFor="mgrid-variant">
                    <Select id="mgrid-variant" value={selected.layout.variant} onChange={(e) => updateTile(selected, { variant: e.target.value as TileLayout['variant'] })}>
                      {(Object.keys(TILE_VARIANTS) as TileLayout['variant'][]).map((v) => (
                        <option key={v} value={v}>
                          {TILE_VARIANTS[v]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Proporción de la imagen" htmlFor="mgrid-aspect">
                    <Select id="mgrid-aspect" value={selected.layout.aspect} onChange={(e) => updateTile(selected, { aspect: e.target.value as TileLayout['aspect'] })}>
                      {(Object.keys(TILE_ASPECTS) as TileLayout['aspect'][]).map((a) => (
                        <option key={a} value={a}>
                          {TILE_ASPECTS[a]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['image', 'Imagen'],
                        ['title', 'Título'],
                        ['copete', 'Bajada'],
                        ['section', 'Sección'],
                      ] as const
                    ).map(([key, label]) => {
                      const show = selected.layout.show
                      // Siempre queda visible el título o la imagen: una tarjeta vacía no tiene sentido.
                      const last = (key === 'title' && !show.image) || (key === 'image' && !show.title)
                      return <Checkbox key={key} label={label} checked={show[key]} disabled={show[key] && last} onChange={(e) => updateTile(selected, { show: { ...show, [key]: e.target.checked } })} data-testid={`mgrid-show-${key}`} />
                    })}
                  </div>
                </fieldset>

                )}
                <div className="flex flex-wrap gap-2 border-t border-line-soft pt-3">
                  <Button size="sm" onClick={() => add(selected, true)} disabled={grid.slots.length >= SLOT_RANGE[1] || (selected.kind === 'html' && !canCode)} data-testid="mgrid-duplicate">
                    <Copy className="size-3.5" aria-hidden /> Duplicar posición
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => remove(selected.id)} disabled={grid.slots.length <= SLOT_RANGE[0] || (selected.kind === 'html' && !canCode)} data-testid="mgrid-remove">
                    <Trash2 className="size-3.5" aria-hidden /> Quitar posición
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <BlockDesignPanel
            tab={tab}
            design={design}
            errors={designErrors}
            onChange={(next) => onChange({ ...grid, design: next })}
            doc={data}
            objectName={objectName}
            siteBackground={settings.theme.light.background}
            dirty={false}
            onDiscard={() => undefined}
            config={config}
            onMode={setMode}
            bp={bp}
            onBreakpoint={setBp}
            hideFooter
          />
        )}
      </aside>
    </div>
  )
}

function EmptySlot({ n, fixed }: { n: number; fixed: boolean }) {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded border border-dashed border-site-border bg-site-card p-2 text-center font-sans text-xs text-site-text-secondary">
      <span className="font-semibold">Posición {n}</span>
      {fixed ? 'La nota fija no está publicada' : 'Sin noticia que cumpla los filtros'}
    </div>
  )
}
