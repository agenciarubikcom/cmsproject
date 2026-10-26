// Un módulo reutilizable dentro de una plantilla de notas o de secciones (ADR 0019 y 0020). Las
// noticias se eligen con el contexto de la página: en una nota, su sección, su autor y sus tags (la
// propia nota nunca se repite); en una sección, la categoría.
import type { SelectionContext } from '../contenidos/selection'
import type { Note } from '../contenidos/types'
import type { PerViewport, ViewBreakpoint } from '../general/site/responsive'
import { moduleItems } from './items'
import { moduleResponsive } from './responsive'
import { ModuleView } from './ModuleView'
import { usePlacement } from './usePlacement'

/** `bp: 'auto'` (sitio público): el tamaño lo elige CSS; `spans` es el ancho de la columna en cada tamaño. */
export function NoteModule({ elementId, moduleId, context, notes, mode, bp, span, spans }: { elementId: string; moduleId?: string; context: SelectionContext; notes: Note[]; mode: 'site' | 'template'; bp: ViewBreakpoint; span: number; spans?: PerViewport<number> }) {
  const state = usePlacement(elementId, moduleId, { kind: 'nota', breakpoint: bp === 'auto' ? 'desktop' : bp, span: bp === 'auto' ? (spans?.desktop ?? span) : span })
  const editor = mode === 'template'
  const empty = (text: string) =>
    editor ? (
      <p className="rounded border border-dashed border-site-border px-3 py-2 font-site-meta text-xs text-site-text-secondary" data-testid={`empty-${elementId}`}>
        Módulo reutilizable: {text}
      </p>
    ) : null
  if (state.kind === 'sin-modulo') return empty('elegí qué módulo muestra.')
  if (state.kind === 'modulo-eliminado') return empty('el módulo ya no existe; elegí otro o quitá el elemento.')
  if (!state.resolved.active) return empty(`“${state.def.name}” está inactivo (no se muestra en el sitio).`)
  const items = moduleItems(state.resolved, notes, { context, site: true })
  const responsive = bp === 'auto' ? moduleResponsive(state.def, state.placement?.overrides, 'nota', spans ?? { desktop: span, tablet: span, mobile: span }) : undefined
  return <ModuleView resolved={state.resolved} responsive={responsive} items={items} testId={`note-module-${elementId}`} placementId={elementId} empty={editor ? <p className="text-xs text-site-text-secondary">En esta página, ninguna noticia cumple los filtros del módulo.</p> : undefined} />
}
