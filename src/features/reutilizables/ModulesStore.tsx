import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { SAVED_IN } from '../../lib/api'
import { useToast } from '../../components/ui/toastContext'
import { uid } from '../../lib/ids'
import { useNoteTemplates } from '../notetemplates/noteTemplatesStoreContext'
import type { PortadaDoc } from '../portada/types'
import { createDemoModules } from './demo'
import { htmlSignature } from './grid'
import { copyModule, normalizeModule, normalizeOverrides, validateModule } from './model'
import { ModulesContext, type ModulesStore } from './modulesStoreContext'
import { modulesRepository, type ModulesLoadResult } from './storage'
import { noteTemplateAnchors, placementsByModule, portadaAnchors, syncPlacements, type Anchor } from './sync'
import type { ModulesData } from './types'

/**
 * Módulos reutilizables (ADR 0019). Va dentro de Diseño de notas y envuelve a Portada: las dos le
 * informan sus anclas para mantener al día la colección de colocaciones.
 */
export function ModulesStoreProvider({ children, preloaded }: { children: ReactNode; preloaded?: ModulesLoadResult }) {
  const [initial, setInitial] = useState<ModulesLoadResult | null>(preloaded ?? null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const loadOnce = useRef<Promise<ModulesLoadResult> | null>(null)

  useEffect(() => {
    // Datos ya cargados (sitio dibujado en el servidor, ADR 0026): no se vuelve a cargar.
    if (preloaded) return
    let cancelled = false
    loadOnce.current ??= modulesRepository.load()
    loadOnce.current
      .then((r) => !cancelled && setInitial(r))
      .catch((err: unknown) => !cancelled && setLoadError(err instanceof Error ? err.message : String(err)))
    return () => {
      cancelled = true
    }
  }, [preloaded])

  if (loadError) return <p className="p-8 text-sm text-danger-ink">No se pudieron cargar los módulos: {loadError}</p>
  if (!initial) {
    return (
      <p className="p-8 text-sm text-ink-secondary" role="status">
        Cargando…
      </p>
    )
  }
  return <LoadedModules initial={initial}>{children}</LoadedModules>
}

interface PortadaReport {
  saved: PortadaDoc
  draft: PortadaDoc
  readable: boolean
}

function LoadedModules({ initial, children }: { initial: ModulesLoadResult; children: ReactNode }) {
  const toast = useToast()
  const { templates: noteTemplates } = useNoteTemplates()
  const [data, setData] = useState<ModulesData>(initial.data)
  const current = useRef(data)
  const warned = useRef(false)
  // Con la biblioteca de ejemplo sin guardar, la sincronización queda en memoria: nada se escribe
  // hasta el primer cambio del usuario (así abrir una pantalla no guarda datos que nadie tocó).
  const persisted = useRef(initial.status === 'saved')
  const [portada, setPortada] = useState<PortadaReport | null>(null)
  const [drafts, setDrafts] = useState<Record<string, Anchor[]>>({})

  useEffect(() => {
    if (warned.current) return
    warned.current = true
    if (initial.status === 'invalid') toast.error(`${initial.reason} La biblioteca de módulos arranca vacía.`)
  }, [initial, toast])

  const commit = useCallback(
    async (next: ModulesData) => {
      try {
        await modulesRepository.save({ modules: next.modules, placements: next.placements })
        persisted.current = true
        current.current = next
        setData(next)
        return true
      } catch (err) {
        toast.error(`No se pudo guardar ${SAVED_IN}: ${err instanceof Error ? err.message : String(err)}`)
        return false
      }
    },
    [toast],
  )

  /** Cambios que hace la sincronización (no el usuario): se guardan solo si la biblioteca ya estaba guardada. */
  const commitSync = useCallback(
    (next: ModulesData) => {
      if (persisted.current) return void commit(next)
      current.current = next
      setData(next)
    },
    [commit],
  )

  // --- Sincronización de las colocaciones con lo guardado y los borradores ---
  useEffect(() => {
    const d = current.current
    // Sin el informe de Portada todavía no se sabe qué hay ahí: sus colocaciones no se tocan.
    const unknownKinds = new Set<'portada' | 'nota'>(portada?.readable ? [] : ['portada'])
    const saved = [...(portada?.readable ? portadaAnchors(portada.saved) : []), ...noteTemplateAnchors(noteTemplates)]
    // La Portada de ejemplo usa el módulo de ejemplo (ADR 0021): si se restauró y falta, se vuelve a sumar.
    const demoMissing = createDemoModules().filter((m) => saved.some((a) => a.moduleId === m.id) && !d.modules.some((x) => x.id === m.id))
    if (demoMissing.length) {
      commitSync({ ...d, modules: [...d.modules, ...demoMissing] })
      return
    }
    const draftAnchors = [...(portada?.readable ? portadaAnchors(portada.draft) : []), ...Object.values(drafts).flat()]
    const { placements, changed } = syncPlacements(d.placements, { saved, drafts: draftAnchors, unknownKinds, moduleIds: new Set(d.modules.map((m) => m.id)) }, new Date().toISOString())
    if (changed) commitSync({ ...d, placements })
  }, [portada, noteTemplates, drafts, data.modules, commitSync])

  const reportPortada = useCallback<ModulesStore['reportPortada']>((r) => setPortada(r), [])
  const reportDraft = useCallback<ModulesStore['reportDraft']>((key, anchors) => {
    setDrafts((prev) => {
      if (!anchors) {
        if (!(key in prev)) return prev
        const next = { ...prev }
        delete next[key]
        return next
      }
      return JSON.stringify(prev[key]) === JSON.stringify(anchors) ? prev : { ...prev, [key]: anchors }
    })
  }, [])

  // --- Definiciones ---
  const saveModule = useCallback<ModulesStore['saveModule']>(
    async (m, opts = {}) => {
      const d = current.current
      const now = new Date().toISOString()
      const before = d.modules.find((x) => x.id === m.id)
      // El código HTML lo cargan o cambian solo quienes tienen el permiso (también se controla acá, no solo en la pantalla).
      if (!opts.canCode && htmlSignature(before?.grid) !== htmlSignature(m.grid)) return { ok: false, errors: { grid: 'Tu perfil no puede cargar ni cambiar código HTML en los módulos.' } }
      const errors = validateModule(m, d.modules)
      if (Object.keys(errors).length) return { ok: false, errors }
      const clean = normalizeModule({ ...m, updatedAt: now }, now)
      if (!clean) return { ok: false, errors: { name: 'Faltan datos del módulo.' } }
      const exists = d.modules.some((x) => x.id === clean.id)
      const ok = await commit({ ...d, modules: exists ? d.modules.map((x) => (x.id === clean.id ? clean : x)) : [...d.modules, clean] })
      return ok ? { ok: true } : { ok: false, errors: {} }
    },
    [commit],
  )

  const duplicateModule = useCallback<ModulesStore['duplicateModule']>(
    async (id) => {
      const d = current.current
      const src = d.modules.find((m) => m.id === id)
      if (!src) return null
      const copy = copyModule(src, uid('mod'), new Date().toISOString(), d.modules.map((m) => m.name))
      return (await commit({ ...d, modules: [...d.modules, copy] })) ? copy : null
    },
    [commit],
  )

  const setActive = useCallback<ModulesStore['setActive']>(
    async (id, active) => {
      const d = current.current
      return commit({ ...d, modules: d.modules.map((m) => (m.id === id ? { ...m, active, updatedAt: new Date().toISOString() } : m)) })
    },
    [commit],
  )

  const deleteModule = useCallback<ModulesStore['deleteModule']>(
    async (id) => {
      const d = current.current
      const used = d.placements.filter((p) => p.moduleId === id)
      if (used.length) return { ok: false, error: `Se usa en ${used.length} ${used.length === 1 ? 'lugar' : 'lugares'}: quitalo de ahí primero (o desactivalo).` }
      return (await commit({ ...d, modules: d.modules.filter((m) => m.id !== id) })) ? { ok: true } : { ok: false, error: 'No se pudo guardar.' }
    },
    [commit],
  )

  // --- Colocaciones ---
  const patchPlacement = useCallback(
    async (placementId: string, patch: (p: ModulesData['placements'][number]) => ModulesData['placements'][number]) => {
      const d = current.current
      if (!d.placements.some((p) => p.id === placementId)) return false
      return commit({ ...d, placements: d.placements.map((p) => (p.id === placementId ? { ...patch(p), updatedAt: new Date().toISOString() } : p)) })
    },
    [commit],
  )

  const setOverrides = useCallback<ModulesStore['setOverrides']>(
    async (placementId, overrides, moduleId) => {
      const d = current.current
      if (d.placements.some((p) => p.id === placementId)) return patchPlacement(placementId, (p) => ({ ...p, ...(moduleId && d.modules.some((m) => m.id === moduleId) ? { moduleId } : {}), overrides: normalizeOverrides(overrides) }))
      if (!moduleId || !d.modules.some((m) => m.id === moduleId)) return false
      // Ancla recién agregada en un borrador: la sincronización completa el lugar.
      const now = new Date().toISOString()
      return commit({ ...d, placements: [...d.placements, { id: placementId, moduleId, target: null, order: 0, status: 'pendiente', overrides: normalizeOverrides(overrides), createdAt: now, updatedAt: now }] })
    },
    [commit, patchPlacement],
  )

  const setPlacementModule = useCallback<ModulesStore['setPlacementModule']>(
    (placementId, moduleId) => (current.current.modules.some((m) => m.id === moduleId) ? patchPlacement(placementId, (p) => ({ ...p, moduleId })) : Promise.resolve(false)),
    [patchPlacement],
  )

  const detachPlacement = useCallback<ModulesStore['detachPlacement']>(
    async (placementId) => {
      const d = current.current
      const p = d.placements.find((x) => x.id === placementId)
      const src = p && d.modules.find((m) => m.id === p.moduleId)
      if (!p || !src) return null
      const now = new Date().toISOString()
      const copy = copyModule(src, uid('mod'), now, d.modules.map((m) => m.name))
      const ok = await commit({ ...d, modules: [...d.modules, copy], placements: d.placements.map((x) => (x.id === placementId ? { ...x, moduleId: copy.id, updatedAt: now } : x)) })
      return ok ? copy : null
    },
    [commit],
  )

  const moduleById = useMemo(() => new Map(data.modules.map((m) => [m.id, m])), [data.modules])
  const placementById = useMemo(() => new Map(data.placements.map((p) => [p.id, p])), [data.placements])
  const usage = useMemo(() => placementsByModule(data.placements), [data.placements])
  const value = useMemo<ModulesStore>(
    () => ({ modules: data.modules, placements: data.placements, moduleById, placementById, usage, saveModule, duplicateModule, setActive, deleteModule, setOverrides, setPlacementModule, detachPlacement, reportPortada, reportDraft }),
    [data, moduleById, placementById, usage, saveModule, duplicateModule, setActive, deleteModule, setOverrides, setPlacementModule, detachPlacement, reportPortada, reportDraft],
  )
  return <ModulesContext.Provider value={value}>{children}</ModulesContext.Provider>
}
