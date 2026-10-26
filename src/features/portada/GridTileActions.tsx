// Íconos sobre una noticia de un bloque en grilla (Modo Contenido), con su menú.
import { ContextMenu } from '../../components/ui/ContextMenu'
import type { EditorActions } from './editorActions'
import { NoteQuickActions } from './NoteQuickActions'
import type { ResolvedItem } from './selectors'
import type { Page, PortadaObject } from './types'
import { useNoteControls } from './useNoteControls'

export function GridTileActions({ resolved, object, page, actions }: { resolved: ResolvedItem; object: PortadaObject; page: Page; actions: EditorActions }) {
  const { menu, menuItems, openMenu, manual, edit, replace, remove } = useNoteControls({ resolved, object, page, actions })
  return (
    <>
      <NoteQuickActions resolved={resolved} pinned={manual} onEdit={edit} onReplace={replace} onRemove={remove} onMenu={openMenu} className="absolute top-1 left-1 z-10 opacity-0 transition-opacity focus-within:opacity-100 [@media(hover:none)]:opacity-100 group-hover/tile:opacity-100" />
      {menu.position && <ContextMenu x={menu.position.x} y={menu.position.y} items={menuItems} label="Acciones de la nota" onClose={menu.close} />}
    </>
  )
}
