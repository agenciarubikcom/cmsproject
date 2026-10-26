import { LayoutPanelTop, Plus } from 'lucide-react'
import { Fragment, type CSSProperties, type ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { ContextMenu } from '../../components/ui/ContextMenu'
import { useContextMenu } from '../../components/ui/useContextMenu'
import { useToast } from '../../components/ui/toastContext'
import { uid } from '../../lib/ids'
import { isTypeAllowedInRegion, OBJECT_TYPES } from './catalog'
import { ContentObject } from './ContentObject'
import { useDrag } from './dndContext'
import { useDropList } from './useDropList'
import { useContentView } from './contentViewContext'
import type { EditorActions, EditorMode } from './editorActions'
import { usePortada } from './portadaStoreContext'
import { validateMoveObject } from './selectors'
import type { ObjectType, Page, RegionLayout, Template } from './types'

interface RegionProps {
  region: RegionLayout
  template: Template
  page: Page | null
  mode: EditorMode
  actions: EditorActions
  /**
   * Cuerpo alternativo de la región (Modo Template usa una grilla Gridstack). Se inyecta desde
   * afuera para que Gridstack solo se cargue con la pantalla de Modo Template.
   */
  renderBody?: (objectIds: string[]) => ReactNode
}

export function Region({ region, template, page, mode, actions, renderBody }: RegionProps) {
  const { data, dispatch } = usePortada()
  const toast = useToast()
  const addMenu = useContextMenu()
  const { payload } = useDrag()
  const incompatible =
    payload?.kind === 'object' && data.objects[payload.objectId] && !isTypeAllowedInRegion(data.objects[payload.objectId].type, region.span)
  const objectIds = (template.regions[region.id] ?? []).filter((id) => data.objects[id])
  // Modo Contenido con la vista “como el sitio”: sin marco de tarjeta; separación entre módulos del sitio.
  const view = useContentView()
  const site = mode === 'contenido' && view === 'sitio' && !renderBody

  const addObject = (type: ObjectType) => {
    dispatch({ type: 'addObject', templateId: template.id, regionId: region.id, objectType: type, newId: uid('obj') })
    toast.info(`Se agregó un objeto “${OBJECT_TYPES[type].label}” en ${region.name.toLowerCase()}.`)
  }

  const list = useDropList({
    // Solo Modo Contenido: en Modo Template el arrastre de objetos lo maneja Gridstack.
    accepts: (p) => mode === 'contenido' && p.kind === 'object' && p.templateId === template.id,
    onDrop: (p, at) => {
      if (p.kind !== 'object') return
      const error = validateMoveObject(data, template, p.objectId, region.id)
      if (error) {
        toast.error(error)
        return
      }
      dispatch({ type: 'moveObject', templateId: template.id, objectId: p.objectId, toRegionId: region.id, toIndex: at })
    },
  })

  return (
    <section
      aria-label={region.name}
      data-testid={`region-${region.id}`}
      className={`region-col flex min-w-0 flex-col ${site ? '' : 'rounded-lg border border-line-soft bg-white shadow-sm'}`}
      // Posición y tamaño de la estructura desde 1024 px; por debajo, las regiones se apilan (ver .region-col en index.css).
      style={{ '--x': region.x, '--y': region.y, '--span': region.span, '--h': region.h } as CSSProperties}
    >
      <header className={`flex items-center justify-between gap-2 font-sans ${site ? 'mb-1.5 px-0.5' : 'border-b border-line-soft px-3 py-2'}`}>
        <div className="flex min-w-0 items-center gap-1.5">
          <LayoutPanelTop className="size-4 shrink-0 text-ink-muted" aria-hidden />
          <h3 className={`truncate font-semibold ${site ? 'text-[11px] text-ink-secondary' : 'text-[13px] text-ink'}`}>{region.name}</h3>
        </div>
        <span className="shrink-0 text-[11px] text-ink-secondary">
          {region.span}/12 · {objectIds.length} {objectIds.length === 1 ? 'objeto' : 'objetos'}
        </span>
      </header>
      {renderBody ? (
        <div className="flex-1 p-2" data-testid={`region-list-${region.id}`}>
          {renderBody(objectIds)}
          {objectIds.length === 0 && (
            <p className="-mt-14 px-4 pb-6 text-center text-xs text-ink-muted pointer-events-none">
              Región vacía. Arrastrá un objeto desde el Administrador de objetos o usá “Agregar objeto”.
            </p>
          )}
        </div>
      ) : (
      <div
        {...list.handlers}
        data-testid={`region-list-${region.id}`}
        className={`flex flex-1 flex-col transition-colors ${site ? 'rounded-md' : 'gap-3 p-3'} ${list.active ? (incompatible ? 'bg-danger-soft/60' : 'bg-primary-soft/40') : ''}`}
        style={site ? { gap: 'var(--site-module-gap)' } : undefined}
      >
        {objectIds.map((id, i) => (
          <Fragment key={id}>
            {list.index === i && <div className="drop-line" />}
            <ContentObject object={data.objects[id]} template={template} regionId={region.id} index={i} total={objectIds.length} page={page} mode={mode} actions={actions} />
          </Fragment>
        ))}
        {list.index === objectIds.length && objectIds.length > 0 && <div className="drop-line" />}
        {list.active && incompatible && <p className="text-center text-[11px] font-medium text-danger-ink">Este tipo de objeto no entra en esta región</p>}
        {objectIds.length === 0 && (
          <div className="flex min-h-28 flex-1 flex-col items-center justify-center rounded-md border border-dashed border-line p-4 text-center text-xs text-ink-secondary">
            Región vacía. Agregá objetos desde Modo Template.
          </div>
        )}
      </div>
      )}
      {mode === 'template' && (
        <div className="border-t border-line-soft p-2">
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={(e) => addMenu.openBelow(e.currentTarget)}
          >
            <Plus className="size-3.5" /> Agregar objeto
          </Button>
        </div>
      )}
      {addMenu.position && (
        <ContextMenu
          x={addMenu.position.x}
          y={addMenu.position.y}
          label={`Agregar objeto en ${region.name}`}
          onClose={addMenu.close}
          items={(Object.keys(OBJECT_TYPES) as ObjectType[]).map((type) => ({
            label: OBJECT_TYPES[type].label,
            disabled: !isTypeAllowedInRegion(type, region.span),
            hint: isTypeAllowedInRegion(type, region.span) ? OBJECT_TYPES[type].description : 'Requiere una región más ancha',
            onSelect: () => addObject(type),
          }))}
        />
      )}
    </section>
  )
}
