import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { SAVED_IN } from '../../lib/api'
import { useToast } from '../../components/ui/toastContext'
import { useContenidos } from '../contenidos/contenidosStoreContext'
import { createDemoData } from './mockData'
import { StoreContext, type PortadaStore, type SaveStatus } from './portadaStoreContext'
import { portadaReducer, type PortadaAction } from './reducer'
import { portadaRepository, type LoadResult } from './storage'
import { containersWithChanges, diffPortada, validateForSave } from './changes'
import { lastTaxonomyMigration } from '../taxonomy/migration'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import { useModules } from '../reutilizables/modulesStoreContext'
import type { CategoryRef, Note, PortadaData, PortadaDoc } from './types'

/** Carga el estado desde el repositorio (asíncrono) y luego monta el editor. */
export function PortadaStoreProvider({ children, preloaded }: { children: ReactNode; preloaded?: LoadResult }) {
  const [initial, setInitial] = useState<LoadResult | null>(preloaded ?? null)
  const [loadError, setLoadError] = useState<string | null>(null)

  // Una sola carga por montaje del provider, aunque React (modo estricto) ejecute el efecto dos
  // veces: la carga puede migrar y reescribir los datos, y no debe repetirse.
  const loadOnce = useRef<Promise<LoadResult> | null>(null)

  useEffect(() => {
    // Datos ya cargados (sitio dibujado en el servidor, ADR 0026): no se vuelve a cargar.
    if (preloaded) return
    let cancelled = false
    loadOnce.current ??= portadaRepository.load()
    loadOnce.current
      .then((result) => !cancelled && setInitial(result))
      .catch((err: unknown) => !cancelled && setLoadError(err instanceof Error ? err.message : String(err)))
    return () => {
      cancelled = true
    }
  }, [preloaded])

  if (loadError) {
    return <p className="p-8 text-sm text-danger-ink">No se pudo cargar la portada: {loadError}</p>
  }
  if (!initial) {
    return (
      <p className="p-8 text-sm text-ink-secondary" role="status">
        Cargando…
      </p>
    )
  }
  return <LoadedStore initial={initial}>{children}</LoadedStore>
}

/** Documento de Portada sin las noticias (lo que se guarda y se compara). */
function docOf({ notes: _notes, categories: _categories, ...doc }: PortadaData): PortadaDoc {
  return doc
}

const withNotes = (doc: PortadaDoc, notes: Note[], categories: CategoryRef[]): PortadaData => ({ ...doc, notes, categories })

/**
 * Estado del editor de portada. Las ediciones viven como borrador en memoria hasta que se
 * guardan; "Descartar" vuelve a la última versión guardada.
 * Las noticias vienen del módulo Contenidos: se reflejan en `data.notes` pero no son parte del
 * borrador ni del guardado de Portada.
 */
function LoadedStore({ initial, children }: { initial: LoadResult; children: ReactNode }) {
  const toast = useToast()
  const { notes } = useContenidos()
  const { categories: allCategories, ensureDemo } = useTaxonomy()
  const categories = useMemo<CategoryRef[]>(() => allCategories.map(({ id, name, slug, active }) => ({ id, name, slug, active })), [allCategories])
  const [data, dispatch] = useReducer(portadaReducer, null, () => withNotes(initial.data, notes, categories))
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(initial.data))

  // Mantiene la copia de las noticias al día cuando se editan en Contenidos.
  useEffect(() => {
    dispatch({ type: 'syncNotes', notes, categories })
  }, [notes, categories])
  // La portada de ejemplo usa las categorías de ejemplo: que existan (por si se borraron).
  const demoChecked = useRef(false)
  useEffect(() => {
    if (demoChecked.current || initial.status === 'saved') return
    demoChecked.current = true
    void ensureDemo()
  }, [initial, ensureDemo])
  const doc = useMemo(() => docOf(data), [data])
  const [savedAt, setSavedAt] = useState<string | null>(initial.status === 'saved' ? initial.savedAt : null)
  const [lastError, setLastError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const warned = useRef(false)

  // Si la migración de arranque convirtió Portada (ADR 0012), los avisos de novedades salen de su versión original.
  const migratedFrom = initial.status === 'saved' ? (initial.migratedFrom ?? lastTaxonomyMigration()?.portadaMigratedFrom ?? null) : null
  useEffect(() => {
    if (warned.current) return
    if (initial.status === 'invalid') {
      warned.current = true
      toast.error(`${initial.reason} Se cargaron los datos de ejemplo.`)
    } else if (migratedFrom === 4) {
      warned.current = true
      toast.info('Nuevo: la estructura de regiones de cada template se puede editar en Modo Template → Editar estructura.')
    } else if (migratedFrom === 3) {
      warned.current = true
      toast.info('Nuevo: bloques en grilla de 12 columnas. Se agregó un “Bloque en grilla” de ejemplo a la Home.')
    } else if (migratedFrom === 1) {
      // Desde v2, la novedad de v3 es que las noticias pasan a Contenidos (avisa ese módulo).
      warned.current = true
      toast.info(`Se actualizaron los datos guardados de Portada al formato v${initial.data.schemaVersion}. Usá “Restaurar datos de ejemplo” para ver la demo completa.`)
    }
  }, [initial, migratedFrom, toast])

  const dirty = useMemo(() => JSON.stringify(doc) !== savedJson, [doc, savedJson])
  // Resumen de cambios para el diálogo de guardado y los indicadores por página.
  const savedDoc = useMemo(() => JSON.parse(savedJson) as PortadaDoc, [savedJson])
  // Módulos reutilizables (ADR 0019): las colocaciones siguen a lo guardado y al borrador de Portada.
  const { reportPortada } = useModules()
  useEffect(() => {
    reportPortada({ saved: savedDoc, draft: doc, readable: initial.status !== 'invalid' })
  }, [reportPortada, savedDoc, doc, initial.status])
  const changes = useMemo(() => diffPortada(savedDoc, doc), [doc, savedDoc])
  const changedContainers = useMemo(() => containersWithChanges(doc, changes), [doc, changes])
  const saveBlocker = useMemo(() => validateForSave({ ...doc, categories }), [doc, categories])
  const status: SaveStatus = saving ? 'saving' : lastError ? 'error' : dirty ? 'dirty' : 'clean'

  const save = useCallback(async () => {
    const invalid = validateForSave({ ...doc, categories })
    if (invalid) {
      toast.error(invalid)
      return false
    }
    setSaving(true)
    try {
      const result = await portadaRepository.save(doc)
      setSavedJson(JSON.stringify(doc))
      setSavedAt(result.savedAt)
      setLastError(null)
      toast.success(`Portada guardada ${SAVED_IN}.`)
      return true
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setLastError(message)
      toast.error(`No se pudo guardar: ${message}`)
      return false
    } finally {
      setSaving(false)
    }
  }, [doc, categories, toast])

  const discard = useCallback(() => {
    dispatch({ type: 'replace', data: withNotes(JSON.parse(savedJson) as PortadaDoc, notes, categories) })
    setLastError(null)
    toast.info('Se descartaron los cambios sin guardar.')
  }, [savedJson, notes, categories, toast])

  const restoreDemo = useCallback(async () => {
    await portadaRepository.clear()
    await ensureDemo()
    const demo = createDemoData()
    dispatch({ type: 'replace', data: withNotes(demo, notes, categories) })
    setSavedJson(JSON.stringify(demo))
    setSavedAt(null)
    setLastError(null)
    toast.success('Se restauró la portada de ejemplo.')
  }, [notes, categories, ensureDemo, toast])

  // Aviso del navegador al cerrar o recargar con cambios pendientes.
  useEffect(() => {
    if (!dirty) return
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  const trackedDispatch = useCallback((action: PortadaAction) => {
    setLastError(null)
    dispatch(action)
  }, [])

  const value = useMemo<PortadaStore>(
    () => ({ data, savedDoc, dispatch: trackedDispatch, status, savedAt, lastError, changes, changedContainers, saveBlocker, save, discard, restoreDemo }),
    [data, savedDoc, trackedDispatch, status, savedAt, lastError, changes, changedContainers, saveBlocker, save, discard, restoreDemo],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
