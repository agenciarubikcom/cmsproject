import { ArrowLeftRight, FilePenLine, ListChecks, PencilLine, Trash2 } from 'lucide-react'
import type { DragEvent, MouseEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { MenuItem } from '../../components/ui/ContextMenu'
import { useContextMenu } from '../../components/ui/useContextMenu'
import { useToast } from '../../components/ui/toastContext'
import { useContenidos } from '../contenidos/contenidosStoreContext'
import { effectiveStatus, FIELD_LABELS, togglePublished, validateNote, type NoteField } from '../contenidos/selectors'
import { NOTE_STATUS } from './catalog'
import { useDrag } from './dndContext'
import type { NoteCardProps } from './NoteCard'
import { usePortada } from './portadaStoreContext'
import type { PortadaItem } from './types'

/**
 * Comportamiento de una nota dentro de un bloque de Modo Contenido: menú (clic derecho o ⋯), arrastre
 * y clic para abrir su editor. Lo comparten la tarjeta compacta (NoteCard) y la vista como el sitio
 * (SiteNoteItem), para que hagan exactamente lo mismo.
 */
export function useNoteControls({ resolved, object, page, actions }: NoteCardProps) {
  const { dispatch } = usePortada()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const { notes, patchNote } = useContenidos()
  const { start, payload } = useDrag()
  const toast = useToast()
  const menu = useContextMenu()
  const { item, note } = resolved
  // Fijada por el editor (manual o mixta) o elegida por los filtros.
  const manual = resolved.pinned ?? object.source === 'manual'
  const isDragging = payload?.kind === 'note' && payload.noteId === note.id && payload.fromObjectId === object.id
  const overridden = Boolean(item.tituloPortada?.trim() || item.copetePortada?.trim() || item.titleSize)
  const showImage = object.showImage && object.style !== 'solo-texto' && !item.hideAdjunto
  const showCopete = object.showCopete && !item.hideCopete && object.style !== 'compacto'
  const live = effectiveStatus(note)
  const status = NOTE_STATUS[live]

  const updateItem = (patch: Partial<PortadaItem>) =>
    dispatch({ type: 'updateItem', pageId: page.id, objectId: object.id, noteId: note.id, patch })

  // Acciones rápidas (íconos sobre la nota y menú): cambiarla por otra en el mismo lugar o quitarla.
  const replace = () => (actions.openReplaceNote ? actions.openReplaceNote(object.id, note.id) : actions.openObjectEditor(object.id, 'notas'))
  const remove = () => {
    dispatch({ type: 'removeNotes', pageId: page.id, objectId: object.id, noteIds: [note.id] })
    toast.info(`Se quitó la nota de “${object.name}”.`)
  }
  const edit = () => actions.openNoteEditor?.(note.id)

  const items: MenuItem[] = [
    { label: 'Editar contenido', icon: <FilePenLine className="size-4" />, onSelect: () => actions.openNoteEditor?.(note.id), hint: 'Edita la nota original' },
    {
      label: 'Publicada',
      checked: live === 'publicada',
      hint: 'Cambia el estado de la nota original',
      onSelect: async () => {
        // Se guarda en Contenidos al instante (no depende del “Guardar” de Portada).
        const patch = togglePublished(note)
        const errors = validateNote({ ...note, ...patch }, notes)
        const missing = Object.keys(errors) as NoteField[]
        if (missing.length > 0) {
          toast.error(`No se puede publicar: revisá ${missing.map((f) => FIELD_LABELS[f].toLowerCase()).join(', ')} en Contenidos.`)
          return
        }
        if (await patchNote(note.id, patch)) toast.info(`La nota quedó ${NOTE_STATUS[patch.status].label.toLowerCase()}.`)
      },
    },
  ]
  if (manual) {
    items.push(
      { label: 'Cambiar nota', icon: <ArrowLeftRight className="size-4" />, onSelect: replace, separatorBefore: true, hint: 'Otra nota en el mismo lugar' },
      { label: 'Editar columna', icon: <ListChecks className="size-4" />, onSelect: () => actions.openObjectEditor(object.id, 'notas') },
      {
        label: 'Quitar de la columna',
        icon: <Trash2 className="size-4" />,
        danger: true,
        onSelect: remove,
      },
      { label: 'Editar en página', icon: <PencilLine className="size-4" />, onSelect: () => actions.openEditInPage?.(object.id, note.id), separatorBefore: true },
      { label: 'Ocultar copete', checked: Boolean(item.hideCopete), onSelect: () => updateItem({ hideCopete: !item.hideCopete }) },
      { label: 'Ocultar adjunto', checked: Boolean(item.hideAdjunto), onSelect: () => updateItem({ hideAdjunto: !item.hideAdjunto }) },
    )
  }

  const openMenu = menu.openAtPointer
  // Clic en la nota: abre su editor completo en Contenidos. “Volver” regresa a esta página de Portada
  // (el borrador de Portada sigue en memoria: los cambios sin guardar no se pierden).
  const editorLink = { pathname: `/contenidos/${note.id}` }
  const editorState = { returnTo: `${pathname}${search}` }
  const openEditor = (e: MouseEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || e.button !== 0 || (e.target as HTMLElement).closest('button, a, input, [role=menu]')) return
    navigate(editorLink, { state: editorState })
  }

  return {
    menu,
    menuItems: items,
    openMenu,
    openEditor,
    editorLink,
    editorState,
    manual,
    isDragging,
    overridden,
    showImage,
    showCopete,
    live,
    status,
    edit,
    replace,
    remove,
    dragProps: {
      draggable: manual,
      onDragStart: (e: DragEvent) => start(e, { kind: 'note', noteId: note.id, fromObjectId: object.id }),
    },
  }
}

