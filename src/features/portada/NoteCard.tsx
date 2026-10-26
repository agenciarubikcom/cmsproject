import { CircleCheck, EyeOff, GripVertical, PencilLine, Paperclip } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ContextMenu } from '../../components/ui/ContextMenu'
import { Badge } from '../../components/ui/Field'
import type { EditorActions } from './editorActions'
import { NoteQuickActions } from './NoteQuickActions'
import { PromoMedia } from '../contenidos/PromoMedia'
import { displayCopete, displayMedia, displayTitle, formatDate, hasMedia, type ResolvedItem } from './selectors'
import type { Page, PortadaObject } from './types'
import { useNoteControls } from './useNoteControls'

export interface NoteCardProps {
  resolved: ResolvedItem
  object: PortadaObject
  page: Page
  actions: EditorActions
}

export function NoteCard({ resolved, object, page, actions }: NoteCardProps) {
  const { menu, menuItems: items, openMenu, openEditor, editorLink, editorState, manual, isDragging, overridden, showImage, showCopete, status, live, dragProps, edit, replace, remove } = useNoteControls({ resolved, object, page, actions })
  const { item, note } = resolved
  return (
    <div
      data-dnd-item
      data-testid={`note-${note.id}`}
      {...dragProps}
      onContextMenu={openMenu}
      onClick={openEditor}
      title="Clic para editar la noticia"
      className={`group/note relative flex gap-2 rounded border border-line-soft bg-white p-2 transition ${manual ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} ${
        isDragging ? 'opacity-40' : 'hover:border-line hover:shadow-sm'
      }`}
    >
      {manual && <GripVertical className="mt-0.5 size-4 shrink-0 text-ink-muted group-hover/note:text-ink-secondary" aria-hidden />}
      {showImage && hasMedia(resolved) && (
        // Imagen o video de la promo; en el editor el video no se reproduce (solo la imagen y la marca).
        <PromoMedia {...displayMedia(resolved)} mode="poster" className={`shrink-0 rounded ${object.style === 'imagen-grande' ? 'h-16 w-28' : 'h-11 w-16'}`} />
      )}
      <div className="min-w-0 flex-1">
        {/* Título y copete con la tipografía del sitio (General); los controles siguen con la del panel. */}
        <p className={`font-site-heading leading-snug font-semibold text-ink ${object.style === 'compacto' ? 'text-xs' : 'text-sm'}`} data-testid={`note-title-${note.id}`}>
          {/* El título es un enlace real: accesible con teclado y se puede abrir en otra pestaña. */}
          <Link to={editorLink} state={editorState} className="cursor-pointer hover:text-primary hover:underline focus-visible:underline" draggable={false} data-testid={`note-edit-${note.id}`}>
            {displayTitle(resolved)}
          </Link>
        </p>
        {showCopete && <p className="mt-0.5 line-clamp-2 font-site-summary text-xs text-ink-secondary">{displayCopete(resolved)}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-ink-secondary">
          <Badge className={status.className}>{status.label}</Badge>
          <span>{note.section}</span>
          {(object.showDate || object.showAuthor) && <span>·</span>}
          {object.showDate && <span>{formatDate(note.date)}</span>}
          {object.showAuthor && <span>{note.author}</span>}
          {overridden && (
            <Badge className="bg-primary-soft text-primary ring-primary/20">
              <PencilLine className="mr-0.5 size-3" aria-hidden />
              Editada en portada
            </Badge>
          )}
          {item.hideCopete && (
            <span className="inline-flex items-center gap-0.5" title="Copete oculto en este bloque">
              <EyeOff className="size-3" /> copete
            </span>
          )}
          {item.hideAdjunto && (
            <span className="inline-flex items-center gap-0.5" title="Adjunto oculto en este bloque">
              <Paperclip className="size-3" /> oculto
            </span>
          )}
          {!manual && live === 'publicada' && (
            <span className="inline-flex items-center gap-0.5 text-ink-secondary" title="Elegida automáticamente">
              <CircleCheck className="size-3" /> auto
            </span>
          )}
        </div>
      </div>
      <NoteQuickActions resolved={resolved} pinned={manual} onEdit={edit} onReplace={replace} onRemove={remove} onMenu={openMenu} className="absolute top-1 right-1 z-10 opacity-0 transition-opacity focus-within:opacity-100 [@media(hover:none)]:opacity-100 group-hover/note:opacity-100" />
      {menu.position && <ContextMenu x={menu.position.x} y={menu.position.y} items={items} label="Acciones de la nota" onClose={menu.close} />}
    </div>
  )
}
