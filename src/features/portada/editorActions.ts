/** Acciones que abren modales/paneles; las provee la pantalla (Modo Contenido o Template). */
export interface EditorActions {
  openObjectEditor: (objectId: string, tab?: 'propiedades' | 'notas') => void
  openEditInPage?: (objectId: string, noteId: string) => void
  openNoteEditor?: (noteId: string) => void
  openPickerFor?: (objectId: string) => void
  /** Diálogo para buscar y agregar notas a un bloque (Modo Contenido). */
  openAddNotes?: (objectId: string) => void
  /** Diálogo para cambiar una nota fijada por otra en el mismo lugar (Modo Contenido). */
  openReplaceNote?: (objectId: string, noteId: string) => void
}

export type EditorMode = 'contenido' | 'template'
