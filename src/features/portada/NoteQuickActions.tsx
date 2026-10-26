// Íconos sobre cada nota en Modo Contenido: editar, cambiar por otra, quitar y más acciones (menú).
// Cambiar y quitar solo valen para las notas fijadas; las que eligió un bloque automático lo explican.
import { ArrowLeftRight, MoreHorizontal, Pencil, X } from 'lucide-react'
import type { MouseEvent } from 'react'
import type { ResolvedItem } from './selectors'
import { displayTitle } from './selectors'

interface Props {
  resolved: ResolvedItem
  /** Si la nota está fijada en el bloque (se puede cambiar o quitar). */
  pinned: boolean
  onEdit: () => void
  onReplace: () => void
  onRemove: () => void
  onMenu: (e: MouseEvent<HTMLElement>) => void
  className?: string
}

const BTN =
  'flex size-7 items-center justify-center rounded text-ink-2 hover:bg-hover hover:text-ink focus-visible:shadow-[var(--focus-ring)] focus-visible:outline-none disabled:cursor-not-allowed disabled:text-ink-muted disabled:hover:bg-transparent'

export function NoteQuickActions({ resolved, pinned, onEdit, onReplace, onRemove, onMenu, className = '' }: Props) {
  const title = displayTitle(resolved)
  const id = resolved.note.id
  const auto = 'La eligió el bloque automáticamente'
  // Los clics en los íconos no abren el editor completo ni inician un arrastre.
  const run = (fn: () => void) => (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    fn()
  }
  return (
    <div
      className={`flex items-center gap-0.5 rounded-md bg-surface/95 p-0.5 font-sans shadow-sm ring-1 ring-line-soft ${className}`}
      role="toolbar"
      aria-label={`Acciones rápidas de ${title}`}
      data-testid={`note-actions-${id}`}
      onMouseDown={(e) => e.stopPropagation()}
      draggable={false}
      onDragStart={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <button type="button" className={BTN} onClick={run(onEdit)} aria-label={`Editar nota: ${title}`} title="Editar nota" data-testid={`note-quick-edit-${id}`}>
        <Pencil className="size-3.5" aria-hidden />
      </button>
      <button type="button" className={BTN} onClick={run(onReplace)} disabled={!pinned} aria-label={`Cambiar nota: ${title}`} title={pinned ? 'Cambiar por otra nota (mismo lugar)' : auto} data-testid={`note-replace-${id}`}>
        <ArrowLeftRight className="size-3.5" aria-hidden />
      </button>
      <button type="button" className={`${BTN} hover:text-danger-ink`} onClick={run(onRemove)} disabled={!pinned} aria-label={`Quitar nota: ${title}`} title={pinned ? 'Quitar del bloque' : auto} data-testid={`note-remove-${id}`}>
        <X className="size-3.5" aria-hidden />
      </button>
      <button
        type="button"
        className={BTN}
        onClick={(e) => {
          e.stopPropagation()
          onMenu(e)
        }}
        aria-label={`Acciones de la nota ${title}`}
        title="Más acciones"
      >
        <MoreHorizontal className="size-3.5" aria-hidden />
      </button>
    </div>
  )
}
