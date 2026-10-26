// Listados del sitio público (ADR 0030): las notas de un tag y de un autor, y la paginación (la búsqueda
// la hace la API, ADR 0032). Puros: los usan los `loader` (en el servidor, para responder 404 y armar los
// metadatos) y las vistas (con lo mismo).
import type { Note } from '../features/contenidos/types'

/** Notas por página en los listados. */
export const LISTING_SIZE = 20

type Listed = Pick<Note, 'id' | 'date'>

const byDate = <T extends Listed>(a: T, b: T) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)

export const notesForTag = <T extends Pick<Note, 'id' | 'date' | 'tagIds'>>(notes: readonly T[], tagId: string): T[] => notes.filter((n) => n.tagIds.includes(tagId)).sort(byDate)

export const notesForAuthor = <T extends Pick<Note, 'id' | 'date' | 'authorId'>>(notes: readonly T[], authorId: string): T[] => notes.filter((n) => n.authorId === authorId).sort(byDate)

/** Página pedida (`?pagina=`): 1 si falta o no es un número válido. */
export function pageParam(url: string): number {
  const n = Number(new URL(url, 'http://x').searchParams.get('pagina'))
  return Number.isInteger(n) && n >= 1 ? n : 1
}

export function paginate<T>(list: readonly T[], page: number, size = LISTING_SIZE) {
  const pages = Math.max(1, Math.ceil(list.length / size))
  return { items: list.slice((page - 1) * size, page * size), page, pages, total: list.length }
}
