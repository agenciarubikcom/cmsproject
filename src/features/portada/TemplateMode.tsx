import { Copy, FileText, LayoutTemplate, Plus, Puzzle, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { PendingDot } from '../../components/ui/PendingDot'
import { useConfirm } from '../../components/ui/confirmContext'
import { Field, Select, TextInput, Checkbox } from '../../components/ui/Field'
import { useToast } from '../../components/ui/toastContext'
import { uid } from '../../lib/ids'
import { PLANTILLAS, TEMPLATE_PAGE_TYPES } from './catalog'
import { CUSTOM_PLANTILLA, getRegionPreset, REGION_PRESETS, remapObjects, templateRegions, validateRegionLayout } from './regionLayout'
import type { EditorActions } from './editorActions'
import { ObjectEditor } from './ObjectEditor'
import { useSelectedPage } from './useSelectedPage'
import { usePortada } from './portadaStoreContext'
import { Region } from './Region'
import { RegionStructureEditor } from './RegionStructureEditor'
import { getPortalPages, getRegion, getTemplate, pagesUsingTemplate, templateLabel } from './selectors'
import { ObjectPalette, RegionGrid, TemplateLayoutProvider } from './TemplateGrid'
import type { Page, TemplatePageType } from './types'
import { MenuOverrideSelect } from '../menus/MenuOverrideField'
import { pageTypeOf } from '../menus/model'

/** PRT-002 · Portada — Modo Template */
export function TemplateMode() {
  const { data, dispatch, changes, changedContainers } = usePortada()
  const changedTemplates = new Set(changes.templates.map((c) => c.id))
  const toast = useToast()
  const confirm = useConfirm()
  const [page, selectPage] = useSelectedPage()
  const [selectedId, setSelectedId] = useState(page.templateId)
  const [editing, setEditing] = useState<string | null>(null)
  // Editor de estructura de regiones (reemplaza a las grillas de objetos mientras está abierto).
  const [structureOf, setStructureOf] = useState<string | null>(null)
  const template = getTemplate(data, selectedId) ?? data.templates[0]

  const actions: EditorActions = {
    openObjectEditor: (objectId) => setEditing(objectId),
  }

  const createTemplate = () => {
    const id = uid('tpl')
    dispatch({ type: 'createTemplate', newId: id, description: 'Nuevo template', plantillaId: PLANTILLAS[0].id })
    setSelectedId(id)
    toast.info('Se creó un template vacío. Completá la descripción y agregá objetos.')
  }

  const changePlantilla = async (plantillaId: string) => {
    if (!template) return
    const next = getRegionPreset(plantillaId)
    if (!next) return
    const regions = remapObjects(template, next.regions, data.objects)
    const invalid = regions ? validateRegionLayout(next.regions, regions, data.objects) : 'Hay objetos que no entran en ninguna región de esa estructura.'
    if (invalid) {
      toast.error(`No se puede usar “${next.name}”: ${invalid}`)
      return
    }
    const lost = Object.entries(template.regions).filter(([id, ids]) => ids.length > 0 && !next.regions.some((r) => r.id === id))
    if (lost.length > 0) {
      const ok = await confirm({
        title: 'Cambiar plantilla',
        tone: 'primary',
        confirmLabel: 'Cambiar plantilla',
        message: `La plantilla “${next.name}” no tiene ${lost.map(([id]) => getRegion(template, id)?.name.toLowerCase()).join(' ni ')}. Sus objetos pasarán a la primera región donde entren.`,
      })
      if (!ok) return
    }
    dispatch({ type: 'setRegionLayout', templateId: template.id, regions: next.regions, plantillaId })
  }

  const removeTemplate = async () => {
    if (!template) return
    const ok = await confirm({
      title: 'Eliminar template',
      message: `Se eliminará “${templateLabel(template)}” y todos sus objetos.`,
      confirmLabel: 'Eliminar template',
    })
    if (!ok) return
    dispatch({ type: 'deleteTemplate', templateId: template.id })
    setSelectedId(page.templateId)
    toast.info('Template eliminado.')
  }

  const usedBy = template ? pagesUsingTemplate(data, template.id) : []
  const containerName = (p: Page) => p.name

  return (
    <div className="flex min-h-0 flex-1">
      <aside className="flex w-60 shrink-0 flex-col xl:w-72 overflow-y-auto border-r border-line-soft bg-white" aria-label="Páginas y templates">
        <section className="border-b border-line-soft p-3">
          <h2 className="mb-2 text-[13px] font-semibold text-ink">Páginas</h2>
          <ul className="space-y-2">
            {getPortalPages(data).map((p) => (
              <li key={p.id} className={`rounded-md border p-2 ${p.id === page.id ? 'border-primary/40 bg-primary-soft/50' : 'border-line-soft'}`}>
                <button
                  type="button"
                  className="flex w-full items-center gap-1.5 text-left text-sm font-semibold text-ink"
                  onClick={() => {
                    selectPage(p.slug)
                    setSelectedId(p.templateId)
                  }}
                >
                  <FileText className="size-3.5 text-ink-muted" aria-hidden /> {p.name}
                  {changedContainers.has(p.id) && <PendingDot />}
                  <span className="ml-auto text-[11px] font-normal text-ink-secondary">/{p.slug}</span>
                </button>
                <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-ink-secondary">
                  Template
                  <Select
                    aria-label={`Template de ${p.name}`}
                    value={p.templateId}
                    className="!h-8 !py-0.5 text-xs"
                    onChange={(e) => {
                      dispatch({ type: 'assignTemplate', pageId: p.id, templateId: e.target.value })
                      setSelectedId(e.target.value)
                      toast.info(`${p.name} usa ahora “${templateLabel(getTemplate(data, e.target.value))}”.`)
                    }}
                  >
                    {data.templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {templateLabel(t)}
                      </option>
                    ))}
                  </Select>
                </label>
                <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-ink-secondary">
                  Menú
                  {/* Menú de la página (ADR 0022); vacío = el de su categoría o el de su tipo de página. */}
                  <MenuOverrideSelect
                    aria-label={`Menú de ${p.name}`}
                    data-testid={`page-menu-${p.id}`}
                    value={p.menuId}
                    className="!h-8 !py-0.5 text-xs"
                    subject={{ pageType: pageTypeOf(p), categoryId: p.categoryId }}
                    onChange={(menuId) => dispatch({ type: 'setPageMenu', pageId: p.id, menuId: menuId ?? '' })}
                  />
                </label>
              </li>
            ))}
          </ul>
        </section>
        {/* Los widgets ahora son módulos reutilizables (ADR 0021). */}
        <section className="border-b border-line-soft p-3" aria-label="Módulos reutilizables" data-testid="modules-hint">
          <h2 className="mb-1 flex items-center gap-1.5 text-[13px] font-semibold text-ink">
            <Puzzle className="size-3.5 text-primary" aria-hidden /> Módulos reutilizables
          </h2>
          <p className="text-xs text-ink-secondary">
            Lo que antes eran widgets: se arman en{' '}
            <Link to="/modulos" className="font-semibold text-primary hover:underline">
              Módulos
            </Link>{' '}
            y se agregan con “Módulo reutilizable” del Administrador de objetos.
          </p>
        </section>
        <section className="p-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[13px] font-semibold text-ink">Templates</h2>
            <Button size="sm" variant="primary" onClick={createTemplate}>
              <Plus className="size-3.5" /> Nuevo
            </Button>
          </div>
          {/* Lista de botones simples (aria-pressed): no se usa listbox porque no tiene navegación con flechas. */}
          <ul className="space-y-1" aria-label="Templates">
            {data.templates.map((t) => {
              const count = pagesUsingTemplate(data, t.id).length
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    aria-pressed={t.id === template?.id}
                    onClick={() => setSelectedId(t.id)}
                    className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${t.id === template?.id ? 'bg-primary-soft font-semibold text-primary' : 'text-ink-2 hover:bg-hover'}`}
                  >
                    <LayoutTemplate className="size-4 shrink-0 opacity-60" aria-hidden />
                    <span className={`min-w-0 flex-1 truncate ${t.description.trim() ? '' : 'italic'}`}>{templateLabel(t)}</span>
                    <span className="shrink-0 text-[10px] text-ink-secondary">{TEMPLATE_PAGE_TYPES[t.pageType ?? 'portada']}</span>
                    {changedTemplates.has(t.id) && <PendingDot />}
                    <span className="text-[11px] opacity-60">{count === 0 ? 'sin uso' : `${count} uso${count === 1 ? '' : 's'}`}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      </aside>

      {template ? (
        <div className="min-w-0 flex-1 overflow-auto p-5">
          <div className="mb-4 rounded-lg border border-line-soft bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Editor de Templates</h2>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    const id = uid('tpl')
                    dispatch({ type: 'duplicateTemplate', templateId: template.id, newId: id })
                    setSelectedId(id)
                    toast.info('Template duplicado.')
                  }}
                >
                  <Copy className="size-3.5" /> Duplicar
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                  disabled={usedBy.length > 0}
                  title={usedBy.length > 0 ? `En uso por ${usedBy.map(containerName).join(', ')}` : undefined}
                  onClick={() => void removeTemplate()}
                >
                  <Trash2 className="size-3.5" /> Eliminar
                </Button>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="Tipo de página" htmlFor="tpl-type" hint="Para qué páginas sirve. Las páginas del mismo tipo pueden compartirlo.">
                <Select id="tpl-type" value={template.pageType ?? 'portada'} onChange={(e) => dispatch({ type: 'updateTemplate', templateId: template.id, pageType: e.target.value as TemplatePageType })} data-testid="tpl-type">
                  {(Object.keys(TEMPLATE_PAGE_TYPES) as TemplatePageType[]).map((t) => (
                    <option key={t} value={t}>
                      {TEMPLATE_PAGE_TYPES[t]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label="Descripción"
                htmlFor="tpl-desc"
                hint="Nombre de la estructura; se muestra en los menús."
                error={template.description.trim() ? undefined : 'La descripción es obligatoria para poder guardar.'}
              >
                <TextInput
                  id="tpl-desc"
                  aria-invalid={!template.description.trim()}
                  value={template.description}
                  onChange={(e) => dispatch({ type: 'updateTemplate', templateId: template.id, description: e.target.value })}
                />
              </Field>
              <Field
                label="Plantilla"
                htmlFor="tpl-plantilla"
                hint={
                  <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setStructureOf(structureOf === template.id ? null : template.id)} data-testid="edit-structure">
                    {structureOf === template.id ? 'Volver a los objetos' : 'Editar estructura de regiones (ancho, alto y posición)'}
                  </button>
                }
              >
                <Select id="tpl-plantilla" value={template.plantillaId} onChange={(e) => void changePlantilla(e.target.value)}>
                  {template.plantillaId === CUSTOM_PLANTILLA && (
                    <option value={CUSTOM_PLANTILLA} disabled>
                      Estructura personalizada
                    </option>
                  )}
                  {REGION_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-line-soft pt-2">
              <p className="text-xs text-ink-secondary">La cabecera y el pie del sitio (General) se ven siempre, salvo que los deshabilites acá.</p>
              <Checkbox
                label="Mostrar cabecera del sitio"
                checked={template.showHeader !== false}
                onChange={(e) => dispatch({ type: 'updateTemplate', templateId: template.id, showHeader: e.target.checked })}
                data-testid="tpl-show-header"
              />
              <Checkbox
                label="Mostrar pie del sitio"
                checked={template.showFooter !== false}
                onChange={(e) => dispatch({ type: 'updateTemplate', templateId: template.id, showFooter: e.target.checked })}
                data-testid="tpl-show-footer"
              />
            </div>
            <p className="mt-2 text-xs text-ink-secondary">{usedBy.length > 0 ? `Usado por: ${usedBy.map(containerName).join(', ')}.` : 'Ninguna página usa este template.'}</p>
          </div>

          {structureOf === template.id ? (
            <RegionStructureEditor template={template} onDone={() => setStructureOf(null)} />
          ) : (
          <>
          <ObjectPalette templateId={template.id} />

          <TemplateLayoutProvider template={template}>
            <div className="grid grid-cols-12 items-start gap-4" data-testid="template-regions">
              {templateRegions(template).map((region) => (
                <Region
                  key={region.id}
                  region={region}
                  template={template}
                  page={null}
                  mode="template"
                  actions={actions}
                  renderBody={(objectIds) => <RegionGrid region={region} template={template} objectIds={objectIds} actions={actions} />}
                />
              ))}
            </div>
          </TemplateLayoutProvider>
          <p className="mt-3 text-xs text-ink-secondary">
            Arrastrá los objetos por su asa (Gridstack). Cada región acepta solo los tipos de objeto que entran en su ancho. Para mover, agregar o redimensionar regiones, usá “Editar estructura”.
          </p>
          </>
          )}
        </div>
      ) : (
        <div className="p-8 text-sm text-ink-secondary">No hay templates. Creá uno con “Nuevo”.</div>
      )}

      {editing && template && <ObjectEditor key={editing} objectId={editing} templateId={template.id} page={null} initialTab="propiedades" onClose={() => setEditing(null)} />}
    </div>
  )
}
