// /modulos/nuevo y /modulos/:moduleId (ADR 0019): formulario de la definición con vista previa real
// (noticias reales; si no hay, un aviso) y la lista de lugares donde está colocado, con sus ajustes.
import { ArrowLeft, LayoutGrid, Monitor, Save, Smartphone, Split, Tablet, Undo2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useBlocker, useNavigate, useParams } from 'react-router-dom'
import { Button, IconButton } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { Checkbox, Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { Notice } from '../../components/ui/Notice'
import { useToast } from '../../components/ui/toastContext'
import { surfaceClass, tabClass } from '../../components/ui/uiStyles'
import { uid } from '../../lib/ids'
import { useContenidos } from '../contenidos/contenidosStoreContext'
import { SelectionEditor } from '../contenidos/SelectionEditor'
import { useNoteTemplates } from '../notetemplates/noteTemplatesStoreContext'
import { usePortada } from '../portada/portadaStoreContext'
import { useSelectionOptions } from '../taxonomy/useSelectionOptions'
import { BREAKPOINTS, LAYOUT_PRESETS } from '../portada/catalog'
import type { Breakpoint } from '../portada/types'
import { defaultGrid, fillSlots, resizeSlots } from './grid'
import { moduleItems } from './items'
import { ModuleGridEditor } from './ModuleGridEditor'
import { CAPABILITIES, COLUMN_OPTIONS, emptyModule, MODULE_LIMITS, MODULE_TYPES, overriddenKeys, PRESENTATIONS, RATIO_OPTIONS, resolveModuleConfig, syncGridCount, type ModuleErrors } from './model'
import { ModuleView } from './ModuleView'
import { useModules } from './modulesStoreContext'
import { useAccess } from '../usuarios/usuariosStoreContext'
import { placementLabel } from './placementLabel'
import type { CardColumns, CardRatio, ModuleDefinition, ModulePresentation, ModuleType, PlacementOverrides } from './types'

const LAYOUT_LABEL: Record<string, string> = Object.fromEntries(Object.entries(LAYOUT_PRESETS).map(([k, v]) => [k, v.label]))

const OVERRIDE_LABEL: Record<keyof PlacementOverrides, string> = { itemCount: 'cantidad', columns: 'columnas', title: 'título', showTitle: 'mostrar título', showImage: 'imagen', showCopete: 'bajada', showAuthor: 'autor', showDate: 'fecha' }

export function ModuleEditorPage() {
  const { moduleId } = useParams()
  const { moduleById } = useModules()
  const isNew = moduleId === 'nuevo'
  const existing = moduleId ? moduleById.get(moduleId) : undefined
  // La definición nueva se crea una sola vez (el id no cambia mientras se edita).
  const [fresh] = useState(() => emptyModule(uid('mod'), new Date().toISOString()))
  if (!isNew && !existing) return <Navigate to="/modulos" replace />
  const start = existing ?? fresh
  return <Editor key={start.id} initial={start} isNew={isNew} />
}

function Editor({ initial, isNew }: { initial: ModuleDefinition; isNew: boolean }) {
  const { saveModule, usage, detachPlacement, moduleById } = useModules()
  const canCode = useAccess().can('modulos.codigo')
  const { notes } = useContenidos()
  const { savedDoc } = usePortada()
  const { templates: noteTemplates } = useNoteTemplates()
  const { options } = useSelectionOptions()
  const toast = useToast()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const [m, setM] = useState<ModuleDefinition>(initial)
  const [base, setBase] = useState<ModuleDefinition>(initial)
  const [errors, setErrors] = useState<ModuleErrors>({})
  const [persisted, setPersisted] = useState(!isNew)
  const dirty = !persisted || JSON.stringify(m) !== JSON.stringify(base)
  const placements = usage.get(m.id) ?? []

  // Salir con cambios sin guardar pide confirmación (un módulo nuevo sin tocar sale sin preguntar).
  const changed = JSON.stringify(m) !== JSON.stringify(base)
  const savingRef = useRef(false)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => changed && !savingRef.current && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    void confirm({ title: 'Salir sin guardar', message: 'El módulo tiene cambios sin guardar. Si salís, se pierden.', confirmLabel: 'Salir sin guardar' }).then((ok) => (ok ? blocker.proceed() : blocker.reset()))
  }, [blocker, confirm])
  useEffect(() => {
    savingRef.current = false
  }, [base])

  const set = <K extends keyof ModuleDefinition>(k: K, v: ModuleDefinition[K]) => setM((x) => ({ ...x, [k]: v }))
  const setDisplay = (patch: Partial<ModuleDefinition['display']>) => setM((x) => ({ ...x, display: { ...x.display, ...patch } }))
  const setStyle = (patch: Partial<ModuleDefinition['style']>) => setM((x) => ({ ...x, style: { ...x.style, ...patch } }))

  const resolved = useMemo(() => resolveModuleConfig(m), [m])
  const items = useMemo(() => moduleItems(resolved, notes, { site: true }), [resolved, notes])
  const isGrid = m.presentation === 'grid' && Boolean(m.grid)
  const [view, setView] = useState<'datos' | 'grilla'>('datos')
  const [previewBp, setPreviewBp] = useState<Breakpoint>('desktop')
  const bySlot = useMemo(() => (m.grid ? fillSlots(m.grid.slots, notes, resolved.selection, { pinned: resolved.pinned, site: true }).bySlot : new Map()), [m.grid, notes, resolved])

  /** Grilla: la presentación nueva arranca con una posición por noticia; la cantidad sigue a las posiciones. */
  const setPresentation = (presentation: ModulePresentation) =>
    setM((x) => syncGridCount({ ...x, presentation, ...(presentation === 'grid' && !x.grid ? { grid: defaultGrid(x.news.selection.limit) } : {}) }))
  const setSelection = (selection: ModuleDefinition['news']['selection']) =>
    setM((x) => {
      if (x.presentation === 'grid' && x.grid && selection.limit !== x.news.selection.limit) {
        const grid = resizeSlots(x.grid, selection.limit)
        return syncGridCount({ ...x, grid, news: { ...x.news, selection } })
      }
      return { ...x, news: { ...x.news, selection } }
    })

  const save = async () => {
    const r = await saveModule(m, { canCode })
    if (!r.ok) {
      setErrors(r.errors)
      toast.error('No se guardó: revisá los campos marcados.')
      return
    }
    setErrors({})
    setBase(m)
    toast.success(isNew && !persisted ? `Se creó “${m.name}”. Colocalo desde Portada (Modo Template) o Diseño de notas.` : placements.length ? `Cambios guardados: se ven en ${placements.length} ${placements.length === 1 ? 'lugar' : 'lugares'}.` : 'Cambios guardados.')
    if (!persisted) {
      setPersisted(true)
      savingRef.current = true
      navigate(`/modulos/${m.id}`, { replace: true })
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line-soft bg-white px-4 py-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <Link to="/modulos" className="inline-flex items-center gap-1 text-sm font-medium text-ink-secondary hover:text-ink" aria-label="Volver a Módulos">
            <ArrowLeft className="size-4" aria-hidden /> <span className="hidden sm:inline">Módulos</span>
          </Link>
          <span className="h-5 w-px bg-line-soft" aria-hidden />
          <h1 className="truncate text-base font-bold text-ink sm:text-lg" data-testid="module-editor-title">
            {persisted ? m.name || 'Sin nombre' : 'Nuevo módulo'}
          </h1>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span role="status" className={`text-xs font-medium ${dirty ? 'text-warning-ink' : 'text-success-ink'}`} data-testid="module-status">
            {dirty ? (persisted ? 'Cambios sin guardar' : 'Sin guardar') : 'Guardado'}
          </span>
          {persisted && (
            <Button onClick={() => setM(base)} disabled={!dirty}>
              <Undo2 className="size-4" aria-hidden /> Descartar
            </Button>
          )}
          <Button variant="primary" onClick={() => void save()} disabled={!dirty} data-testid="module-save">
            <Save className="size-4" aria-hidden /> {persisted ? 'Guardar' : 'Crear módulo'}
          </Button>
        </div>
      </div>

      {isGrid && (
        <nav className="flex gap-1 border-b border-line-soft bg-white px-4 sm:px-5" aria-label="Partes del módulo">
          <button type="button" className={tabClass(view === 'datos')} aria-current={view === 'datos' ? 'page' : undefined} onClick={() => setView('datos')} data-testid="module-view-datos">
            Datos y noticias
          </button>
          <button type="button" className={tabClass(view === 'grilla')} aria-current={view === 'grilla' ? 'page' : undefined} onClick={() => setView('grilla')} data-testid="module-view-grilla">
            Grilla y diseño{errors.grid ? ' (revisar)' : ''}
          </button>
        </nav>
      )}
      {isGrid && view === 'grilla' ? (
        <ModuleGridEditor grid={m.grid!} onChange={(grid) => setM((x) => syncGridCount({ ...x, grid }))} bySlot={bySlot} notes={notes} canCode={canCode} objectName={m.display.title || m.name || 'Nuevo módulo'} error={errors.grid} />
      ) : (
      <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:overflow-hidden">
        <div className="space-y-4 bg-canvas p-5 lg:overflow-y-auto" data-testid="module-form">
          <section className={`space-y-4 p-4 ${surfaceClass}`} aria-label="Datos del módulo">
            <Field label="Nombre" htmlFor="module-name" error={errors.name} hint="Para encontrarlo en la biblioteca y al colocarlo. Es también el título si no ponés otro.">
              <TextInput id="module-name" value={m.name} maxLength={MODULE_LIMITS.name} onChange={(e) => set('name', e.target.value)} aria-invalid={Boolean(errors.name)} placeholder="Por ejemplo, Últimas noticias" />
            </Field>
            <Field label="Descripción" htmlFor="module-description" error={errors.description} hint="Opcional. Para quien lo coloque: qué muestra y dónde conviene usarlo.">
              <TextArea id="module-description" rows={2} value={m.description} maxLength={MODULE_LIMITS.description} onChange={(e) => set('description', e.target.value)} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Tipo" htmlFor="module-type" error={errors.type} hint={MODULE_TYPES[m.type].description}>
                <Select id="module-type" value={m.type} onChange={(e) => set('type', e.target.value as ModuleType)}>
                  {(Object.keys(MODULE_TYPES) as ModuleType[]).map((t) => (
                    <option key={t} value={t} disabled={!MODULE_TYPES[t].available}>
                      {MODULE_TYPES[t].label}
                      {MODULE_TYPES[t].available ? '' : ' (próximamente)'}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Presentación" htmlFor="module-presentation" error={errors.presentation} hint={PRESENTATIONS[m.presentation].description}>
                <Select id="module-presentation" value={m.presentation} onChange={(e) => setPresentation(e.target.value as ModulePresentation)}>
                  {(Object.keys(PRESENTATIONS) as ModulePresentation[]).map((p) => (
                    <option key={p} value={p} disabled={!PRESENTATIONS[p].available}>
                      {PRESENTATIONS[p].label}
                      {PRESENTATIONS[p].available ? '' : ' (próximamente)'}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <p className="text-xs text-ink-secondary" data-testid="module-capabilities">
              Capacidades: {m.capabilities.map((c) => CAPABILITIES[c].label).join(', ')}. Se arma con piezas registradas: no admite HTML ni código.
            </p>
            <Checkbox label="Activo (desactivado, no se muestra en ningún lugar del sitio)" checked={m.active} onChange={(e) => set('active', e.target.checked)} data-testid="module-active" />
          </section>

          <section className={`space-y-3 p-4 ${surfaceClass}`} aria-label="Noticias">
            <h2 className="text-sm font-semibold text-ink">Noticias</h2>
            <p className="text-xs text-ink-secondary">Las elige el motor de selección. “La del lugar” toma la sección de la página o de la nota donde está colocado.</p>
            <SelectionEditor idPrefix="module" value={m.news.selection} onChange={setSelection} options={options} context={{ section: 'La del lugar donde se muestra' }} pinnedCount={m.news.pinned.length} limitLabel={isGrid ? 'Cantidad de noticias (= posiciones de la grilla)' : 'Cantidad de elementos'} limitId="module-count" errors={errors.itemCount ? { limit: errors.itemCount } : {}} />
            {m.news.selection.mode !== 'automatico' && (
              <div>
                <p className="mb-1 text-xs font-semibold text-ink-2">Noticias fijadas (en este orden, en todos los lugares)</p>
                <ol className="mb-2 space-y-1" data-testid="module-pinned">
                  {m.news.pinned.map((id, k) => (
                    <li key={id} className="flex items-center gap-1.5 rounded bg-canvas px-2 py-1 text-xs">
                      <span className="w-4 text-right text-ink-secondary">{k + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-ink">{notes.find((n) => n.id === id)?.title ?? '(noticia eliminada)'}</span>
                      <IconButton label="Quitar noticia fijada" onClick={() => set('news', { ...m.news, pinned: m.news.pinned.filter((x) => x !== id) })}>
                        <X className="size-3.5" />
                      </IconButton>
                    </li>
                  ))}
                </ol>
                <Select value="" onChange={(e) => e.target.value && set('news', { ...m.news, pinned: [...m.news.pinned, e.target.value] })} aria-label="Fijar una noticia" className="text-xs" data-testid="module-pin">
                  <option value="">Fijar una noticia…</option>
                  {notes
                    .filter((n) => !m.news.pinned.includes(n.id))
                    .map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.title || 'Sin título'} ({n.section || 'sin sección'})
                      </option>
                    ))}
                </Select>
              </div>
            )}
          </section>

          {isGrid ? (
            <section className={`space-y-3 p-4 ${surfaceClass}`} aria-label="Presentación" data-testid="module-grid-summary">
              <h2 className="text-sm font-semibold text-ink">Cómo se ve</h2>
              <p className="text-xs text-ink-secondary">
                Grilla de 12 columnas con {m.grid!.slots.length} {m.grid!.slots.length === 1 ? 'posición' : 'posiciones'}
                {m.grid!.config.preset === 'personalizado' ? ', distribución personalizada' : `, plantilla “${LAYOUT_LABEL[m.grid!.config.preset]}”`}. El título, el encabezado, el sponsor y los colores se configuran en la grilla.
              </p>
              {errors.grid && <p className="text-xs font-medium text-danger-ink">{errors.grid}</p>}
              <Button onClick={() => setView('grilla')} data-testid="module-open-grid">
                <LayoutGrid className="size-4" aria-hidden /> Editar la grilla y el diseño
              </Button>
            </section>
          ) : (
          <section className={`space-y-4 p-4 ${surfaceClass}`} aria-label="Presentación">
            <h2 className="text-sm font-semibold text-ink">Cómo se ve</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Título visible" htmlFor="module-title" error={errors.title} hint="Vacío = el nombre del módulo.">
                <TextInput id="module-title" value={m.display.title} maxLength={MODULE_LIMITS.title} onChange={(e) => setDisplay({ title: e.target.value })} />
              </Field>
              <Field label="Columnas" htmlFor="module-columns" hint="En lugares angostos, tablet y móvil se usan menos.">
                <Select id="module-columns" value={m.style.columns} onChange={(e) => setStyle({ columns: Number(e.target.value) as CardColumns })}>
                  {COLUMN_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c} columnas
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Proporción de la imagen" htmlFor="module-ratio">
                <Select id="module-ratio" value={m.style.imageRatio} onChange={(e) => setStyle({ imageRatio: e.target.value as CardRatio })}>
                  {RATIO_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r.replace('/', ':')}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Checkbox label="Mostrar el título" checked={m.display.showTitle} onChange={(e) => setDisplay({ showTitle: e.target.checked })} data-testid="module-show-title" />
              <Checkbox label="Tarjetas con borde" checked={m.style.framed} onChange={(e) => setStyle({ framed: e.target.checked })} />
              <Checkbox label="Imagen" checked={m.display.showImage} onChange={(e) => setDisplay({ showImage: e.target.checked })} data-testid="module-show-image" />
              <Checkbox label="Bajada" checked={m.display.showCopete} onChange={(e) => setDisplay({ showCopete: e.target.checked })} />
              <Checkbox label="Autor" checked={m.display.showAuthor} onChange={(e) => setDisplay({ showAuthor: e.target.checked })} />
              <Checkbox label="Fecha" checked={m.display.showDate} onChange={(e) => setDisplay({ showDate: e.target.checked })} />
            </div>
          </section>
          )}

          {persisted && (
            <section className={`space-y-3 p-4 ${surfaceClass}`} aria-label="Dónde se usa" data-testid="module-placements">
              <h2 className="text-sm font-semibold text-ink">Dónde se usa ({placements.length})</h2>
              {placements.length === 0 ? (
                <p className="text-xs text-ink-secondary">Todavía en ningún lugar. Agregalo desde Portada (Modo Template, “Módulo reutilizable”) o desde una plantilla de Diseño de notas.</p>
              ) : (
                <ul className="divide-y divide-line-soft">
                  {placements.map((p) => {
                    const label = placementLabel(p, savedDoc, noteTemplates)
                    const changed = overriddenKeys(base, p.overrides)
                    return (
                      <li key={p.id} className="flex flex-wrap items-start gap-2 py-2 text-sm" data-testid={`placement-${p.id}`}>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-ink">
                            {label.to ? (
                              <Link to={label.to} className="hover:text-primary hover:underline">
                                {label.where}
                              </Link>
                            ) : (
                              label.where
                            )}
                            {p.status === 'pendiente' && <span className="ml-1.5 text-xs font-normal text-warning-ink">(sin guardar en su editor)</span>}
                          </p>
                          <p className="text-xs text-ink-secondary">{label.detail}</p>
                          <p className="text-xs text-ink-secondary" data-testid="placement-overrides">
                            {changed.length ? `Ajustado en este lugar: ${changed.map((k) => OVERRIDE_LABEL[k]).join(', ')}.` : 'Hereda todo del módulo.'}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={dirty}
                          title={dirty ? 'Guardá o descartá los cambios primero.' : 'Crea una copia independiente del módulo solo para este lugar.'}
                          onClick={async () => {
                            const ok = await confirm({ title: 'Separar como copia independiente', message: 'Este lugar pasa a usar una copia nueva del módulo (con sus ajustes). Los cambios futuros a uno no se verán en el otro.', confirmLabel: 'Separar', tone: 'primary' })
                            if (!ok) return
                            const copy = await detachPlacement(p.id)
                            if (copy) toast.success(`Ese lugar ahora usa “${copy.name}”.`)
                          }}
                          data-testid={`placement-detach-${p.id}`}
                        >
                          <Split className="size-3.5" aria-hidden /> Separar como copia
                        </Button>
                      </li>
                    )
                  })}
                </ul>
              )}
              {m.copiedFrom && <p className="text-xs text-ink-secondary">Es una copia independiente de “{moduleById.get(m.copiedFrom)?.name ?? 'un módulo eliminado'}”.</p>}
            </section>
          )}
        </div>

        <aside className="min-h-80 border-l border-line bg-site-bg p-5 text-site-text lg:overflow-y-auto" aria-label="Vista previa" data-testid="module-preview">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="font-sans text-xs font-semibold text-ink-secondary">
              Vista previa · con las noticias reales{placements.length ? (isGrid ? ' · cada lugar puede cambiar el título y ocultar imágenes o bajadas' : ' · cada lugar puede ajustar cantidad, columnas y qué se muestra') : ''}
            </p>
            {isGrid && (
              <div role="group" aria-label="Tamaño de la vista previa" className="flex rounded-md bg-hover p-0.5 font-sans">
                {(['desktop', 'tablet', 'mobile'] as const).map((b) => {
                  const Icon = { desktop: Monitor, tablet: Tablet, mobile: Smartphone }[b]
                  return (
                    <button key={b} type="button" aria-pressed={previewBp === b} onClick={() => setPreviewBp(b)} className={`inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-semibold ${previewBp === b ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`} data-testid={`module-preview-bp-${b}`}>
                      <Icon className="size-3.5" aria-hidden /> {BREAKPOINTS[b].label}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          {!m.active && <div className="mb-3"><Notice tone="warning">Inactivo: no se muestra en el sitio.</Notice></div>}
          <div className="mx-auto" style={isGrid && BREAKPOINTS[previewBp].canvasWidth ? { maxWidth: BREAKPOINTS[previewBp].canvasWidth! } : undefined}>
          <ModuleView resolved={resolved} items={items} breakpoint={isGrid ? previewBp : undefined} testId="module-preview-view" empty={<p className="rounded border border-dashed border-site-border p-6 text-center text-sm text-site-text-secondary" data-testid="module-preview-empty">Ninguna noticia publicada cumple estos filtros todavía.</p>} />
          </div>
        </aside>
      </div>
      )}
    </div>
  )
}
