// Búsqueda interna de notas en el panel (ADR 0032). Con la API, la hace PostgreSQL (en español, por
// relevancia, en todos los estados): se pide 250 ms después de dejar de escribir. Mientras tanto, y sin
// la API, se busca en el navegador con las mismas palabras y campos (`matchesSearch`).
import { useEffect, useMemo, useState } from 'react'
import { api, STORAGE_MODE } from '../../lib/api'
import { matchesSearch, searchTerms } from './search'
import type { Note } from './types'

export interface NoteSearch {
  /** null = sin búsqueda (todas las notas pasan). */
  matches: ((n: Note) => boolean) | null
  /** Posición de cada nota por relevancia (solo con los resultados del servidor). */
  rank: Map<string, number> | null
}

export function useNoteSearch(query: string): NoteSearch {
  const key = searchTerms(query).join(' ')
  const [remote, setRemote] = useState<{ key: string; ids: string[] } | null>(null)
  useEffect(() => {
    if (STORAGE_MODE !== 'api' || !key) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      void api<{ ids: string[] }>('GET', `/api/notes/search?q=${encodeURIComponent(key)}`).then((r) => {
        if (!cancelled && r.ok) setRemote({ key, ids: r.data.ids })
      })
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [key])
  return useMemo(() => {
    if (!key) return { matches: null, rank: null }
    if (remote?.key === key) {
      const rank = new Map(remote.ids.map((id, i) => [id, i]))
      return { matches: (n: Note) => rank.has(n.id), rank }
    }
    const terms = key.split(' ')
    return { matches: (n: Note) => matchesSearch(n, terms), rank: null }
  }, [key, remote])
}
