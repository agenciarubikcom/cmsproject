import { AlignVerticalJustifyStart, ArrowLeft, ArrowRight, Copy, FilePenLine, Monitor, Plus, Replace, RotateCcw, Smartphone, Tablet, Trash2, Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { Checkbox, Field, Select, TextInput } from '../../components/ui/Field'
import { PROMO_TITLE_SIZES, type PromoTitleSize } from '../contenidos/promo'
import { Notice } from '../../components/ui/Notice'
import { useToast } from '../../components/ui/toastContext'
import { useNow } from '../../lib/useNow'
import { isLive } from '../contenidos/selectors'
import {
  appendGridItem,
  applyPreset,
  DEFAULT_BLOCK_CONFIG,
  compactCells,
  effectiveLayout,
  ensureGridItems,
  getBlockConfig,
  resolveCollisions,
  rowUsage,
  validateBlockItems,
  withCells,
  type CellEntry,
} from './blockLayout'
import { getBlockDesign, normalizeBlockDesign, validateBlockDesign } from './blockDesign'
import { BlockDesignPanel, type DesignTab } from './BlockDesignPanel'
import { BlockFrame } from './BlockFrame'
import { BlockGridView } from './BlockGridView'
import { BREAKPOINTS, GRID_COLUMNS, GRID_MAX_ROWS, LAYOUT_PRESETS, RESPONSIVE_MODES, TILE_ASPECTS, TILE_VARIANTS } from './catalog'
import { ContentPicker } from './ContentPicker'
import { LayoutGrid } from './LayoutGrid'
import { usePortada } from './portadaStoreContext'
import { getTemplate, resolveItems, type ResolvedItem } from './selectors'
import { objectSelection } from './objectSelection'
import { describeSelection } from '../contenidos/selection'
import { useSelectionOptions } from '../taxonomy/useSelectionOptions'
import type { BlockDesign, BlockLayoutConfig, Breakpoint, GridCell, LayoutPresetId, PortadaItem, ResponsiveMode, TileLayout } from './types'
import { usePortadaOutlet } from './portadaOutlet'
import { useSelectedPage } from './useSelectedPage'
import { useSettings } from '../general/settingsStoreContext'

const BP_ICON = { desktop: Monitor, tablet: Tablet, mobile: Smartphone }

/** Miniatura de una plantilla de distribución (anchos sobre 12). */
export function PresetThumb({ widths }: { widths: number[] }) {
  return (
    <span className="grid h-6 w-full grid-cols-12 gap-0.5" aria-hidden>
      {widths.map((w, i) => (
        <span key={i} className={`rounded-sm ${i === 0 && widths.length > 1 && widths[0] > widths[1] ? 'bg-primary' : 'bg-primary/60'}`} style={{ gridColumn: `span ${w} / span ${w}` }} />
      ))}
    </span>
  )
}

/** /portada/layout?pagina=…&bloque=… · Editor visual del layout de un bloque en grilla. */
export function LayoutEditorPage() {
  const { data, savedDoc, dispatch } = usePortada()
  const { labelOf } = useSelectionOptions()
  const [page] = useSelectedPage()
  const [params] = useSearchParams()
  const location = useLocation()
  const objectId = params.get('bloque') ?? ''
  const object = data.objects[objectId]
  const template = getTemplate(data, page.templateId)
  const inTemplate = Boolean(template && Object.values(template.regions).flat().includes(objectId))
  const toast = useToast()
  const confirm = useConfirm()
  const now = useNow()

  const [bp, setBp] = useState<Breakpoint>('desktop')
  const [version, setVersion] = useState(0)
  const [selectedId, selectTile] = useState<string | null>(null)
  const [tab, setTab] = useState<'contenido' | DesignTab>('contenido')
  const outlet = usePortadaOutlet()
  const { saved: settings } = useSettings()
  /** Seleccionar una noticia lleva a la pestaña Contenido, donde se editan su tamaño y presentación. */
  const setSelectedId = (id: string | null) => {
    selectTile(id)
    if (id) setTab('contenido')
  }
  const [picker, setPicker] = useState<null | { kind: 'add' } | { kind: 'replace'; id: string }>(null)

  const config = getBlockConfig(page, objectId)
  // Elementos con id y celda válida (los datos viejos o editados a mano se normalizan).
  const assigned = page.assignments[objectId]
  const items = useMemo(() => ensureGridItems(assigned ?? []), [assigned])
  const resolved: ResolvedItem[] = useMemo(() => {
    const byId = new Map(data.notes.map((n) => [n.id, n]))
    return items.flatMap((item) => {
      const note = byId.get(item.noteId)
      return note ? [{ item, note }] : []
    })
  }, [items, data.notes])

  if (!object || object.type !== 'grilla' || !inTemplate) {
    return (
      <div className="p-8 text-sm text-ink-secondary">
        El bloque no existe en {page.name} o no es un bloque en grilla.{' '}
        <Link to={`/portada/contenido?pagina=${page.slug}`} className="font-medium text-primary underline">
          Volver a Modo Contenido
        </Link>
      </div>
    )
  }

  // Selección (ADR 0009): la capacidad y el modo pueden ser particulares de esta página.
  const selection = objectSelection(object, page)
  const capacity = selection.limit
  const autoResult = selection.mode === 'manual' ? [] : resolveItems(data, page, object, { site: true })
  const savedPage = savedDoc.pages.find((p) => p.id === page.id)
  const savedItems = savedPage?.assignments[objectId]
  const savedConfig = savedPage?.blockLayouts?.[objectId]
  const blockDirty = JSON.stringify(savedItems ?? []) !== JSON.stringify(page.assignments[objectId] ?? []) || JSON.stringify(savedConfig ?? null) !== JSON.stringify(page.blockLayouts?.[objectId] ?? null)
  // Diseño, encabezado y sponsor: aparte del layout (cambiarlos no mueve las noticias).
  const design = getBlockDesign(page, objectId)
  const savedDesign = normalizeBlockDesign(savedPage?.blockDesigns?.[objectId])
  const designDirty = JSON.stringify(design) !== JSON.stringify(savedDesign)
  const designErrors = validateBlockDesign(design, data)
  const setDesign = (next: BlockDesign | null) => dispatch({ type: 'setBlockDesign', pageId: page.id, objectId, design: next })

  const commit = (next: PortadaItem[], nextConfig: BlockLayoutConfig = config) => {
    const error = validateBlockItems(next, capacity)
    if (error) {
      toast.error(error)
      setVersion((v) => v + 1) // la grilla vuelve a lo que había
      return false
    }
    dispatch({ type: 'setBlockLayout', pageId: page.id, objectId, items: next, config: nextConfig })
    return true
  }
  const manual = (next: PortadaItem[], patch: Partial<BlockLayoutConfig> = {}) => commit(next, { ...config, preset: 'personalizado', ...patch })

  const mode: ResponsiveMode | 'escritorio' = bp === 'desktop' ? 'escritorio' : config[bp]
  const editable = bp === 'desktop' || mode === 'personalizado'
  const effective = effectiveLayout(items, config, bp)
  const selected = items.find((i) => i.id === selectedId) ?? null
  const selectedResolved = resolved.find((r) => r.item.id === selectedId)
  const selectedCell = selected ? effective.cells.get(selected.id!) : undefined
  const ordered = [...items].sort((a, b) => {
    const ca = effective.cells.get(a.id!)!
    const cb = effective.cells.get(b.id!)!
    return ca.y - cb.y || ca.x - cb.x
  })

  /** Celdas nuevas para el tamaño actual (desde Gridstack o desde el panel). */
  const applyCells = (cells: Map<string, GridCell>) => {
    const next = withCells(items, bp, cells)
    manual(next)
  }

  const changeCell = (id: string, patch: Partial<GridCell>) => {
    const entries: CellEntry[] = items.map((i) => [i.id!, i.id === id ? { ...effective.cells.get(i.id!)!, ...patch } : effective.cells.get(i.id!)!])
    applyCells(new Map(resolveCollisions(entries, id)))
  }

  const updateTile = (id: string, patch: Partial<TileLayout>) => manual(items.map((i) => (i.id === id && i.layout ? { ...i, layout: { ...i.layout, ...patch } } : i)))
  // Tamaño del título solo en este lugar: no cambia la distribución (no pasa a “personalizado”).
  const setTitleSize = (id: string, titleSize: PromoTitleSize | undefined) =>
    commit(items.map((i) => (i.id === id ? (({ titleSize: _old, ...rest }) => (titleSize ? { ...rest, titleSize } : rest))(i) : i)))

  /** Intercambia la posición con la noticia anterior o siguiente (en el orden de lectura de este tamaño). */
  const swap = (id: string, delta: -1 | 1) => {
    const index = ordered.findIndex((i) => i.id === id)
    const other = ordered[index + delta]
    if (!other) return
    const a = effective.cells.get(id)!
    const b = effective.cells.get(other.id!)!
    const cells = new Map(effective.cells)
    cells.set(id, { ...b })
    cells.set(other.id!, { ...a })
    applyCells(new Map(resolveCollisions([...cells] as CellEntry[], id)))
  }

  const applyTemplate = (presetId: LayoutPresetId) => {
    const preset = LAYOUT_PRESETS[presetId]
    let base = items
    const missing = preset.widths.length - items.length
    let added = 0
    if (missing > 0) {
      // Las posiciones que sobran se completan con las noticias publicadas más recientes que no estén en el bloque.
      const inBlock = new Set(items.map((i) => i.noteId))
      const candidates = [...data.notes].filter((n) => isLive(n, now) && !inBlock.has(n.id)).sort((x, y) => Date.parse(y.date) - Date.parse(x.date))
      for (const note of candidates.slice(0, Math.min(missing, capacity - items.length))) {
        base = appendGridItem(base, note.id)
        added++
      }
    }
    if (commit(applyPreset(base, presetId), { ...config, preset: presetId, tablet: config.tablet === 'personalizado' ? 'igual' : config.tablet, mobile: config.mobile === 'personalizado' ? 'apilado' : config.mobile })) {
      toast.info(`Se aplicó “${preset.label}”${added > 0 ? `. Se agregaron ${added} ${added === 1 ? 'noticia publicada reciente' : 'noticias publicadas recientes'} para completar las posiciones: podés cambiarlas` : ''}.`)
    }
  }

  const setMode = (target: 'tablet' | 'mobile', next: ResponsiveMode) => {
    let nextItems = items
    if (next === 'personalizado') {
      // Arranca desde lo que se ve ahora en ese tamaño; después se edita sin tocar escritorio.
      const start = effectiveLayout(items, config, target).cells
      nextItems = items.map((i) => (i.layout ? { ...i, layout: { ...i.layout, [target]: start.get(i.id!) } } : i))
    }
    commit(nextItems, { ...config, [target]: next })
  }

  const addNote = (noteId: string) => {
    if (items.some((i) => i.noteId === noteId)) {
      toast.error('Esa noticia ya está en el bloque. Para repetir su formato, usá “Duplicar”.')
      return
    }
    if (items.length >= capacity) {
      toast.error(`El bloque admite hasta ${capacity} noticias (cambialo en el editor del objeto).`)
      return
    }
    const next = appendGridItem(items, noteId)
    if (manual(next)) {
      setSelectedId(next[next.length - 1].id!)
      toast.success('Noticia agregada en el primer lugar libre.')
    }
  }

  const replaceNote = (id: string, noteId: string) => {
    if (items.some((i) => i.noteId === noteId && i.id !== id)) {
      toast.error('Esa noticia ya está en otra posición del bloque.')
      return
    }
    // Se conserva la presentación del elemento; los textos de portada eran de la noticia anterior.
    if (manual(items.map((i) => (i.id === id ? { id: i.id, layout: i.layout, noteId } : i)))) toast.success('Se cambió la noticia de esa posición.')
  }

  const duplicate = (item: PortadaItem) => {
    if (items.length >= capacity) {
      toast.error(`El bloque admite hasta ${capacity} noticias.`)
      return
    }
    const next = appendGridItem(items, item.noteId, item)
    if (manual(next)) {
      setSelectedId(next[next.length - 1].id!)
      toast.info('Se duplicó el elemento con la misma presentación. Usá “Cambiar noticia” para elegir otra.')
    }
  }

  const remove = (id: string) => {
    if (manual(items.filter((i) => i.id !== id))) {
      setSelectedId(null)
      toast.info('Se quitó la noticia del bloque (la noticia original no cambia).')
    }
  }

  const reflow = () => {
    applyCells(new Map(compactCells([...effective.cells] as CellEntry[])))
    toast.info('Se reacomodaron las noticias hacia arriba.')
  }

  const undoBlock = () => {
    const prev = savedItems ?? []
    commit(prev, savedConfig ?? DEFAULT_BLOCK_CONFIG)
    setSelectedId(null)
    toast.info('Se deshicieron los cambios sin guardar de este bloque.')
  }

  const restoreInitial = async () => {
    const ok = await confirm({
      title: 'Restaurar layout inicial',
      message: `Se volverá a la plantilla “${LAYOUT_PRESETS[config.initialPreset].label}” con las noticias actuales, y tablet y móvil a sus valores por defecto. Se pierde la presentación personalizada.`,
      confirmLabel: 'Restaurar',
      tone: 'primary',
    })
    if (!ok) return
    commit(applyPreset(items, config.initialPreset), { ...config, preset: config.initialPreset, tablet: 'igual', mobile: 'apilado' })
    toast.info('Se restauró el layout inicial.')
  }

  const usage = rowUsage([...effective.cells.values()])
  const canvasWidth = BREAKPOINTS[bp].canvasWidth

  return (
    // Por debajo de 1024 px el panel de propiedades pasa debajo de la grilla (guía §12).
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <div className="min-w-0 flex-1 lg:overflow-y-auto">
        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <Link to={`/portada/contenido?pagina=${page.slug}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                <ArrowLeft className="size-4" aria-hidden /> Volver a Modo Contenido
              </Link>
              <h2 className="mt-1 truncate text-base font-bold text-ink" data-testid="layout-title">
                Layout de “{object.name}” · {page.name}
              </h2>
              <p className="text-xs text-ink-secondary">
                {items.length} de {capacity} noticias · {config.preset === 'personalizado' ? 'distribución personalizada' : `plantilla “${LAYOUT_PRESETS[config.preset].label}”`}
                {blockDirty && <span className="ml-1 font-semibold text-warning-ink">· cambios sin guardar en este bloque</span>}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setPicker({ kind: 'add' })} disabled={items.length >= capacity || selection.mode === 'automatico'} data-testid="layout-add">
                <Plus className="size-4" aria-hidden /> Agregar noticia
              </Button>
              <Button onClick={undoBlock} disabled={!blockDirty} title="Vuelve este bloque a lo último guardado">
                <Undo2 className="size-4" aria-hidden /> Deshacer cambios del bloque
              </Button>
              <Button onClick={() => void restoreInitial()} data-testid="layout-restore">
                <RotateCcw className="size-4" aria-hidden /> Restaurar layout inicial
              </Button>
            </div>
          </div>

          {selection.mode !== 'manual' && (
            <Notice tone="info" data-testid="layout-selection-notice">
              {selection.mode === 'automatico'
                ? `Bloque automático (${describeSelection(selection, labelOf)}): las noticias salen de los filtros y ocupan los lugares libres, en orden. Para fijar noticias con posición propia, cambiá el modo a Mixto en el editor del objeto.`
                : `Bloque mixto (${describeSelection(selection, labelOf)}): acá ubicás las ${items.length} fijadas; las automáticas completan hasta ${capacity} en los lugares libres.`}
            </Notice>
          )}
          <section aria-label="Plantillas de distribución" className="rounded-lg border border-line-soft bg-white p-3 shadow-sm">
            <h3 className="mb-2 text-xs font-semibold text-ink-secondary">Plantillas (se aplican en escritorio y después se pueden modificar)</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
              {(Object.keys(LAYOUT_PRESETS) as LayoutPresetId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => applyTemplate(id)}
                  aria-pressed={config.preset === id}
                  data-testid={`preset-${id}`}
                  className={`flex flex-col gap-1.5 rounded-md p-2 text-left ring-1 ring-inset transition-colors ${config.preset === id ? 'bg-primary-soft ring-primary' : 'ring-line-soft hover:bg-canvas'}`}
                >
                  <PresetThumb widths={LAYOUT_PRESETS[id].widths} />
                  <span className="text-xs font-semibold text-ink">{LAYOUT_PRESETS[id].label}</span>
                  <span className="text-[11px] text-ink-secondary tabular-nums">{LAYOUT_PRESETS[id].widths.join(' + ')}</span>
                </button>
              ))}
            </div>
          </section>

          <section aria-label="Grilla" className="rounded-lg border border-line-soft bg-white p-3 shadow-sm">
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
                      data-testid={`bp-${b}`}
                      className={`inline-flex h-8 items-center gap-1.5 rounded px-3 text-sm font-semibold ${bp === b ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
                    >
                      <Icon className="size-4" aria-hidden /> {BREAKPOINTS[b].label}
                      <span className="hidden text-[11px] font-normal text-ink-secondary lg:inline">{BREAKPOINTS[b].hint}</span>
                    </button>
                  )
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {bp !== 'desktop' && (
                  <label className="flex items-center gap-2 text-xs font-semibold text-ink-2">
                    Distribución en {BREAKPOINTS[bp].label.toLowerCase()}
                    <Select value={config[bp]} onChange={(e) => setMode(bp, e.target.value as ResponsiveMode)} className="w-48" aria-label={`Distribución en ${BREAKPOINTS[bp].label}`} data-testid="bp-mode">
                      {(Object.keys(RESPONSIVE_MODES) as ResponsiveMode[]).map((m) => (
                        <option key={m} value={m}>
                          {RESPONSIVE_MODES[m].label}
                        </option>
                      ))}
                    </Select>
                  </label>
                )}
                {editable && (
                  <Button size="sm" variant="ghost" onClick={reflow} title="Sube las noticias para cerrar huecos verticales">
                    <AlignVerticalJustifyStart className="size-3.5" aria-hidden /> Reacomodar
                  </Button>
                )}
              </div>
            </div>
            {bp !== 'desktop' && <p className="mb-2 text-xs text-ink-secondary">{RESPONSIVE_MODES[config[bp]].help}</p>}
            {effective.fallback && (
              <Notice tone="warning" className="mb-2">
                La configuración de {BREAKPOINTS[bp].label.toLowerCase()} no es válida ({effective.fallback}): se muestra apilada. La distribución de escritorio no cambia.
              </Notice>
            )}

            <div className="overflow-x-auto">
              <div className="mx-auto" style={{ width: canvasWidth ?? '100%', maxWidth: canvasWidth ? undefined : 1100 }}>
                <BlockFrame design={design} objectId={objectId} objectName={object.name} pageId={page.id} doc={data} breakpoint={bp} siteBackground={settings.theme.light.background} clip={false} testId="layout-frame">
                <div className="mb-1 grid grid-cols-12 text-center text-[10px] font-semibold text-site-text-secondary tabular-nums" aria-hidden>
                    {Array.from({ length: GRID_COLUMNS }, (_, i) => (
                      <span key={i}>{i + 1}</span>
                    ))}
                  </div>
                  {resolved.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line py-12 text-sm text-ink-secondary">
                      El bloque no tiene noticias. Elegí una plantilla o agregá noticias.
                    </div>
                  ) : editable ? (
                    <LayoutGrid items={resolved} cells={effective.cells} selectedId={selectedId} onSelect={setSelectedId} onChange={applyCells} version={version} />
                  ) : (
                    <div className={`rounded-md p-1.5 ${design.appearance.backgroundColor ? '' : 'bg-canvas'}`} data-testid="layout-readonly">
                      <BlockGridView items={resolved} config={config} breakpoint={bp} />
                    </div>
                  )}
                </BlockFrame>
              </div>
            </div>
            {!editable && <p className="mt-2 text-xs text-ink-secondary">Elegí “Personalizado” para mover y redimensionar las noticias en este tamaño.</p>}
            {resolved.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Uso de columnas por fila" data-testid="row-usage">
                {usage.map((r) => (
                  <li key={r.from} className={r.used === GRID_COLUMNS ? 'text-success-ink' : 'text-warning-ink'}>
                    {r.from === r.to ? `Fila ${r.from + 1}` : `Filas ${r.from + 1}–${r.to + 1}`}: {r.used}/{GRID_COLUMNS} columnas
                    {r.used < GRID_COLUMNS && ` · hueco de ${GRID_COLUMNS - r.used}`}
                  </li>
                ))}
              </ul>
            )}
          </section>
          {selection.mode !== 'manual' && (
            <section aria-label="Resultado con las automáticas" className="rounded-lg border border-line-soft bg-white p-3 shadow-sm" data-testid="layout-auto-result">
              <h3 className="mb-2 text-xs font-semibold text-ink-secondary">
                Resultado en {BREAKPOINTS[bp].label.toLowerCase()} con las automáticas ({autoResult.filter((r) => !r.pinned).length}) · solo publicadas
              </h3>
              {autoResult.length > 0 ? (
                <div className="mx-auto" style={{ width: canvasWidth ?? '100%', maxWidth: canvasWidth ? undefined : 1100 }}>
                  <BlockGridView items={autoResult} config={config} breakpoint={bp} />
                </div>
              ) : (
                <p className="text-sm text-ink-secondary">Ninguna noticia cumple la configuración.</p>
              )}
            </section>
          )}
        </div>
      </div>

      {picker ? (
        <div className="relative min-h-[480px] w-full shrink-0 lg:min-h-0 lg:w-80">
          <ContentPicker
            page={page}
            targetObjectId={objectId}
            onTargetChange={() => undefined}
            onClose={() => setPicker(null)}
            focusToken={picker.kind === 'add' ? 1 : 2}
            pickTitle={picker.kind === 'add' ? 'Agregar noticia al bloque' : 'Cambiar noticia'}
            onPick={(noteId) => {
              if (picker.kind === 'add') addNote(noteId)
              else {
                replaceNote(picker.id, noteId)
                setPicker(null)
              }
            }}
          />
        </div>
      ) : (
      <aside className="flex w-full shrink-0 flex-col border-t border-line-soft bg-white lg:w-96 lg:overflow-y-auto lg:border-t-0 lg:border-l" aria-label="Configuración del bloque" data-testid="layout-panel">
        <div role="tablist" aria-label="Configuración del bloque" className="sticky top-0 z-10 flex shrink-0 justify-between overflow-x-auto border-b border-line-soft bg-white px-1">
          {(
            [
              ['contenido', 'Contenido'],
              ['encabezado', 'Encabezado'],
              ['sponsor', 'Sponsor'],
              ['diseno', 'Diseño'],
              ['responsive', 'Responsive'],
            ] as const
          ).map(([id, label]) => {
            const count = id === 'contenido' ? 0 : Object.keys(designErrors).filter((k) => (id === 'encabezado' ? k.startsWith('header.') : id === 'sponsor' ? k.startsWith('sponsor.') : id === 'diseno' ? k.startsWith('appearance.') : false)).length
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                data-testid={`block-tab-${id}`}
                className={`-mb-px shrink-0 border-b-2 px-2 pt-2.5 pb-2 text-[11px] font-semibold whitespace-nowrap ${tab === id ? 'border-primary text-primary' : 'border-transparent text-ink-secondary hover:text-ink'}`}
              >
                {label}
                {count > 0 && <span className="ml-0.5 rounded-full bg-danger-soft px-1 text-[10px] text-danger-ink">{count}</span>}
              </button>
            )
          })}
        </div>
        {tab === 'contenido' ? (
          <div className="p-4" data-testid="design-tab-contenido">
          {!selected || !selectedResolved || !selected.layout ? (
            <div className="text-sm text-ink-secondary">
              <p className="font-semibold text-ink">Ninguna noticia seleccionada</p>
              <p className="mt-1">Hacé clic en una tarjeta para editar su ancho, alto, posición y presentación.</p>
              <ol className="mt-3 space-y-1">
                {ordered.map((i, n) => {
                  const r = resolved.find((x) => x.item.id === i.id)
                  return (
                    <li key={i.id}>
                      <button type="button" className="w-full truncate rounded px-1 py-0.5 text-left text-xs hover:bg-hover" onClick={() => setSelectedId(i.id!)}>
                        {n + 1}. {r ? r.item.tituloPortada || r.note.title : '(noticia eliminada)'}
                      </button>
                    </li>
                  )
                })}
              </ol>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <p className="text-[11px] font-semibold text-ink-secondary">{selectedResolved.note.section}</p>
                <p className="text-sm font-semibold text-ink" data-testid="panel-title">
                  {selectedResolved.item.tituloPortada || selectedResolved.note.title}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setPicker({ kind: 'replace', id: selected.id! })}>
                    <Replace className="size-3.5" aria-hidden /> Cambiar noticia
                  </Button>
                  {/* Abre la noticia original en Contenidos; “Volver” regresa a este editor de layout. */}
                  <Link
                    to={`/contenidos/${selectedResolved.note.id}`}
                    state={{ returnTo: `${location.pathname}${location.search}` }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white px-2.5 text-xs font-semibold text-ink-2 ring-1 ring-line ring-inset hover:bg-hover"
                    data-testid="layout-edit-note"
                  >
                    <FilePenLine className="size-3.5" aria-hidden /> Editar noticia
                  </Link>
                </div>
              </div>
  
              <fieldset className="space-y-3">
                <legend className="mb-1 text-[13px] font-semibold text-ink">
                  Tamaño y posición · {BREAKPOINTS[bp].label.toLowerCase()}
                </legend>
                {!editable && <p className="text-xs text-ink-secondary">En este tamaño la distribución es “{RESPONSIVE_MODES[config[bp as 'tablet' | 'mobile']].label}”.</p>}
                {selectedCell && (
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Ancho (columnas)" htmlFor="cell-w">
                      <TextInput id="cell-w" type="number" min={1} max={GRID_COLUMNS} value={selectedCell.w} disabled={!editable} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeCell(selected.id!, { w: e.target.valueAsNumber })} />
                    </Field>
                    <Field label="Alto (filas)" htmlFor="cell-h">
                      <TextInput id="cell-h" type="number" min={1} max={GRID_MAX_ROWS} value={selectedCell.h} disabled={!editable} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeCell(selected.id!, { h: e.target.valueAsNumber })} />
                    </Field>
                    <Field label="Columna inicial" htmlFor="cell-x">
                      <TextInput id="cell-x" type="number" min={1} max={GRID_COLUMNS - selectedCell.w + 1} value={selectedCell.x + 1} disabled={!editable} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeCell(selected.id!, { x: e.target.valueAsNumber - 1 })} />
                    </Field>
                    <Field label="Fila" htmlFor="cell-y">
                      <TextInput id="cell-y" type="number" min={1} value={selectedCell.y + 1} disabled={!editable} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && changeCell(selected.id!, { y: e.target.valueAsNumber - 1 })} />
                    </Field>
                  </div>
                )}
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => swap(selected.id!, -1)} disabled={!editable || ordered[0]?.id === selected.id} data-testid="move-before">
                    <ArrowLeft className="size-3.5" aria-hidden /> Antes
                  </Button>
                  <Button size="sm" onClick={() => swap(selected.id!, 1)} disabled={!editable || ordered[ordered.length - 1]?.id === selected.id} data-testid="move-after">
                    Después <ArrowRight className="size-3.5" aria-hidden />
                  </Button>
                </div>
              </fieldset>
  
              <fieldset className="space-y-3">
                <legend className="mb-1 text-[13px] font-semibold text-ink">Presentación (todos los tamaños)</legend>
                <Field label="Tamaño del título" htmlFor="tile-title-size" hint="Solo en este bloque. Los tamaños son los de la escala de títulos de General.">
                  <Select id="tile-title-size" value={selected.titleSize ?? ''} onChange={(e) => setTitleSize(selected.id!, (e.target.value || undefined) as PromoTitleSize | undefined)} data-testid="tile-title-size">
                    <option value="">{selectedResolved?.note.promo?.titleSize ? `El de la promo: ${PROMO_TITLE_SIZES[selectedResolved.note.promo.titleSize].label}` : 'El del bloque'}</option>
                    {(Object.keys(PROMO_TITLE_SIZES) as PromoTitleSize[]).map((t) => (
                      <option key={t} value={t}>
                        {PROMO_TITLE_SIZES[t].label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Variante" htmlFor="tile-variant">
                  <Select id="tile-variant" value={selected.layout.variant} onChange={(e) => updateTile(selected.id!, { variant: e.target.value as TileLayout['variant'] })}>
                    {(Object.keys(TILE_VARIANTS) as TileLayout['variant'][]).map((v) => (
                      <option key={v} value={v}>
                        {TILE_VARIANTS[v]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Proporción de la imagen" htmlFor="tile-aspect">
                  <Select id="tile-aspect" value={selected.layout.aspect} onChange={(e) => updateTile(selected.id!, { aspect: e.target.value as TileLayout['aspect'] })}>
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
                    const show = selected.layout!.show
                    // Siempre queda visible el título o la imagen: una tarjeta vacía no tiene sentido.
                    const last = (key === 'title' && !show.image) || (key === 'image' && !show.title)
                    return <Checkbox key={key} label={label} checked={show[key]} disabled={show[key] && last} onChange={(e) => updateTile(selected.id!, { show: { ...show, [key]: e.target.checked } })} />
                  })}
                </div>
                <p className="text-xs text-ink-secondary">Cambia solo cómo se muestra en este bloque: la noticia original no se modifica.</p>
              </fieldset>
  
              <div className="flex flex-wrap gap-2 border-t border-line-soft pt-3">
                <Button size="sm" onClick={() => duplicate(selected)} disabled={items.length >= capacity} data-testid="layout-duplicate">
                  <Copy className="size-3.5" aria-hidden /> Duplicar
                </Button>
                <Button size="sm" variant="danger" onClick={() => remove(selected.id!)} data-testid="layout-remove">
                  <Trash2 className="size-3.5" aria-hidden /> Quitar del bloque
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
            onChange={setDesign}
            doc={data}
            objectName={object.name}
            siteBackground={settings.theme.light.background}
            dirty={designDirty}
            onDiscard={() => {
              setDesign(savedPage?.blockDesigns?.[objectId] ? savedDesign : null)
              toast.info('Se descartaron los cambios de diseño de este bloque.')
            }}
            onSave={outlet?.openSave}
            config={config}
            onMode={setMode}
            bp={bp}
            onBreakpoint={setBp}
          />
        )}
      </aside>
      )}

    </div>
  )
}
