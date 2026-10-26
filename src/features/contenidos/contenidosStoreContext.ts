import { createContext, useContext } from 'react'
import type { Note, StoredNote } from './types'

export interface ContenidosStore {
  notes: Note[]
  /** Crea o reemplaza una noticia y la guarda. Devuelve false si no se pudo guardar. */
  saveNote: (note: Note) => Promise<boolean>
  /** Cambia algunos campos de una noticia guardada (ediciones rápidas desde Portada). */
  patchNote: (id: string, patch: Partial<Note>) => Promise<boolean>
  /** Crea una copia en borrador. Devuelve la copia o null si falló. */
  /**
   * Cambia varias noticias de una vez (p. ej. reasignar una categoría que se elimina). `change`
   * devuelve la misma nota si no la cambia. Devuelve cuántas cambió, o -1 si no se pudo guardar.
   */
  updateNotes: (change: (n: StoredNote) => StoredNote) => Promise<number>
  duplicateNote: (id: string) => Promise<Note | null>
  deleteNote: (id: string) => Promise<boolean>
  restoreDemo: () => Promise<void>
}

export const ContenidosContext = createContext<ContenidosStore | null>(null)

export function useContenidos(): ContenidosStore {
  const ctx = useContext(ContenidosContext)
  if (!ctx) throw new Error('useContenidos debe usarse dentro de ContenidosStoreProvider')
  return ctx
}
