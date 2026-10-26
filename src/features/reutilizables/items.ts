// Noticias de un módulo reutilizable: siempre con el motor de selección (ADR 0009 y 0019).
import { selectNotes, type SelectionContext } from '../contenidos/selection'
import type { Note } from '../contenidos/types'
import type { ResolvedItem } from '../portada/selectors'
import { fillSlots } from './grid'
import type { ResolvedModule } from './types'

/**
 * Noticias de un módulo con el motor de selección (`site`: solo publicadas, también las fijadas).
 * En la grilla, cada noticia ocupa una posición (`item.id` y `item.layout` de la posición).
 */
export function moduleItems(resolved: ResolvedModule, notes: Note[], opts: { context?: SelectionContext; site?: boolean; now?: number } = {}): ResolvedItem[] {
  if (resolved.grid) return fillSlots(resolved.grid.slots, notes, resolved.selection, { pinned: resolved.pinned, ...opts }).items
  const result = selectNotes(notes, resolved.selection, { pinned: resolved.pinned, context: opts.context, now: opts.now, liveOnlyPinned: opts.site })
  return result.items.map(({ note, pinned }) => ({ item: { noteId: note.id }, note, pinned }))
}
