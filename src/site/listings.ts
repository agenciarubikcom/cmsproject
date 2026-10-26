// Listados del sitio público (ADR 0030): las notas de un tag, de un autor y la búsqueda. Puros: los usan
// los `loader` (en el servidor, para responder 404 y armar los metadatos) y las vistas (con lo mismo).
import { plainText } from '../features/contenidos/selectors'
import type { Note, StoredNote } from '../features/contenidos/types'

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

/** Texto sin acentos y en minúsculas, para comparar. */
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Palabras de la búsqueda (sin repetir, de 2 letras o más, hasta 8). */
export function searchTerms(q: string): string[] {
  return [...new Set(fold(q).split(/[^a-z0-9ñ]+/).filter((w) => w.length >= 2))].slice(0, 8)
}

export const MAX_QUERY = 100

/**
 * Notas que tienen todas las palabras, en el título, la volanta, la bajada, el cuerpo, la sección, los
 * tags o la firma. Primero las que las tienen en el título; después, por fecha. Corre en el servidor,
 * con el cuerpo de cada nota (al navegador no viaja).
 */
export function searchNotes(notes: readonly StoredNote[], q: string, names: { category: (id: string) => string; tags: (ids: string[]) => string[]; author: (id: string) => string }): string[] {
  const terms = searchTerms(q.slice(0, MAX_QUERY))
  if (terms.length === 0) return []
  const scored = notes.flatMap((n) => {
    const title = fold(n.title)
    const text = fold([n.title, n.volanta, n.copete, plainText(n.body), names.category(n.categoryId), ...names.tags(n.tagIds), names.author(n.authorId)].join(' '))
    if (!terms.every((t) => text.includes(t))) return []
    return [{ n, score: terms.filter((t) => title.includes(t)).length }]
  })
  return scored.sort((a, b) => b.score - a.score || byDate(a.n, b.n)).map((x) => x.n.id)
}
