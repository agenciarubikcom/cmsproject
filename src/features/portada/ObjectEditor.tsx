import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Button, IconButton } from '../../components/ui/Button'
import { Checkbox, Field, Select, TextInput } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { Notice } from '../../components/ui/Notice'
import { useToast } from '../../components/ui/toastContext'
import { holdsNotes, isTypeAllowedInRegion, OBJECT_STYLES, OBJECT_TYPES } from './catalog'
import { Link } from 'react-router-dom'
import { useBanners } from '../banners/bannersStoreContext'
import { defaultSelection, selectNotes, type SelectionConfig } from '../contenidos/selection'
import { useSelectionOptions } from '../taxonomy/useSelectionOptions'
import { SelectionEditor } from '../contenidos/SelectionEditor'
import { getOverride, objectSelection, pageContext, templateSelection, toStored } from './objectSelection'
import { CONTENT_LABEL, formatLabel } from '../banners/model'
import { getPlacement } from '../banners/placement'
import { usePortada } from './portadaStoreContext'
import { ModuleObjectEditor } from '../reutilizables/ModuleObjectEditor'
import { findRegionOfObject, getRegion, getTemplate, pagesUsingTemplate, templateLabel } from './selectors'
import type { BannerPlacement, ObjectStyle, ObjectType, Page, PortadaItem, PortadaObject } from './types'

interface ObjectEditorProps {
  objectId: string
  templateId: string
  page: Page | null
  initialTab: 'propiedades' | 'notas'
  onClose: () => void
}

type Errors = Partial<Record<'name' | 'count' | 'offset' | 'type' | 'positionId' | 'margins', string>>

/** Editor de un objeto. Los módulos reutilizables tienen su propio editor (ADR 0019). */
export function ObjectEditor(props: ObjectEditorProps) {
  const { data } = usePortada()
  if (data.objects[props.objectId]?.type === 'modulo') return <ModuleObjectEditor objectId={props.objectId} templateId={props.templateId} onClose={props.onClose} />
  return <GenericObjectEditor {...props} />
}

function GenericObjectEditor({ objectId, templateId, page, initialTab, onClose }: ObjectEditorProps) {
  const { data, dispatch } = usePortada()
  const toast = useToast()
  const original = data.objects[objectId]
  const template = getTemplate(data, templateId)
  const [form, setForm] = useState<PortadaObject>(() => ({ ...original }))
  const [items, setItems] = useState<PortadaItem[]>(() => (page ? [...(page.assignments[objectId] ?? [])] : []))
  const [selected, setSelected] = useState<string[]>([])
  const [tab, setTab] = useState<'propiedades' | 'notas'>(page ? initialTab : 'propiedades')
  const [errors, setErrors] = useState<Errors>({})
  const { positions } = useBanners()
  // Selección (ADR 0009): del template o particular de la página (si la página ya tiene una).
  const hadOverride = Boolean(original && getOverride(page, objectId))
  const isTemplateMode = !page
  const [scope, setScope] = useState<'template' | 'pagina'>(hadOverride ? 'pagina' : 'template')
  const [sel, setSel] = useState<SelectionConfig>(() => (original ? objectSelection(original, page) : defaultSelection()))
  const changeScope = (next: 'template' | 'pagina') => {
    if (next === scope) return
    setScope(next)
    // Al pasar a particular se parte de lo que se ve; al volver al template, de la del template.
    if (next === 'template' && original) setSel(templateSelection(original))
  }
  const { options } = useSelectionOptions()
  const notesById = useMemo(() => new Map(data.notes.map((n) => [n.id, n])), [data.notes])

  if (!original || !template) return null

  const region = getRegion(template, findRegionOfObject(template, objectId))
  const sharedWith = pagesUsingTemplate(data, templateId)
  const set = <K extends keyof PortadaObject>(key: K, value: PortadaObject[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const validate = (): Errors => {
    const e: Errors = {}
    if (!form.name.trim()) e.name = 'El nombre es obligatorio.'
    if (region && !isTypeAllowedInRegion(form.type, region.span)) e.type = `Este tipo no entra en ${region.name.toLowerCase()}.`
    if (form.type === 'banner') {
      const placement = getPlacement(form)
      if (!placement.positionId) e.positionId = 'Elegí la posición publicitaria que muestra este módulo.'
      else if (!positions.some((p) => p.id === placement.positionId)) e.positionId = 'La posición elegida ya no existe. Elegí otra.'
      if ([placement.marginTop, placement.marginBottom].some((m, i) => m !== [form.banner?.marginTop, form.banner?.marginBottom][i])) e.margins = 'Los márgenes van de 0 a 96 px.'
      return e
    }
    if (!Number.isInteger(sel.limit) || sel.limit < 1 || sel.limit > 20) e.count = 'Ingresá un número entre 1 y 20.'
    if (!Number.isInteger(sel.offset) || sel.offset < 0 || sel.offset > 99) e.offset = 'Ingresá un número entre 0 y 99.'
    if (sel.mode !== 'automatico' && !e.count) {
      // Particular: se valida esta página. Del template: en Modo Contenido, la lista editada de esta
      // página; en Modo Template, las páginas que usan el template sin configuración particular.
      const loads =
        page && (scope === 'pagina' || !isTemplateMode)
          ? [{ name: page.name, count: items.length }]
          : sharedWith.filter((p) => !getOverride(p, objectId)).map((p) => ({ name: p.name, count: (p.assignments[objectId] ?? []).length }))
      const over = loads.filter((l) => l.count > sel.limit)
      if (over.length > 0) {
        e.count = `${over.map((l) => `${l.name} tiene ${l.count} notas asignadas`).join('; ')}. Quitá notas${page ? ' en la pestaña Notas' : ' en Modo Contenido'} o aumentá la cantidad.`
      }
    }
    return e
  }

  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) {
      setTab('propiedades')
      return
    }
    let patch: PortadaObject = { ...form, name: form.name.trim() }
    if (holdsNotes(form.type)) {
      const stored = toStored(sel)
      if (scope === 'pagina' && page) {
        // Particular de la página: el template no cambia.
        dispatch({ type: 'setSelectionOverride', pageId: page.id, objectId, override: stored })
      } else {
        patch = { ...patch, ...stored }
        if (page && hadOverride) dispatch({ type: 'setSelectionOverride', pageId: page.id, objectId, override: null })
      }
    }
    if (patch.type !== 'banner') delete patch.banner
    else patch.banner = getPlacement(patch)
    dispatch({ type: 'updateObject', objectId, patch })
    // En los bloques en grilla las notas y su layout se editan en el editor de layout.
    if (page && holdsNotes(form.type) && form.type !== 'grilla' && original.type !== 'grilla') dispatch({ type: 'setItems', pageId: page.id, objectId, items })
    toast.success(`Se actualizó “${form.name.trim()}”. Recordá guardar la portada.`)
    onClose()
  }

  const moveItem = (i: number, delta: -1 | 1) => {
    setItems((list) => {
      const next = [...list]
      const [it] = next.splice(i, 1)
      next.splice(i + delta, 0, it)
      return next
    })
  }

  const removeSelected = () => {
    setItems((list) => list.filter((i) => !selected.includes(i.noteId)))
    setSelected([])
  }

  const id = (s: string) => `obj-${objectId}-${s}`
  const automatic = form.source === 'automatica'
  const isGridForm = form.type === 'grilla'
  const isBannerForm = form.type === 'banner'
  const previewPage = page ?? sharedWith[0] ?? null
  const preview = selectNotes(data.notes, sel, {
    pinned: previewPage ? (page ? items : (previewPage.assignments[objectId] ?? [])).map((i) => i.noteId) : [],
    context: previewPage ? pageContext(previewPage) : {},
    liveOnlyPinned: true,
  })
  const placement = getPlacement(form)
  const setPlacement = (patch: Partial<BannerPlacement>) => {
    setForm((f) => ({ ...f, banner: { ...getPlacement(f), ...patch } }))
    setErrors((e) => ({ ...e, positionId: undefined, margins: undefined }))
  }
  const chosen = positions.find((p) => p.id === placement.positionId)

  return (
    <Modal
      open
      onClose={onClose}
      width="lg"
      title={`Editor de objeto · ${original.name}`}
      subtitle={`Template “${templateLabel(template)}”${region ? ` · ${region.name}` : ''}${sharedWith.length > 1 ? ` · usado por ${sharedWith.length} páginas` : ''}`}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form={id('form')}>
            Aplicar cambios
          </Button>
        </>
      }
    >
      <form id={id('form')} onSubmit={submit} noValidate>
        {page && holdsNotes(original.type) && original.type !== 'grilla' && (
          <div role="tablist" className="mb-4 flex gap-1 border-b border-line-soft">
            {(['propiedades', 'notas'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`-mb-px border-b-2 px-3 py-1.5 text-sm font-medium ${tab === t ? 'border-primary text-primary' : 'border-transparent text-ink-secondary hover:text-ink'}`}
              >
                {t === 'propiedades' ? 'Propiedades' : `Notas en ${page.name} (${items.length})`}
              </button>
            ))}
          </div>
        )}

        {tab === 'propiedades' && (
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <Field label="Nombre del objeto" htmlFor={id('name')} error={errors.name}>
                <TextInput id={id('name')} value={form.name} onChange={(e) => set('name', e.target.value)} aria-invalid={Boolean(errors.name)} data-autofocus />
              </Field>
            </div>
            <Field label="Tipo de objeto" htmlFor={id('type')} error={errors.type} hint={OBJECT_TYPES[form.type].description}>
              <Select
                id={id('type')}
                value={form.type}
                onChange={(e) => {
                  const type = e.target.value as ObjectType
                  setForm((f) => ({
                    ...f,
                    type,
                    count: !holdsNotes(type) ? 0 : !holdsNotes(f.type) ? OBJECT_TYPES[type].defaultCount : f.count,
                    ...(type === 'banner' ? { banner: getPlacement(f) } : {}),
                  }))
                  setErrors({})
                }}
                aria-invalid={Boolean(errors.type)}
              >
                {(Object.keys(OBJECT_TYPES) as ObjectType[]).filter((t) => t !== 'modulo').map((t) => (
                  <option key={t} value={t} disabled={region ? !isTypeAllowedInRegion(t, region.span) : false}>
                    {OBJECT_TYPES[t].label}
                  </option>
                ))}
              </Select>
            </Field>
            {isBannerForm ? (
              <>
                <Field
                  label="Posición publicitaria"
                  htmlFor={id('position')}
                  error={errors.positionId}
                  hint={chosen ? `${CONTENT_LABEL[chosen.variants.desktop.contentType]} · ${formatLabel(chosen.variants.desktop)}${chosen.enabled ? '' : ' · la posición está desactivada'}` : 'Las posiciones se crean en el módulo Banners.'}
                >
                  <Select id={id('position')} value={placement.positionId} onChange={(e) => setPlacement({ positionId: e.target.value })} aria-invalid={Boolean(errors.positionId)}>
                    <option value="">Elegí una posición…</option>
                    {positions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.key}){p.enabled ? '' : ' · desactivada'}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Alineación" htmlFor={id('align')}>
                  <Select id={id('align')} value={placement.align} onChange={(e) => setPlacement({ align: e.target.value as BannerPlacement['align'] })}>
                    <option value="posicion">La de la posición{chosen ? ` (${chosen.align})` : ''}</option>
                    <option value="izquierda">Izquierda</option>
                    <option value="centro">Centro</option>
                    <option value="derecha">Derecha</option>
                  </Select>
                </Field>
                <Field label="Margen superior" htmlFor={id('mt')} error={errors.margins} hint="0 a 96 px.">
                  <TextInput id={id('mt')} type="number" min={0} max={96} value={form.banner?.marginTop ?? 0} onChange={(e) => setForm((f) => ({ ...f, banner: { ...getPlacement(f), marginTop: e.target.valueAsNumber } }))} />
                </Field>
                <Field label="Margen inferior" htmlFor={id('mb')} hint="0 a 96 px.">
                  <TextInput id={id('mb')} type="number" min={0} max={96} value={form.banner?.marginBottom ?? 0} onChange={(e) => setForm((f) => ({ ...f, banner: { ...getPlacement(f), marginBottom: e.target.valueAsNumber } }))} />
                </Field>
                <div className="col-span-2 flex flex-wrap items-center justify-between gap-2">
                  <Checkbox label="Mostrar este banner (desactivalo para ocultarlo sin perder la configuración)" checked={placement.enabled} onChange={(e) => setPlacement({ enabled: e.target.checked })} />
                  {chosen && (
                    <Link to={`/banners/${chosen.id}`} className="text-sm font-medium text-primary underline">
                      Editar la posición en Banners
                    </Link>
                  )}
                </div>
                <Notice tone="info" className="col-span-2">
                  La creatividad, los tamaños y las variantes por dispositivo son de la posición (módulo Banners). Acá se define dónde y cómo se coloca. El código publicitario no se ejecuta en el panel.
                </Notice>
              </>
            ) : (
              <>
                {!isGridForm && (
                  <Field label="Estilo visual" htmlFor={id('style')}>
                    <Select id={id('style')} value={form.style} onChange={(e) => set('style', e.target.value as ObjectStyle)}>
                      {(Object.keys(OBJECT_STYLES) as ObjectStyle[]).map((s) => (
                        <option key={s} value={s}>
                          {OBJECT_STYLES[s]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
                {isGridForm && (
                  <Notice tone="info" className="col-span-2">
                    La posición de las noticias fijadas en las 12 columnas y su presentación se editan por página con “Editar layout”. En modo automático o mixto, las automáticas ocupan los lugares libres, en orden.
                    {original.type !== 'grilla' && ' Al aplicar, las notas actuales reciben una posición libre en la grilla.'}
                  </Notice>
                )}
                {page && (
                  <fieldset className="col-span-2" data-testid={id('scope')}>
                    <legend className="mb-1.5 text-[13px] font-semibold text-ink">Qué noticias muestra: configuración</legend>
                    <div className="flex flex-wrap gap-1 rounded-md bg-hover p-0.5" role="radiogroup" aria-label="Alcance de la configuración">
                      {(
                        [
                          ['template', sharedWith.length > 1 ? `Del template (compartida con ${sharedWith.length} páginas)` : 'Del template'],
                          ['pagina', `Particular de ${page.name}`],
                        ] as const
                      ).map(([v, label]) => (
                        <button
                          key={v}
                          type="button"
                          role="radio"
                          aria-checked={scope === v}
                          onClick={() => changeScope(v)}
                          data-testid={id(`scope-${v}`)}
                          className={`h-8 flex-1 rounded px-3 text-xs font-semibold ${scope === v ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">
                      {scope === 'pagina'
                        ? `Estos filtros solo se aplican en ${page.name}. El template y las demás páginas no cambian.${hadOverride ? '' : ' Se parte de la configuración del template.'}`
                        : hadOverride
                          ? `Al aplicar, ${page.name} deja de tener configuración particular y vuelve a la del template.`
                          : 'Los cambios se aplican en todas las páginas que usan el template (salvo las que tengan configuración particular).'}
                    </p>
                  </fieldset>
                )}
                <div className="col-span-2">
                  <SelectionEditor
                    idPrefix={`obj-${objectId}`}
                    value={sel}
                    onChange={(next) => {
                      setSel(next)
                      setErrors((e) => ({ ...e, count: undefined, offset: undefined }))
                    }}
                    options={options}
                    context={{ section: 'La sección de la página' }}
                    pinnedCount={page ? items.length : undefined}
                    limitLabel={isGridForm ? 'Capacidad (máximo de noticias)' : 'Cantidad máxima'}
                    errors={{ limit: errors.count, offset: errors.offset }}
                    limitId={id('count')}
                  />
                </div>
                <div className="col-span-2 rounded-md bg-canvas p-3" data-testid={id('preview')}>
                  <p className="mb-1.5 text-xs font-semibold text-ink">
                    Vista previa del resultado {previewPage ? `en ${previewPage.name}` : ''} <span className="font-normal text-ink-secondary">(solo noticias publicadas, como en el sitio)</span>
                  </p>
                  {preview.items.length === 0 ? (
                    <p className="text-xs text-ink-secondary">Ninguna noticia cumple la configuración. El bloque se muestra vacío, sin errores.</p>
                  ) : (
                    <ol className="space-y-0.5 text-xs">
                      {preview.items.map(({ note, pinned }, i) => (
                        <li key={note.id} className="flex items-baseline gap-1.5" data-testid="selection-preview-item" data-pinned={pinned}>
                          <span className="w-4 text-right text-ink-secondary tabular-nums">{i + 1}</span>
                          <span className="min-w-0 flex-1 truncate text-ink">{note.title}</span>
                          <span className="shrink-0 text-ink-secondary">
                            {note.section} · {note.author}
                          </span>
                          <span className={`shrink-0 rounded px-1 text-[10px] font-semibold ${pinned ? 'bg-primary-soft text-primary' : 'bg-hover text-ink-secondary'}`}>{pinned ? 'fijada' : 'auto'}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  {preview.skipped.length > 0 && (
                    <ul className="mt-1.5 space-y-0.5 text-[11px] text-warning-ink" data-testid={id('preview-skipped')}>
                      {preview.skipped.map((s) => (
                        <li key={s.noteId}>
                          No se muestra “{notesById.get(s.noteId)?.title ?? s.noteId}”: {s.reason}.
                        </li>
                      ))}
                    </ul>
                  )}
                  {sel.mode !== 'manual' && <p className="mt-1.5 text-[11px] text-ink-secondary">{preview.available} noticias publicadas cumplen los filtros.</p>}
                </div>
                {!isGridForm && (
                  <fieldset className="col-span-2">
                    <legend className="mb-1.5 text-xs font-semibold text-ink-2">Opciones de visualización</legend>
                    <div className="grid grid-cols-4 gap-2">
                      <Checkbox label="Copete" checked={form.showCopete} onChange={(e) => set('showCopete', e.target.checked)} />
                      <Checkbox label="Imagen" checked={form.showImage} onChange={(e) => set('showImage', e.target.checked)} />
                      <Checkbox label="Autor" checked={form.showAuthor} onChange={(e) => set('showAuthor', e.target.checked)} />
                      <Checkbox label="Fecha" checked={form.showDate} onChange={(e) => set('showDate', e.target.checked)} />
                    </div>
                  </fieldset>
                )}
              </>
            )}
            {sharedWith.length > 1 && (
              <Notice tone="warning" className="col-span-2">
                Las propiedades del objeto pertenecen al template y afectan a {sharedWith.map((p) => p.name).join(', ')}.
              </Notice>
            )}
          </div>
        )}

        {tab === 'notas' && page && (
          <div>
            {automatic && (
              <Notice tone="warning" className="mb-3">
                La fuente está en Automática: estas notas manuales se conservan pero no se muestran hasta volver a Manual.
              </Notice>
            )}
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs text-ink-secondary">
                {items.length} de {form.count} notas. Seleccioná varias para quitarlas juntas.
              </p>
              <Button size="sm" variant="danger" disabled={selected.length === 0} onClick={removeSelected}>
                <Trash2 className="size-3.5" /> Quitar seleccionadas ({selected.length})
              </Button>
            </div>
            {items.length === 0 ? (
              <p className="rounded-md border border-dashed border-line p-6 text-center text-sm text-ink-secondary">
                Este objeto no tiene notas asignadas en {page.name}.
              </p>
            ) : (
              <ol className="divide-y divide-line-soft rounded-md border border-line-soft">
                {items.map((item, i) => {
                  const note = notesById.get(item.noteId)
                  if (!note) return null
                  const checked = selected.includes(item.noteId)
                  return (
                    <li key={item.noteId} className={`flex items-center gap-2 px-2 py-1.5 ${checked ? 'bg-danger-soft/50' : ''}`}>
                      <input
                        type="checkbox"
                        className="size-4 accent-danger"
                        checked={checked}
                        aria-label={`Seleccionar ${note.title}`}
                        onChange={(e) => setSelected((s) => (e.target.checked ? [...s, item.noteId] : s.filter((x) => x !== item.noteId)))}
                      />
                      <span className="w-5 text-right text-xs text-ink-secondary">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-sm text-ink">{item.tituloPortada?.trim() || note.title}</span>
                      <IconButton label="Subir" disabled={i === 0} onClick={() => moveItem(i, -1)}>
                        <ArrowUp className="size-4" />
                      </IconButton>
                      <IconButton label="Bajar" disabled={i === items.length - 1} onClick={() => moveItem(i, 1)}>
                        <ArrowDown className="size-4" />
                      </IconButton>
                    </li>
                  )
                })}
              </ol>
            )}
          </div>
        )}
      </form>
    </Modal>
  )
}
