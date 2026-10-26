// Un módulo reutilizable colocado en Portada (ADR 0019), con el aspecto del sitio. En el sitio y la
// vista previa, si no hay módulo, está inactivo o no tiene noticias, no se muestra nada; en el editor,
// un aviso claro (nunca una referencia rota en silencio).
import { Puzzle } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { PerViewport, ViewBreakpoint } from '../general/site/responsive'
import { pageContext } from '../portada/objectSelection'
import { usePortada } from '../portada/portadaStoreContext'
import type { Page, PortadaObject } from '../portada/types'
import { moduleItems } from './items'
import { moduleResponsive } from './responsive'
import { ModuleView } from './ModuleView'
import { usePlacement } from './usePlacement'

/**
 * `bp: 'auto'` (sitio público): el tamaño lo elige CSS; `spans` es el ancho del lugar en cada tamaño de
 * pantalla (las regiones se apilan fuera de escritorio).
 */
export function PortadaModule({ object, page, bp, span, spans, fullWidth, editor = false }: { object: PortadaObject; page: Page; bp: ViewBreakpoint; span: number; spans?: PerViewport<number>; fullWidth?: PerViewport<boolean>; editor?: boolean }) {
  const { data } = usePortada()
  const state = usePlacement(object.id, object.module?.moduleId, { kind: 'portada', breakpoint: bp === 'auto' ? 'desktop' : bp, span: bp === 'auto' ? (spans?.desktop ?? span) : span })
  const note = (text: string, link?: boolean) =>
    editor ? (
      <div className="flex flex-col items-center gap-1 rounded-md border border-dashed border-line bg-surface/70 py-4 text-center font-sans text-xs text-ink-secondary" data-testid={`module-state-${object.id}`}>
        <Puzzle className="size-5" aria-hidden />
        {text}
        {link && (
          <Link to="/modulos" className="font-semibold text-primary hover:underline">
            Ir a Módulos
          </Link>
        )}
      </div>
    ) : null
  if (state.kind === 'sin-modulo') return note('Elegí qué módulo muestra (editar objeto).')
  if (state.kind === 'modulo-eliminado') return note('El módulo que mostraba ya no existe. Elegí otro o quitá este objeto.', true)
  if (!state.resolved.active) return note(`“${state.def.name}” está inactivo: no se muestra en el sitio.`, true)
  const items = moduleItems(state.resolved, data.notes, { context: pageContext(page), site: true })
  const responsive = bp === 'auto' ? moduleResponsive(state.def, state.placement?.overrides, 'portada', spans ?? { desktop: span, tablet: span, mobile: span }) : undefined
  return (
    <ModuleView
      resolved={state.resolved}
      responsive={responsive}
      fullWidth={fullWidth}
      items={items}
      videoMode={editor ? 'poster' : 'loop'}
      testId={`portada-module-${object.id}`}
      placementId={object.id}
      empty={editor ? <p className="rounded border border-dashed border-site-border p-4 text-center font-sans text-xs text-site-text-secondary">Ninguna noticia publicada cumple los filtros del módulo.</p> : undefined}
    />
  )
}
