// /disenos-notas/:templateId y /disenos-secciones/:templateId · Editor visual de una plantilla de
// nota (ADR 0010) o de sección (ADR 0020). Es el mismo editor: cambian el catálogo y el ejemplo.
// Tres zonas: catálogo de elementos, lienzo (la misma vista que el lector, con marcos de edición) y
// propiedades. El borrador vive acá con deshacer/rehacer; se guarda al confirmar.
import { AlertTriangle, ArrowLeft, Copy, Eye, LayoutPanelTop, Monitor, Pencil, Plus, Redo2, Save, Smartphone, Tablet, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { Link, Navigate, useBlocker, useNavigate, useParams } from 'react-router-dom'
import { Button, IconButton } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { Select } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { PendingDot } from '../../components/ui/PendingDot'
import { useToast } from '../../components/ui/toastContext'
import { uid } from '../../lib/ids'
import { useElementWidth } from '../../lib/useElementWidth'
import { useBanners } from '../banners/bannersStoreContext'
import { isLive } from '../contenidos/selectors'
import { useContenidos } from '../contenidos/contenidosStoreContext'
import type { Note } from '../contenidos/types'
import { useSettings } from '../general/settingsStoreContext'
import { BREAKPOINTS, catalogFor, ELEMENT_GROUPS, ELEMENT_TYPES, type CatalogEntry } from './catalog'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import type { Category } from '../taxonomy/types'
import { sectionSubject, templateEditorPath } from './section'
import { historyReducer, initHistory } from './editor/history'
import { PropertiesPanel, type Selection } from './editor/PropertiesPanel'
import { NoteStructureEditor } from './editor/NoteStructureEditor'
import { addRegionGridCell, canonicalJson, createElement, createRegion, findElement, freeRegionCell, insertElement, insertRegion, moveElement, regionContainers, removeElement, setRegionGridCells, updateRegion } from './model'
import { useNoteTemplates } from './noteTemplatesStoreContext'
import { NoteTemplateView, type TemplateEditorHooks } from './NoteTemplateView'
import type { Breakpoint, NoteTemplate } from './types'
import { useModules } from '../reutilizables/modulesStoreContext'
import { noteTemplateAnchors } from '../reutilizables/sync'
import { validateTemplate, type TemplateIssue } from './validation'
import { BlockFrame } from '../portada/BlockFrame'
import { compactCells, effectiveLayout, validateCells, type CellEntry } from '../portada/blockLayout'
import { BREAKPOINTS as GRID_BREAKPOINTS, GRID_COLUMNS, GRID_MAX_ROWS, RESPONSIVE_MODES } from '../portada/catalog'
import { GridCanvas } from '../portada/GridCanvas'
import { GridCellsView, type GridCellEntry } from '../portada/BlockGridView'
import { LAYOUT_ROW_HEIGHT } from '../portada/LayoutGrid'
import type { GridCell, ResponsiveMode } from '../portada/types'
import { usePortada } from '../portada/portadaStoreContext'

type Drag = { kind: 'new'; entry: CatalogEntry } | { kind: 'move'; id: string }
const BP_ICON: Record<Breakpoint, typeof Monitor> = { desktop: Monitor, tablet: Tablet, mobile: Smartphone }
const BP_HIDDEN: Record<Breakpoint, string> = { desktop: 'escritorio', tablet: 'tablet', mobile: 'móvil' }

/** Comparación sin las fechas (guardar actualiza la fecha de modificación). */
const comparable = (t: NoteTemplate) => canonicalJson({ ...t, createdAt: '', updatedAt: '' })

/** Nota de ejemplo: una publicada con imagen, volanta, bajada y tags (la más completa y reciente). */
function pickSample(notes: Note[]): Note | null {
  const score = (n: Note) => (n.image ? 4 : 0) + (n.volanta ? 2 : 0) + (n.copete ? 2 : 0) + Math.min(n.tags.length, 3) + (isLive(n) ? 8 : 0)
  return [...notes].sort((a, b) => score(b) - score(a) || Date.parse(b.date) - Date.parse(a.date))[0] ?? null
}

/** Sección de ejemplo: la categoría activa con más notas publicadas (mejor si tiene subsecciones). */
function pickSampleSection(categories: Category[], notes: Note[]): Category | null {
  const live = notes.filter((n) => isLive(n))
  const score = (c: Category) => live.filter((n) => n.categoryId === c.id).length * 2 + (categories.some((x) => x.parentId === c.id) ? 3 : 0) + (c.active ? 5 : 0)
  return [...categories].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name, 'es'))[0] ?? null
}

export function NoteTemplateEditorPage({ kind = 'articulo' }: { kind?: NoteTemplate['pageType'] }) {
  const { templateId } = useParams()
  const { templates } = useNoteTemplates()
  const template = templates.find((t) => t.id === templateId)
  const list = kind === 'seccion' ? { to: '/disenos-secciones', label: 'Diseño de secciones' } : { to: '/disenos-notas', label: 'Diseño de notas' }
  if (!template) {
    return (
      <div className="p-10 text-sm text-ink-secondary">
        No existe la plantilla.{' '}
        <Link to={list.to} className="font-medium text-primary underline">
          Volver a {list.label}
        </Link>
      </div>
    )
  }
  // Una plantilla abierta desde la ruta de la otra clase va a la suya.
  if (template.pageType !== kind) return <Navigate to={templateEditorPath(template)} replace />
  return <Editor key={template.id} saved={template} />
}

function Editor({ saved }: { saved: NoteTemplate }) {
  const { saveTemplate, duplicateTemplate, defaultId, defaultSectionId } = useNoteTemplates()
  const { data: portadaDoc } = usePortada()
  const { notes } = useContenidos()
  const { categories } = useTaxonomy()
  const isSection = saved.pageType === 'seccion'
  const listPath = isSection ? '/disenos-secciones' : '/disenos-notas'
  const isDefault = saved.id === (isSection ? defaultSectionId : defaultId)
  const catalog = useMemo(() => catalogFor(saved.pageType), [saved.pageType])
  const [sectionId, setSectionId] = useState(() => pickSampleSection(categories, notes)?.id ?? '')
  const subject = useMemo(() => (isSection ? sectionSubject(sectionId, categories) ?? sectionSubject(pickSampleSection(categories, notes)?.id ?? '', categories) : null), [isSection, sectionId, categories, notes])
  const { saved: settings } = useSettings()
  const { positions } = useBanners()
  const confirm = useConfirm()
  const toast = useToast()
  const navigate = useNavigate()

  const [history, dispatch] = useReducer(historyReducer, saved, initHistory)
  const draft = history.present
  const apply = useCallback((fn: (t: NoteTemplate) => NoteTemplate, key?: string) => dispatch({ type: 'apply', fn, key, at: Date.now() }), [])
  const [selection, setSelection] = useState<Selection>({ kind: 'page' })
  const [view, setView] = useState<'editar' | 'vista-previa'>('editar')
  const [bp, setBp] = useState<Breakpoint>('desktop')
  const [gridEditorRegionId, setGridEditorRegionId] = useState<string | null>(null)
  const [structureOpen, setStructureOpen] = useState(false)
  const [sampleId, setSampleId] = useState(() => pickSample(notes)?.id ?? '')
  const sample = notes.find((n) => n.id === sampleId) ?? pickSample(notes)
  const [issuesOpen, setIssuesOpen] = useState<null | 'review' | 'save'>(null)
  const leaving = useRef(false)

  const dirty = comparable(draft) !== comparable(saved)

  // Módulos reutilizables (ADR 0019): las colocaciones de este borrador se conservan mientras esté abierto.
  const { reportDraft } = useModules()
  const draftKey = `nota:${saved.id}`
  useEffect(() => {
    reportDraft(draftKey, noteTemplateAnchors([draft]))
  }, [reportDraft, draftKey, draft])
  useEffect(() => () => reportDraft(draftKey, null), [reportDraft, draftKey])
  const issues = useMemo(() => validateTemplate(draft, settings, positions), [draft, settings, positions])
  const errors = issues.filter((i) => i.level === 'error')

  // La selección puede quedar apuntando a algo que se deshizo o se borró.
  const current: Selection =
    selection.kind === 'element' && !findElement(draft, selection.id) ? { kind: 'page' } : selection.kind === 'region' && !draft.regions.some((r) => r.id === selection.id) ? { kind: 'page' } : selection
  const selectedRegion = current.kind === 'region' ? draft.regions.find((r) => r.id === current.id) : undefined
  const editedGridRegion = gridEditorRegionId ? draft.regions.find((r) => r.id === gridEditorRegionId && r.grid) : undefined

  useEffect(() => {
    if (gridEditorRegionId && !editedGridRegion) setGridEditorRegionId(null)
  }, [gridEditorRegionId, editedGridRegion])

  // ----- Guardar / salir -----
  const doSave = async () => {
    setIssuesOpen(null)
    if (await saveTemplate({ ...draft, name: draft.name.trim() || 'Plantilla sin nombre' })) toast.success(`Se guardó “${draft.name.trim() || 'Plantilla sin nombre'}”.`)
  }
  const save = () => (issues.length ? setIssuesOpen('save') : void doSave())

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    void confirm({ title: 'Salir sin guardar', message: 'Hay cambios en esta plantilla que no se guardaron. Si salís, se pierden.', confirmLabel: 'Salir sin guardar' }).then((ok) => (ok ? blocker.proceed() : blocker.reset()))
  }, [blocker, confirm])
  useEffect(() => {
    if (!dirty) return
    const handler = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  // ----- Teclado: deshacer, rehacer y quitar el elemento seleccionado -----
  const keyState = useRef({ current, draft, view })
  useEffect(() => {
    keyState.current = { current, draft, view }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { current, draft, view } = keyState.current
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, select, [contenteditable="true"]')) return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        dispatch({ type: e.shiftKey ? 'redo' : 'undo' })
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        dispatch({ type: 'redo' })
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && current.kind === 'element' && view === 'editar') {
        e.preventDefault()
        const loc = findElement(draft, current.id)
        apply((t) => removeElement(t, current.id))
        if (loc) setSelection({ kind: 'region', id: loc.region.id })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [apply])

  // ----- Agregar desde el catálogo (clic) -----
  const addFromCatalog = (entry: CatalogEntry) => {
    let target: { columnId: string; index: number } | null = null
    if (current.kind === 'element') {
      const loc = findElement(draft, current.id)
      if (loc) target = { columnId: loc.column.id, index: loc.index + 1 }
    } else if (current.kind === 'region') {
      const col = draft.regions.find((r) => r.id === current.id)
      const first = col ? regionContainers(col)[0] : undefined
      if (first) target = { columnId: first.id, index: first.elements.length }
    }
    const el = createElement(entry.type, uid('el'), entry.preset)
    if (!target) {
      const last = draft.regions[draft.regions.length - 1]
      const first = last ? regionContainers(last)[0] : undefined
      if (first) target = { columnId: first.id, index: first.elements.length }
    }
    if (target) {
      const t = target
      apply((x) => insertElement(x, t.columnId, t.index, el))
    } else {
      const r = createRegion('Región nueva', [12], uid)
      if (r.columns[0]) r.columns[0].elements = [el]
      if (r.grid?.cells[0]) r.grid.cells[0].elements = [el]
      apply((x) => insertRegion(x, 0, r))
    }
    setSelection({ kind: 'element', id: el.id })
  }

  // ----- Arrastrar y soltar (HTML5 nativo, como en Modo Contenido) -----
  const drag = useRef<Drag | null>(null)
  const [dragging, setDragging] = useState(false)
  const [target, setTarget] = useState<{ columnId: string; index: number } | null>(null)
  const startDrag = (e: DragEvent, d: Drag) => {
    e.stopPropagation()
    drag.current = d
    e.dataTransfer.effectAllowed = d.kind === 'new' ? 'copy' : 'move'
    e.dataTransfer.setData('text/plain', d.kind === 'new' ? d.entry.key : d.id)
    window.setTimeout(() => setDragging(true), 0)
  }
  const endDrag = () => {
    drag.current = null
    setDragging(false)
    setTarget(null)
  }
  const indexAt = (e: DragEvent) => {
    const zone = e.currentTarget as HTMLElement
    const items = Array.from(zone.querySelectorAll<HTMLElement>('[data-nt-item]')).filter((n) => n.closest('[data-nt-drop]') === zone)
    for (let i = 0; i < items.length; i++) {
      const r = items[i].getBoundingClientRect()
      if (e.clientY < r.top + r.height / 2) return i
    }
    return items.length
  }
  const dropOn = (columnId: string, index: number) => {
    const d = drag.current
    endDrag()
    if (!d) return
    if (d.kind === 'move') apply((t) => moveElement(t, d.id, columnId, index))
    else {
      const el = createElement(d.entry.type, uid('el'), d.entry.preset)
      apply((t) => insertElement(t, columnId, index, el))
      setSelection({ kind: 'element', id: el.id })
    }
  }

  const Indicator = () => <div className="pointer-events-none my-0.5 h-1 rounded-full bg-primary" data-testid="nt-drop-indicator" aria-hidden />

  const hooks: TemplateEditorHooks = {
    region: (region, node, hiddenHere) => {
      const selected = current.kind === 'region' && current.id === region.id
      return (
        <div
          className={`group/region relative ${selected ? 'z-[1] outline-2 -outline-offset-2 outline-primary' : 'hover:outline-1 hover:-outline-offset-1 hover:outline-primary/50 hover:outline-dashed'}`}
          onClick={(e) => {
            e.stopPropagation()
            setSelection({ kind: 'region', id: region.id })
          }}
          data-testid={`cv-region-${region.id}`}
        >
          <button
            type="button"
            className={`absolute top-1 left-1 z-20 rounded bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-white shadow ${selected ? 'block' : 'opacity-0 group-hover/region:opacity-100 focus-visible:opacity-100'}`}
            onClick={(e) => {
              e.stopPropagation()
              setSelection({ kind: 'region', id: region.id })
            }}
            data-testid={`cv-region-tag-${region.id}`}
          >
            Región · {region.name}
          </button>
          {hiddenHere && (
            <p className="absolute top-1 right-1 z-20 rounded bg-warning-soft px-1.5 py-0.5 text-[11px] font-semibold text-warning-ink" data-testid={`cv-region-hidden-${region.id}`}>
              Oculta en {BP_HIDDEN[bp]}
            </p>
          )}
          <div className={hiddenHere ? 'opacity-40' : ''}>{node}</div>
        </div>
      )
    },
    column: (column, _region, children) => {
      const here = target?.columnId === column.id
      return (
        <div
          data-nt-drop={column.id}
          data-testid={`cv-col-${column.id}`}
          className={`min-w-0 rounded-sm ${dragging ? 'outline-1 outline-primary/40 outline-dashed' : ''} ${here ? 'bg-primary-soft/40' : ''}`}
          onDragOver={(e) => {
            if (!drag.current) return
            e.preventDefault()
            e.stopPropagation()
            e.dataTransfer.dropEffect = drag.current.kind === 'new' ? 'copy' : 'move'
            const index = indexAt(e)
            if (!here || target?.index !== index) setTarget({ columnId: column.id, index })
          }}
          onDragLeave={(e) => {
            if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null) && here) setTarget(null)
          }}
          onDrop={(e) => {
            e.preventDefault()
            e.stopPropagation()
            dropOn(column.id, indexAt(e))
          }}
        >
          {children}
          {column.elements.length === 0 && (
            <p className="rounded border border-dashed border-line px-3 py-4 text-center text-xs text-ink-secondary" data-testid={`cv-col-empty-${column.id}`}>
              Columna vacía · arrastrá un elemento acá
            </p>
          )}
          {here && target.index >= column.elements.length && <Indicator />}
        </div>
      )
    },
    element: (el, _region, column, node, hiddenEl) => {
      const selected = current.kind === 'element' && current.id === el.id
      const index = column.elements.findIndex((x) => x.id === el.id)
      const label = ELEMENT_TYPES[el.type].label
      return (
        <div>
          {target?.columnId === column.id && target.index === index && <Indicator />}
          <div
            data-nt-item={el.id}
            data-testid={`cv-el-${el.id}`}
            data-type={el.type}
            draggable
            role="button"
            tabIndex={0}
            aria-label={`${label}${selected ? ' (seleccionado)' : ''}`}
            aria-pressed={selected}
            onDragStart={(e) => startDrag(e, { kind: 'move', id: el.id })}
            onDragEnd={endDrag}
            onClick={(e) => {
              e.stopPropagation()
              setSelection({ kind: 'element', id: el.id })
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                setSelection({ kind: 'element', id: el.id })
              }
            }}
            className={`group/el relative cursor-grab rounded-sm outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary ${selected ? 'outline-2 outline-primary' : 'hover:outline-1 hover:outline-primary/70 hover:outline-dashed'}`}
          >
            <span className={`absolute -top-3 right-1 z-20 rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-white shadow ${selected ? 'block' : 'hidden group-hover/el:block'}`}>{label}</span>
            {hiddenEl && (
              <span className="absolute -top-3 left-1 z-20 rounded bg-warning-soft px-1.5 py-0.5 text-[10px] font-semibold text-warning-ink" data-testid={`cv-el-hidden-${el.id}`}>
                Oculto en {BP_HIDDEN[bp]}
              </span>
            )}
            {/* El contenido no es interactivo en el lienzo: los clics seleccionan el elemento. */}
            <div className={`pointer-events-none ${hiddenEl ? 'opacity-40' : ''}`}>{node}</div>
          </div>
        </div>
      )
    },
  }

  // ----- Lienzo: ancho del tamaño de pantalla elegido, reducido para que entre -----
  const { ref: canvasRef, width: canvasWidth } = useElementWidth<HTMLDivElement>(900)
  const frameWidth = BREAKPOINTS.find((b) => b.id === bp)!.width
  const zoom = Math.min(1, Math.max(0.3, (canvasWidth - 48) / frameWidth))

  const frame = (children: ReactNode, testId: string) => (
    <div style={{ width: frameWidth, zoom }} className="mx-auto overflow-hidden bg-white shadow-md ring-1 ring-line" data-testid={testId} data-frame-width={frameWidth}>
      {children}
    </div>
  )

  const ctx = { template: draft, apply, select: setSelection, settings, positions, notes, sample, makeId: uid, isDefault, openGridEditor: (regionId: string) => setGridEditorRegionId(regionId) }
  /** Página de ejemplo: la nota o la sección elegidas abajo. */
  const subjectProps = isSection ? { section: subject ?? undefined } : { note: sample ?? undefined }
  const ready = isSection ? Boolean(subject) : Boolean(sample)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Barra superior */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line-soft bg-white px-4 py-2">
        <div className="flex min-w-0 items-center gap-3">
          <Link to={listPath} className="inline-flex items-center gap-1 text-sm font-medium text-ink-secondary hover:text-ink" aria-label={`Volver a ${isSection ? 'Diseño de secciones' : 'Diseño de notas'}`}>
            <ArrowLeft className="size-4" aria-hidden /> <span className="hidden lg:inline">Plantillas</span>
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold text-ink" data-testid="nt-title">
              {draft.name || 'Plantilla sin nombre'}
            </h1>
            <p className="text-[11px] text-ink-secondary">
              {isSection ? 'Plantilla de sección' : 'Plantilla de nota (artículo)'}
              {isDefault ? ' · predeterminada' : ''}
              {!draft.active ? ' · desactivada' : ''}
            </p>
          </div>
          {dirty ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-warning-ink" data-testid="nt-dirty">
              <PendingDot /> Cambios sin guardar
            </span>
          ) : (
            <span className="text-xs text-ink-secondary" data-testid="nt-clean">
              Sin cambios
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md bg-hover p-0.5" role="tablist" aria-label="Modo">
            {(['editar', 'vista-previa'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
                data-testid={`nt-view-${v}`}
                className={`inline-flex h-8 items-center gap-1.5 rounded px-3 text-sm font-semibold ${view === v ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
              >
                {v === 'editar' ? <Pencil className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                {v === 'editar' ? 'Editar' : 'Vista previa'}
              </button>
            ))}
          </div>
          <div className="flex rounded-md bg-hover p-0.5" role="radiogroup" aria-label="Tamaño de pantalla">
            {BREAKPOINTS.map((b) => {
              const Icon = BP_ICON[b.id]
              return (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={bp === b.id}
                  aria-label={b.label}
                  title={`${b.label} (${b.width} px)`}
                  onClick={() => setBp(b.id)}
                  data-testid={`nt-bp-${b.id}`}
                  className={`inline-flex size-8 items-center justify-center rounded ${bp === b.id ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
                >
                  <Icon className="size-4" aria-hidden />
                </button>
              )
            })}
          </div>
          <IconButton label="Deshacer (Ctrl+Z)" disabled={history.past.length === 0} onClick={() => dispatch({ type: 'undo' })} data-testid="nt-undo">
            <Undo2 className="size-4" />
          </IconButton>
          <IconButton label="Rehacer (Ctrl+Y)" disabled={history.future.length === 0} onClick={() => dispatch({ type: 'redo' })} data-testid="nt-redo">
            <Redo2 className="size-4" />
          </IconButton>
          <Button size="sm" variant="ghost" onClick={() => setIssuesOpen('review')} data-testid="nt-issues" className={issues.length ? 'text-warning-ink' : ''}>
            <AlertTriangle className="size-4" aria-hidden /> Revisión ({issues.length})
          </Button>
          <Button
            size="sm"
            disabled={dirty}
            title={dirty ? 'Guardá los cambios antes de duplicar' : undefined}
            data-testid="nt-duplicate"
            onClick={async () => {
              const copy = await duplicateTemplate(saved.id)
              if (copy) {
                toast.success(`Se creó “${copy.name}”.`)
                navigate(templateEditorPath(copy))
              }
            }}
          >
            <Copy className="size-4" aria-hidden /> Duplicar
          </Button>
          <Button
            size="sm"
            disabled={!dirty}
            data-testid="nt-discard"
            onClick={async () => {
              const ok = await confirm({ title: 'Descartar cambios', message: 'Se vuelve a la versión guardada de la plantilla.', confirmLabel: 'Descartar' })
              if (ok) {
                dispatch({ type: 'reset', template: saved })
                setSelection({ kind: 'page' })
              }
            }}
          >
            Descartar
          </Button>
          <Button size="sm" variant="primary" disabled={!dirty} onClick={save} data-testid="nt-save">
            <Save className="size-4" aria-hidden /> Guardar
          </Button>
        </div>
      </div>

      {view === 'editar' ? (
        <div className="grid min-h-0 flex-1 grid-cols-[220px_minmax(0,1fr)_340px]">
          {/* Catálogo */}
          <aside className="min-h-0 overflow-y-auto border-r border-line-soft bg-white p-3" aria-label="Elementos" data-testid="nt-catalog">
            <p className="mb-2 text-[11px] text-ink-secondary">Arrastrá un elemento al lienzo, o hacé clic para agregarlo después de lo seleccionado.</p>
            {ELEMENT_GROUPS.map((g) => (
              <div key={g.id} className="mb-3">
                <p className="mb-1 text-[11px] font-bold tracking-wide text-ink-secondary uppercase">{isSection ? (g.sectionLabel ?? g.label) : g.label}</p>
                <ul className="space-y-1">
                  {catalog.filter((e) => e.group === g.id).map((entry) => (
                    <li key={entry.key}>
                      <button
                        type="button"
                        draggable
                        onDragStart={(e) => startDrag(e, { kind: 'new', entry })}
                        onDragEnd={endDrag}
                        onClick={() => addFromCatalog(entry)}
                        title={entry.description}
                        data-testid={`cat-${entry.key.replace(':', '-')}`}
                        className="flex w-full cursor-grab items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-ink-2 ring-1 ring-line-soft ring-inset hover:bg-hover hover:text-ink"
                      >
                        <Plus className="size-3.5 shrink-0 text-ink-secondary" aria-hidden />
                        <span className="min-w-0 truncate">{entry.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </aside>

          {/* Lienzo */}
          <div ref={canvasRef} className="min-h-0 overflow-auto bg-line-soft p-6" onClick={() => setSelection({ kind: 'page' })} data-testid="nt-canvas">
            {structureOpen ? (
              <NoteStructureEditor template={draft} apply={apply} makeId={uid} onDone={() => setStructureOpen(false)} />
            ) : editedGridRegion ? (
              <RegionGridEditor
                templateId={draft.id}
                region={editedGridRegion}
                bp={bp}
                onBreakpoint={setBp}
                settings={settings}
                doc={portadaDoc}
                onBack={() => setGridEditorRegionId(null)}
                onAddCell={() => apply((t) => addRegionGridCell(t, editedGridRegion.id, uid), `region-${editedGridRegion.id}-grid-add`)}
                onMode={(target, mode) => apply((t) => updateRegion(t, editedGridRegion.id, { grid: { ...editedGridRegion.grid!, config: { ...editedGridRegion.grid!.config, [target]: mode } } }), `region-${editedGridRegion.id}-grid-mode-${target}`)}
                onCellsChange={(cells) => apply((t) => setRegionGridCells(t, editedGridRegion.id, bp, cells), `region-${editedGridRegion.id}-grid-cells-${bp}`)}
                toast={toast}
              />
            ) : (
              <>
                <div className="mx-auto mb-3 flex max-w-[1200px] justify-end gap-2">
                  <Button size="sm" onClick={(e) => {
                    e.stopPropagation()
                    setStructureOpen(true)
                  }} data-testid="nt-open-structure">
                    <LayoutPanelTop className="size-4" aria-hidden /> Editar estructura
                  </Button>
                  {selectedRegion?.grid && (
                    <Button size="sm" onClick={(e) => {
                      e.stopPropagation()
                      setGridEditorRegionId(selectedRegion.id)
                    }} data-testid="nt-open-grid-editor">
                      Editar grilla de la región
                    </Button>
                  )}
                </div>
                {ready ? (
                  frame(<NoteTemplateView template={draft} {...subjectProps} notes={notes} settings={settings} breakpoint={bp} mode="template" editor={hooks} testId="nt-canvas-page" />, 'nt-frame')
                ) : (
                  <p className="text-sm text-ink-secondary">{isSection ? 'Para ver el diseño hace falta al menos una categoría.' : 'Para ver el diseño hace falta al menos una noticia en Contenidos.'}</p>
                )}
                <div className="mx-auto mt-3 flex justify-center">
                  <Button
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation()
                      const cell = freeRegionCell(draft, 12)
                      const r = createRegion('Región nueva', [12], uid, { x: cell.x, y: cell.y, span: cell.w, h: cell.h })
                      apply((t) => insertRegion(t, t.regions.length, r))
                      setSelection({ kind: 'region', id: r.id })
                    }}
                    data-testid="nt-add-region"
                  >
                    <Plus className="size-4" aria-hidden /> Agregar región al final
                  </Button>
                </div>
              </>
            )}
          </div>

          {/* Propiedades */}
          <aside className="min-h-0 overflow-y-auto border-l border-line-soft bg-white" aria-label="Propiedades">
            <PropertiesPanel c={ctx} selection={current} />
          </aside>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-3 border-b border-line-soft bg-white px-4 py-2 text-xs text-ink-secondary">
            <span className="font-semibold text-ink">Vista previa</span>
            <span>Con los cambios sin guardar. Los recuadros punteados marcan elementos sin contenido en {isSection ? 'esta sección' : 'esta nota'} (el lector no los ve).</span>
          </div>
          <div ref={canvasRef} className="min-h-0 flex-1 overflow-auto bg-line-soft p-6">
            {ready && frame(<NoteTemplateView template={draft} {...subjectProps} notes={notes} settings={settings} breakpoint={bp} mode="template" testId="nt-preview" />, 'nt-preview-frame')}
          </div>
        </div>
      )}

      {/* Nota o sección de ejemplo */}
      {isSection ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-line-soft bg-white px-4 py-2">
          <label htmlFor="nt-sample-section" className="text-xs font-semibold text-ink-2">
            Sección de ejemplo
          </label>
          <Select id="nt-sample-section" data-testid="nt-sample-section" value={subject?.category.id ?? ''} onChange={(e) => setSectionId(e.target.value)} className="h-8 max-w-md py-1 text-xs">
            {[...categories]
              .sort((a, b) => a.name.localeCompare(b.name, 'es'))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.active ? '' : ' (inactiva)'}
                </option>
              ))}
          </Select>
          <span className="text-[11px] text-ink-secondary">Solo para ver el diseño: la plantilla no guarda contenido. Cada categoría elige su plantilla en Categorías.</span>
        </div>
      ) : (
      <div className="flex flex-wrap items-center gap-2 border-t border-line-soft bg-white px-4 py-2">
        <label htmlFor="nt-sample-note" className="text-xs font-semibold text-ink-2">
          Nota de ejemplo
        </label>
        <Select id="nt-sample-note" data-testid="nt-sample-note" value={sample?.id ?? ''} onChange={(e) => setSampleId(e.target.value)} className="h-8 max-w-md py-1 text-xs">
          {[...notes]
            .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
            .map((n) => (
              <option key={n.id} value={n.id}>
                {n.title || 'Sin título'} ({n.section}
                {isLive(n) ? '' : ', no publicada'})
              </option>
            ))}
        </Select>
        <span className="text-[11px] text-ink-secondary">Solo para ver el diseño: la plantilla no guarda contenido.</span>
      </div>
      )}

      <Modal
        open={issuesOpen !== null}
        title={issuesOpen === 'save' ? 'Revisión antes de guardar' : 'Revisión de la plantilla'}
        onClose={() => setIssuesOpen(null)}
        footer={
          issuesOpen === 'save' ? (
            <>
              <Button onClick={() => setIssuesOpen(null)}>Volver a editar</Button>
              <Button variant="primary" disabled={errors.length > 0} onClick={() => void doSave()} data-testid="nt-save-anyway">
                {errors.length ? 'Corregí los errores para guardar' : 'Guardar igual'}
              </Button>
            </>
          ) : (
            <Button onClick={() => setIssuesOpen(null)}>Cerrar</Button>
          )
        }
      >
        <IssueList
          issues={issues}
          onPick={(i) => {
            if (!i.targetId) return
            setIssuesOpen(null)
            setView('editar')
            setSelection(draft.regions.some((r) => r.id === i.targetId) ? { kind: 'region', id: i.targetId } : { kind: 'element', id: i.targetId })
          }}
        />
      </Modal>
    </div>
  )
}

function IssueList({ issues, onPick }: { issues: TemplateIssue[]; onPick: (i: TemplateIssue) => void }) {
  if (issues.length === 0) return <p className="text-sm text-ink-secondary">No hay avisos. La plantilla está lista.</p>
  return (
    <ul className="space-y-1.5" data-testid="nt-issue-list">
      {issues.map((i, k) => (
        <li key={k} className={`rounded-md px-3 py-2 text-sm ${i.level === 'error' ? 'bg-danger-soft text-danger-ink' : 'bg-warning-soft text-warning-ink'}`} data-testid="nt-issue" data-level={i.level}>
          <strong className="mr-1">{i.level === 'error' ? 'Error:' : 'Aviso:'}</strong>
          {i.message}
          {i.targetId && (
            <button type="button" className="ml-2 text-xs font-semibold underline" onClick={() => onPick(i)}>
              Ver
            </button>
          )}
        </li>
      ))}
      {issues.every((i) => i.level === 'warning') && <li className="pt-1 text-xs text-ink-secondary">Los avisos no impiden guardar.</li>}
    </ul>
  )
}

function RegionGridEditor({
  templateId,
  region,
  bp,
  onBreakpoint,
  settings,
  doc,
  onBack,
  onAddCell,
  onMode,
  onCellsChange,
  toast,
}: {
  templateId: string
  region: NoteTemplate['regions'][number]
  bp: Breakpoint
  onBreakpoint: (bp: Breakpoint) => void
  settings: ReturnType<typeof useSettings>['saved']
  doc: ReturnType<typeof usePortada>['data']
  onBack: () => void
  onAddCell: () => void
  onMode: (target: 'tablet' | 'mobile', mode: ResponsiveMode) => void
  onCellsChange: (cells: Map<string, GridCell>) => void
  toast: ReturnType<typeof useToast>
}) {
  const [selectedId, setSelectedId] = useState<string | null>(region.grid?.cells[0]?.id ?? null)
  const [version, setVersion] = useState(0)
  const grid = region.grid

  useEffect(() => {
    if (!grid?.cells.some((cell) => cell.id === selectedId)) setSelectedId(grid?.cells[0]?.id ?? null)
  }, [grid, selectedId])

  if (!grid) return null

  const items = grid.cells.map((cell) => ({ id: cell.id, noteId: cell.id, layout: cell.layout }))
  const effective = effectiveLayout(items, grid.config, bp)
  const editable = bp === 'desktop' || grid.config[bp] === 'personalizado'

  const applyCells = (cells: Map<string, GridCell>) => {
    const problem = validateCells([...cells])
    if (problem) {
      toast.error(problem.replace('noticias', 'celdas').replace('una noticia', 'una celda'))
      setVersion((v) => v + 1)
      return
    }
    onCellsChange(cells)
  }

  const readonlyEntries: GridCellEntry[] = grid.cells.map((cell, index) => ({
    item: { id: cell.id, noteId: cell.id, layout: cell.layout },
    node: <GridCellCard cell={cell} index={index} compact={false} />,
  }))

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink">Editor de grilla</p>
          <p className="text-xs text-ink-secondary">Usa el mismo Gridstack que Portada para mover y redimensionar celdas. El contenido se sigue cargando en el lienzo de la página.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={onBack}>Volver a la página</Button>
          <Button size="sm" onClick={onAddCell} data-testid="nt-grid-add-cell">
            <Plus className="size-4" aria-hidden /> Agregar celda
          </Button>
        </div>
      </div>

      <section aria-label="Grilla de la región" className="rounded-lg border border-line-soft bg-white p-3">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Tamaño de pantalla" className="flex rounded-md bg-hover p-0.5">
            {(Object.keys(GRID_BREAKPOINTS) as Breakpoint[]).map((key) => {
              const Icon = BP_ICON[key]
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={bp === key}
                  onClick={() => onBreakpoint(key)}
                  data-testid={`nt-grid-bp-${key}`}
                  className={`inline-flex h-8 items-center gap-1.5 rounded px-3 text-sm font-semibold ${bp === key ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
                >
                  <Icon className="size-4" aria-hidden /> {GRID_BREAKPOINTS[key].label}
                </button>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {bp !== 'desktop' && (
              <label className="flex items-center gap-2 text-xs font-semibold text-ink-2">
                Distribución en {GRID_BREAKPOINTS[bp].label.toLowerCase()}
                <Select value={grid.config[bp]} onChange={(e) => onMode(bp, e.target.value as ResponsiveMode)} className="w-48" data-testid="nt-grid-bp-mode">
                  {(Object.keys(RESPONSIVE_MODES) as ResponsiveMode[]).map((mode) => (
                    <option key={mode} value={mode}>
                      {RESPONSIVE_MODES[mode].label}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {editable && (
              <Button size="sm" variant="ghost" onClick={() => applyCells(new Map(compactCells([...effective.cells] as CellEntry[])))}>
                Reacomodar
              </Button>
            )}
          </div>
        </div>

        <BlockFrame design={grid.design} objectId={region.id} objectName={region.name} pageId={templateId} doc={doc} breakpoint={bp} siteBackground={settings.theme.light.background} clip={false} testId="nt-grid-frame">
          <div className="mb-1 grid grid-cols-12 text-center text-2xs font-semibold text-site-text-secondary tabular-nums" aria-hidden>
            {Array.from({ length: GRID_COLUMNS }, (_, i) => (
              <span key={i}>{i + 1}</span>
            ))}
          </div>
          {editable ? (
            <GridCanvas
              items={grid.cells.map((cell, index) => ({
                id: cell.id,
                cell: effective.cells.get(cell.id) ?? cell.layout.desktop,
                label: `Celda ${index + 1}`,
                render: () => <GridCellCard cell={cell} index={index} compact />,
              }))}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onChange={applyCells}
              version={version}
              rowHeight={LAYOUT_ROW_HEIGHT}
              maxRows={GRID_MAX_ROWS}
              testIds={{ grid: 'nt-grid-canvas', item: 'nt-grid-item-', badge: 'nt-grid-badge-' }}
            />
          ) : (
            <div className="rounded-md bg-canvas p-1.5" data-testid="nt-grid-readonly">
              <GridCellsView entries={readonlyEntries} config={grid.config} breakpoint={bp} rowHeight={LAYOUT_ROW_HEIGHT} />
            </div>
          )}
        </BlockFrame>

        {!editable && <p className="mt-2 text-xs text-ink-secondary">Elegí “Personalizado” para mover y redimensionar en este tamaño.</p>}
      </section>
    </div>
  )
}

function GridCellCard({ cell, index, compact }: { cell: NonNullable<NoteTemplate['regions'][number]['grid']>['cells'][number]; index: number; compact: boolean }) {
  const labels = cell.elements.slice(0, compact ? 2 : 4).map((element) => ELEMENT_TYPES[element.type].label)
  return (
    <div className={`flex h-full flex-col rounded border border-dashed border-site-border bg-site-card ${compact ? 'gap-1 p-2' : 'gap-2 p-3'}`}>
      <div className="flex items-center justify-between gap-2">
        <span className={`${compact ? 'text-[11px]' : 'text-xs'} font-semibold text-site-text`}>Celda {index + 1}</span>
        <span className={`${compact ? 'text-[10px]' : 'text-2xs'} text-site-text-secondary`}>
          {cell.elements.length} {cell.elements.length === 1 ? 'elemento' : 'elementos'}
        </span>
      </div>
      {labels.length > 0 ? (
        <div className={`space-y-1 ${compact ? 'text-[10px]' : 'text-[11px]'} text-site-text-secondary`}>
          {labels.map((label, idx) => (
            <div key={`${label}-${idx}`} className="truncate">
              {label}
            </div>
          ))}
          {cell.elements.length > labels.length && <div className="truncate">+ {cell.elements.length - labels.length} más</div>}
        </div>
      ) : (
        <div className={`${compact ? 'text-[10px]' : 'text-xs'} text-site-text-secondary`}>Celda vacía</div>
      )}
    </div>
  )
}
