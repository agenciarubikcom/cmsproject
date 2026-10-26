// Búsqueda de notas (ADR 0032). Funciones puras que comparten el panel y la API:
// - el texto en el que se busca, sin acentos y en minúsculas, en dos partes: título y volanta (pesan más)
//   y bajada, cuerpo y SEO;
// - las palabras de una búsqueda (sin acentos, de 2 letras o más, hasta 8).
// En la base (PostgreSQL), ese texto alimenta la búsqueda de texto en español (raíces de las palabras:
// «cruceros» encuentra «crucero»); sin la API, el panel busca en el navegador con lo mismo.
import { plainText } from './selectors'
import type { Note, StoredNote } from './types'

/** Texto sin acentos y en minúsculas (la ñ queda como n, como al escribir sin tilde). */
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

type Searchable = Pick<StoredNote | Note, 'title' | 'volanta' | 'copete' | 'body' | 'seo'>

/** Las dos partes del texto de búsqueda de una nota. */
export function noteSearchText(n: Searchable): { title: string; body: string } {
  return {
    title: fold([n.title, n.volanta].join(' ')).replace(/\s+/g, ' ').trim(),
    body: fold([n.copete, plainText(n.body), n.seo?.title ?? '', n.seo?.description ?? ''].join(' ')).replace(/\s+/g, ' ').trim(),
  }
}

export const MAX_SEARCH = 100

/** Palabras de la búsqueda (solo letras y números: también es seguro armar con ellas la consulta). */
export function searchTerms(q: string): string[] {
  return [...new Set(fold(q.slice(0, MAX_SEARCH)).split(/[^a-z0-9]+/).filter((w) => w.length >= 2))].slice(0, 8)
}

/** Sin la API: notas que tienen todas las palabras (la última puede estar a medio escribir). */
export function matchesSearch(n: Searchable, terms: string[]): boolean {
  if (terms.length === 0) return true
  const t = noteSearchText(n)
  const text = ` ${t.title} ${t.body} `
  return terms.every((w) => text.includes(w))
}
