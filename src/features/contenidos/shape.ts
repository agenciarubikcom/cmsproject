// Forma mínima de una noticia guardada (la usan el repositorio local y la API, ADR 0023). Pura.
import type { StoredNote } from './types'

export function isStoredNote(n: unknown): n is StoredNote {
  const x = n as Partial<StoredNote> | null
  return Boolean(x && typeof x.id === 'string' && typeof x.title === 'string' && typeof x.categoryId === 'string' && typeof x.authorId === 'string' && Array.isArray(x.tagIds) && x.body?.type === 'doc')
}
