import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useToast } from '../../components/ui/toastContext'
import { STORAGE_MODE } from '../../lib/api'
import { uid } from '../../lib/ids'
import { ContenidosContext, type ContenidosStore } from './contenidosStoreContext'
import { createDemoContenidos } from './mockData'
import { duplicateNote as makeCopy } from './selectors'
import { contenidosRepository, type ContenidosLoadResult } from './storage'
import { lastTaxonomyMigration } from '../taxonomy/migration'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import { useUsuarios } from '../usuarios/usuariosStoreContext'
import { normalizePromo } from './promo'
import { toStoredNote, withTaxonomyNames } from './taxonomyLinks'
import type { Note, StoredNote } from './types'

/**
 * Noticias de toda la aplicación. A diferencia de Portada (borrador + “Guardar”), cada noticia
 * se guarda al confirmar su formulario: el borrador de edición vive en el editor.
 * Envuelve a Portada, que muestra estas noticias y guarda solo referencias a ellas.
 */
export function ContenidosStoreProvider({ children, preloaded }: { children: ReactNode; preloaded?: ContenidosLoadResult }) {
  const [initial, setInitial] = useState<ContenidosLoadResult | null>(preloaded ?? null)
  const [loadError, setLoadError] = useState<string | null>(null)
  // Una sola carga aunque el modo estricto ejecute el efecto dos veces (la carga puede importar datos).
  const loadOnce = useRef<Promise<ContenidosLoadResult> | null>(null)

  useEffect(() => {
    // Datos ya cargados (sitio dibujado en el servidor, ADR 0026): no se vuelve a cargar.
    if (preloaded) return
    let cancelled = false
    loadOnce.current ??= contenidosRepository.load()
    loadOnce.current
      .then((result) => !cancelled && setInitial(result))
      .catch((err: unknown) => !cancelled && setLoadError(err instanceof Error ? err.message : String(err)))
    return () => {
      cancelled = true
    }
  }, [preloaded])

  if (loadError) return <p className="p-8 text-sm text-danger-ink">No se pudieron cargar las noticias: {loadError}</p>
  if (!initial) {
    return (
      <p className="p-8 text-sm text-ink-secondary" role="status">
        Cargando…
      </p>
    )
  }
  return <LoadedContenidos initial={initial}>{children}</LoadedContenidos>
}

function LoadedContenidos({ initial, children }: { initial: ContenidosLoadResult; children: ReactNode }) {
  const toast = useToast()
  const { index, ensureDemo } = useTaxonomy()
  const { usersById, ensureDemo: ensureDemoUsers } = useUsuarios()
  // Quién firma: el nombre sale de Usuarios (ADR 0017); si el usuario ya no existe, queda vacío.
  const authorName = useCallback((id: string) => usersById.get(id)?.name ?? '', [usersById])
  // Se guardan ids (categoryId, tagIds); hacia afuera las notas llevan además los nombres (ADR 0012).
  const [stored, setStored] = useState<StoredNote[]>(initial.data.notes)
  // Última lista confirmada, para encadenar operaciones sin cierres desactualizados.
  const current = useRef(stored)
  const warned = useRef(false)
  // La promo se normaliza al leer (campo opcional, ADR 0014): solo valores seguros.
  const notes = useMemo(() => stored.map((n) => withTaxonomyNames(n.promo === undefined ? n : { ...n, promo: normalizePromo(n.promo) }, index, authorName)), [stored, index, authorName])

  // Las noticias de ejemplo usan categorías y tags de ejemplo: que existan (por si se borraron).
  const demoChecked = useRef(false)
  useEffect(() => {
    if (demoChecked.current || initial.status === 'saved') return
    demoChecked.current = true
    void ensureDemo({ tags: true })
    void ensureDemoUsers()
  }, [initial, ensureDemo, ensureDemoUsers])

  useEffect(() => {
    if (warned.current) return
    if (initial.status === 'invalid') {
      warned.current = true
      toast.error(`${initial.reason} Se cargaron las noticias de ejemplo.`)
    } else if (lastTaxonomyMigration()?.legacyNotesImported) {
      warned.current = true
      toast.info('Las noticias guardadas en Portada se trasladaron al módulo Contenidos.')
    }
  }, [initial, toast])

  /** Persiste la lista nueva; si falla, no cambia nada y avisa. */
  const commit = useCallback(
    async (next: StoredNote[]): Promise<boolean> => {
      try {
        await contenidosRepository.save(next)
        current.current = next
        setStored(next)
        return true
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        toast.error(STORAGE_MODE === 'api' ? `No se pudo guardar: ${message}` : `No se pudo guardar en este navegador: ${message}. Si subiste una imagen grande, probá con una más liviana.`)
        return false
      }
    },
    [toast],
  )

  const saveNote = useCallback(
    async (note: Note) => {
      const stamped = toStoredNote({ ...note, updatedAt: new Date().toISOString() })
      const list = current.current
      const exists = list.some((n) => n.id === note.id)
      return commit(exists ? list.map((n) => (n.id === note.id ? stamped : n)) : [stamped, ...list])
    },
    [commit],
  )

  const patchNote = useCallback(
    async (id: string, patch: Partial<Note>) => {
      const note = current.current.find((n) => n.id === id)
      if (!note) return false
      return saveNote({ ...withTaxonomyNames(note, index, authorName), ...patch })
    },
    [saveNote, index, authorName],
  )

  const updateNotes = useCallback(
    async (change: (n: StoredNote) => StoredNote) => {
      const list = current.current
      const now = new Date().toISOString()
      let changed = 0
      const next = list.map((n) => {
        const m = change(n)
        if (m === n) return n
        changed++
        return { ...m, updatedAt: now }
      })
      if (changed === 0) return 0
      return (await commit(next)) ? changed : -1
    },
    [commit],
  )

  const duplicateNote = useCallback(
    async (id: string) => {
      const list = current.current
      const original = list.find((n) => n.id === id)
      if (!original) return null
      const copy = makeCopy(withTaxonomyNames(original, index, authorName), uid('nota'), new Date().toISOString(), notes)
      const at = list.indexOf(original)
      const ok = await commit([...list.slice(0, at), toStoredNote(copy), ...list.slice(at)])
      return ok ? copy : null
    },
    [commit, index, notes, authorName],
  )

  const deleteNote = useCallback(async (id: string) => commit(current.current.filter((n) => n.id !== id)), [commit])

  const restoreDemo = useCallback(async () => {
    try {
      await contenidosRepository.clear()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
      return
    }
    await ensureDemo({ tags: true })
    await ensureDemoUsers()
    // Con la API, la base ya tiene las de ejemplo: se leen de ahí (mismas fechas y versiones).
    const demo = STORAGE_MODE === 'api' ? (await contenidosRepository.load()).data.notes : createDemoContenidos().notes
    current.current = demo
    setStored(demo)
    toast.success('Se restauraron las noticias de ejemplo.')
  }, [toast, ensureDemo, ensureDemoUsers])

  const value = useMemo<ContenidosStore>(
    () => ({ notes, saveNote, patchNote, updateNotes, duplicateNote, deleteNote, restoreDemo }),
    [notes, saveNote, patchNote, updateNotes, duplicateNote, deleteNote, restoreDemo],
  )
  return <ContenidosContext.Provider value={value}>{children}</ContenidosContext.Provider>
}
