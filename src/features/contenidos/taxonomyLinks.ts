// Notas ↔ categorías y tags (ADR 0012). La nota guarda ids (`categoryId`, `tagIds`); los nombres
// (`section`, `tags`) se derivan al leer con la taxonomía actual, así un cambio de nombre se ve en
// todos lados y nada queda desactualizado. Funciones puras.
import type { TaxonomyIndex } from '../taxonomy/types'
import { withLiveblogDefaults } from './liveblog'
import type { Note, StoredNote } from './types'

/** Nombre de quien firma a partir de su id ('' si no existe). Lo da el módulo Usuarios (ADR 0017). */
export type AuthorNames = (authorId: string) => string

/**
 * La nota con los nombres de su categoría, sus tags (los ids que ya no existen se omiten en `tags`) y
 * su autor. Sin `authorName` se conserva el nombre que traiga la nota.
 */
export function withTaxonomyNames(note: StoredNote | Note, index: TaxonomyIndex, authorName?: AuthorNames): Note {
  const normalized = withLiveblogDefaults(note as Note | StoredNote)
  const tagIds = Array.isArray(note.tagIds) ? note.tagIds : []
  const authorId = typeof normalized.authorId === 'string' ? normalized.authorId : ''
  return {
    ...(normalized as StoredNote),
    categoryId: typeof normalized.categoryId === 'string' ? normalized.categoryId : '',
    tagIds,
    authorId,
    author: authorName ? authorName(authorId) : typeof (normalized as Note).author === 'string' ? (normalized as Note).author : '',
    section: index.categories.get(normalized.categoryId)?.name ?? '',
    tags: tagIds.flatMap((id) => {
      const t = index.tags.get(id)
      return t ? [t.name] : []
    }),
  }
}

/** Lo que se guarda: sin los nombres derivados (y sin tags repetidos). */
export function toStoredNote(note: Note | StoredNote): StoredNote {
  const rest = { ...withLiveblogDefaults(note as Note | StoredNote) } as Partial<Note>
  delete rest.section
  delete rest.tags
  delete rest.author
  return { ...(rest as StoredNote), tagIds: [...new Set(note.tagIds ?? [])] }
}

/** ¿Usa la nota esta categoría o este tag? (para contar relaciones). */
export function noteUsesCategory(note: Pick<StoredNote, 'categoryId'>, id: string): boolean {
  return note.categoryId === id
}

export function noteUsesTag(note: Pick<StoredNote, 'tagIds'>, id: string): boolean {
  return Array.isArray(note.tagIds) && note.tagIds.includes(id)
}
