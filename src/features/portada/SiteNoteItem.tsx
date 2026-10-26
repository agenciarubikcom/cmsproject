// Una noticia de un bloque en Modo Contenido con el aspecto del sitio: el contenido lo dibuja
// SiteBlocks (igual que la vista previa) y acá se suman los controles del editor, que no cambian el
// diseño: arrastrar, clic para editar, menú (clic derecho o ⋯) y marcas de estado.
import { CircleCheck, EyeOff, Paperclip, PencilLine } from 'lucide-react'
import type { ReactNode } from 'react'
import { ContextMenu } from '../../components/ui/ContextMenu'
import type { EditorActions } from './editorActions'
import { NoteQuickActions } from './NoteQuickActions'
import type { ResolvedItem } from './selectors'
import type { ItemAxis } from './SiteBlocks'
import type { Page, PortadaObject } from './types'
import { useNoteControls } from './useNoteControls'

interface Props {
  resolved: ResolvedItem
  object: PortadaObject
  page: Page
  actions: EditorActions
  axis: ItemAxis
  /** Indicador de “se suelta acá” antes o después de esta noticia. */
  drop?: 'before' | 'after'
  children: ReactNode
}

const MARK_BASE = 'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold shadow-sm ring-1 ring-line-soft'
const MARK = `${MARK_BASE} bg-surface/95`

export function SiteNoteItem({ resolved, object, page, actions, axis, drop, children }: Props) {
  const { menu, menuItems, openMenu, openEditor, manual, isDragging, overridden, live, status, dragProps, edit, replace, remove } = useNoteControls({ resolved, object, page, actions })
  const { item, note } = resolved
  const bar = axis === 'x' ? 'inset-y-0 w-1' : 'inset-x-0 h-1'
  return (
    <div
      data-dnd-item
      data-testid={`note-${note.id}`}
      data-site-note
      {...dragProps}
      onContextMenu={openMenu}
      onClick={openEditor}
      title="Clic para abrir la noticia en el editor · clic derecho para más acciones"
      className={`group/note relative rounded-sm outline-offset-4 transition ${axis === 'x' ? 'shrink-0' : ''} ${manual ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} ${
        isDragging ? 'opacity-40' : 'hover:outline-2 hover:outline-primary/50 focus-within:outline-2 focus-within:outline-primary/50'
      }`}
    >
      {drop && <span aria-hidden className={`absolute z-10 rounded bg-primary ${bar} ${drop === 'before' ? (axis === 'x' ? '-left-2' : '-top-2') : axis === 'x' ? '-right-2' : '-bottom-2'}`} />}
      {children}
      {/* Íconos de la nota: editar, cambiar por otra, quitar y más acciones. Aparecen al pasar el mouse o con
          el teclado (para no tapar el contenido); en pantallas táctiles, siempre. */}
      <NoteQuickActions resolved={resolved} pinned={manual} onEdit={edit} onReplace={replace} onRemove={remove} onMenu={openMenu} className="absolute top-1 left-1 z-10 opacity-0 transition-opacity focus-within:opacity-100 [@media(hover:none)]:opacity-100 group-hover/note:opacity-100" />
      {/* Marcas del editor (no forman parte del sitio): estado, cambios propios de esta portada y ocultos. */}
      <div className="pointer-events-none absolute top-1 right-1 flex flex-wrap justify-end gap-1 font-sans">
        {live !== 'publicada' && <span className={`${MARK_BASE} ${status.className}`}>{status.label}</span>}
        {overridden && (
          <span className={`${MARK} text-primary`} title="Título o copete propios de esta portada">
            <PencilLine className="size-3" aria-hidden /> Editada en portada
          </span>
        )}
        {item.hideCopete && (
          <span className={`${MARK} text-ink-secondary`} title="Copete oculto en este bloque">
            <EyeOff className="size-3" aria-hidden /> copete
          </span>
        )}
        {item.hideAdjunto && (
          <span className={`${MARK} text-ink-secondary`} title="Adjunto oculto en este bloque">
            <Paperclip className="size-3" aria-hidden /> imagen
          </span>
        )}
        {!manual && live === 'publicada' && (
          <span className={`${MARK} text-ink-secondary opacity-0 group-hover/note:opacity-100`} title="Elegida automáticamente">
            <CircleCheck className="size-3" aria-hidden /> auto
          </span>
        )}
      </div>
      {menu.position && <ContextMenu x={menu.position.x} y={menu.position.y} items={menuItems} label="Acciones de la nota" onClose={menu.close} />}
    </div>
  )
}
