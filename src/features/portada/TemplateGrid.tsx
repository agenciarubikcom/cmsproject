// Integración de Gridstack para el Modo Template.
//
// Cada región del template es una grilla Gridstack de UNA columna: los objetos solo se
// apilan verticalmente, sin redimensionar, y `acceptWidgets` rechaza los tipos que no entran
// en la región. Así Gridstack no puede producir disposiciones incompatibles con el template.
//
// React sigue siendo la fuente de verdad: después de cada arrastre se lee la disposición de
// todas las grillas, se envía una única acción `setTemplateLayout` (que el reducer vuelve a
// validar) y las grillas se vuelven a montar a partir del estado. Ver docs/decisions/0002.
import type { GridItemHTMLElement, GridStack as GridStackInstance } from 'gridstack'
import 'gridstack/dist/gridstack.min.css'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useToast } from '../../components/ui/toastContext'
import { uid } from '../../lib/ids'
import { isTypeAllowedInRegion, OBJECT_TYPES } from './catalog'
import { templateRegions } from './regionLayout'
import { ContentObject } from './ContentObject'
import type { EditorActions } from './editorActions'
import { usePortada } from './portadaStoreContext'
import type { ObjectType, RegionDef, Template } from './types'

/** Alto de una fila (una tarjeta de objeto) en píxeles. */
const ROW_HEIGHT = 68

interface LayoutContextValue {
  register: (regionId: string, el: HTMLElement | null) => void
  scheduleSync: () => void
  version: number
}

const LayoutContext = createContext<LayoutContextValue | null>(null)

/** Coordina las grillas de un template y sincroniza su disposición con el store. */
export function TemplateLayoutProvider({ template, children }: { template: Template; children: ReactNode }) {
  const { dispatch } = usePortada()
  const toast = useToast()
  const grids = useRef(new Map<string, HTMLElement>())
  const timer = useRef<number | null>(null)
  const [version, setVersion] = useState(0)
  const templateRef = useRef(template)
  useEffect(() => {
    templateRef.current = template
  }, [template])

  const register = useCallback((regionId: string, el: HTMLElement | null) => {
    if (el) grids.current.set(regionId, el)
    else grids.current.delete(regionId)
  }, [])

  const sync = useCallback(() => {
    timer.current = null
    const current = templateRef.current
    const layout: Record<string, Array<{ id: string; newType?: ObjectType }>> = {}
    let created = 0
    for (const region of templateRegions(current)) {
      const el = grids.current.get(region.id) as (HTMLElement & { gridstack?: GridStackInstance }) | undefined
      const nodes = el?.gridstack?.engine.nodes ?? []
      layout[region.id] = [...nodes]
        .sort((a, b) => (a.y ?? 0) - (b.y ?? 0))
        .map((node) => {
          const item = node.el as GridItemHTMLElement
          const newType = item.dataset.newType as ObjectType | undefined
          if (newType) {
            created++
            return { id: uid('obj'), newType }
          }
          return { id: item.getAttribute('gs-id') ?? '' }
        })
    }
    const before = JSON.stringify(Object.fromEntries(Object.entries(current.regions).map(([k, v]) => [k, v.map((id) => ({ id }))])))
    const changed = created > 0 || JSON.stringify(layout) !== before
    if (!changed) return
    dispatch({ type: 'setTemplateLayout', templateId: current.id, layout })
    if (created > 0) toast.info('Se agregó un objeto nuevo. Editá sus propiedades con el lápiz.')
    // Se vuelven a montar las grillas desde el estado (descarta clones y nodos movidos por Gridstack).
    setVersion((v) => v + 1)
  }, [dispatch, toast])

  const scheduleSync = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(sync, 0)
  }, [sync])

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    },
    [],
  )

  const value = useMemo(() => ({ register, scheduleSync, version }), [register, scheduleSync, version])
  return <LayoutContext.Provider value={value}>{children}</LayoutContext.Provider>
}

function useLayout(): LayoutContextValue {
  const ctx = useContext(LayoutContext)
  if (!ctx) throw new Error('RegionGrid debe usarse dentro de TemplateLayoutProvider')
  return ctx
}

interface RegionGridProps {
  region: RegionDef
  template: Template
  objectIds: string[]
  actions: EditorActions
}

/** Grilla Gridstack de una región (una columna, sin redimensionar). */
export function RegionGrid(props: RegionGridProps) {
  const { version } = useLayout()
  // La key fuerza un montaje nuevo cuando cambia el estado o hubo un arrastre.
  const key = `${props.template.id}:${props.template.plantillaId}:${props.region.span}:${props.objectIds.join(',')}:${version}`
  return <RegionGridInner key={key} {...props} />
}

function RegionGridInner({ region, template, objectIds, actions }: RegionGridProps) {
  const { data } = usePortada()
  const { register, scheduleSync } = useLayout()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let active = true
    let grid: GridStackInstance | null = null

    void import('gridstack').then(({ GridStack }) => {
      if (!active) return
      grid = GridStack.init(
        {
          column: 1,
          cellHeight: ROW_HEIGHT,
          margin: 4,
          mode: 'list',
          animate: false,
          minRow: 1,
          disableResize: true,
          draggable: { handle: '.gs-handle' },
          acceptWidgets: (item: Element) => {
            const type = ((item as HTMLElement).dataset.objectType ?? (item as HTMLElement).dataset.newType) as ObjectType | undefined
            return Boolean(type && OBJECT_TYPES[type] && isTypeAllowedInRegion(type, region.span))
          },
        },
        el,
      )
      if (!grid) return
      register(region.id, el)
      grid.on('change dropped added removed', scheduleSync)
    })

    return () => {
      active = false
      register(region.id, null)
      grid?.off('change dropped added removed')
      grid?.destroy(false)
    }
  }, [region.id, region.span, register, scheduleSync])

  return (
    <div ref={ref} className="grid-stack" data-testid={`region-grid-${region.id}`} data-region-span={region.span}>
      {objectIds.map((id, i) => (
        <div key={id} className="grid-stack-item" gs-id={id} gs-x="0" gs-y={String(i)} gs-w="1" gs-h="1" data-object-type={data.objects[id].type}>
          <div className="grid-stack-item-content">
            <ContentObject
              object={data.objects[id]}
              template={template}
              regionId={region.id}
              index={i}
              total={objectIds.length}
              page={null}
              mode="template"
              actions={actions}
              dragMode="gridstack"
            />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Fichas del Administrador de objetos, arrastrables a las grillas con Gridstack. */
export function ObjectPalette({ templateId }: { templateId: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('.gs-palette-item') ?? [])
    void import('gridstack').then(({ GridStack }) => {
      GridStack.setupDragIn(items, { appendTo: 'body', helper: 'clone' })
    })
  }, [templateId])

  return (
    <div ref={ref} className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-line bg-white px-3 py-2" aria-label="Administrador de objetos">
      <span className="mr-1 text-xs font-semibold text-ink-secondary">Administrador de objetos</span>
      {(Object.keys(OBJECT_TYPES) as ObjectType[]).map((type) => (
        <div
          key={type}
          className="gs-palette-item grid-stack-item inline-flex cursor-grab items-center gap-1 rounded-md bg-hover px-2 py-1 text-xs font-medium text-ink-2 ring-1 ring-line-soft hover:bg-line-soft active:cursor-grabbing"
          gs-w="1"
          gs-h="1"
          data-new-type={type}
          title={`${OBJECT_TYPES[type].description}. Arrastralo a una región compatible.`}
          data-testid={`palette-${type}`}
        >
          <div className="grid-stack-item-content flex items-center gap-1">
            <span aria-hidden className="text-ink-secondary">
              ⠿
            </span>
            {OBJECT_TYPES[type].label}
          </div>
        </div>
      ))}
    </div>
  )
}
