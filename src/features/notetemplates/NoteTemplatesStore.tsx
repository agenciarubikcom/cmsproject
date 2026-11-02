import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { SAVED_IN } from '../../lib/api'
import { useToast } from '../../components/ui/toastContext'
import { uid } from '../../lib/ids'
import { NoteTemplatesContext, type NoteTemplatesStore } from './noteTemplatesStoreContext'
import type { NoteTemplatesLoadResult } from './storage'
import type { NoteTemplate, NoteTemplatesData } from './types'

/** Modelo, plantillas de ejemplo y repositorio: en diferido (ver storeOps.ts). */
const ops = () => import('./storeOps')

/**
 * Plantillas de notas (ADR 0010). Como Banners: cada plantilla se guarda al confirmar su editor
 * (el borrador vive en el editor). Las notas guardan solo la referencia (`Note.templateId`).
 */
export function NoteTemplatesStoreProvider({ children, preloaded }: { children: ReactNode; preloaded?: NoteTemplatesLoadResult }) {
  const [initial, setInitial] = useState<NoteTemplatesLoadResult | null>(preloaded ?? null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const loadOnce = useRef<Promise<NoteTemplatesLoadResult> | null>(null)

  useEffect(() => {
    // Datos ya cargados (sitio dibujado en el servidor, ADR 0026): no se vuelve a cargar.
    if (preloaded) return
    let cancelled = false
    loadOnce.current ??= ops().then((m) => m.noteTemplatesRepository.load())
    loadOnce.current
      .then((r) => !cancelled && setInitial(r))
      .catch((err: unknown) => !cancelled && setLoadError(err instanceof Error ? err.message : String(err)))
    return () => {
      cancelled = true
    }
  }, [preloaded])

  if (loadError) return <p className="p-8 text-sm text-danger-ink">No se pudieron cargar las plantillas de notas: {loadError}</p>
  if (!initial) {
    return (
      <p className="p-8 text-sm text-ink-secondary" role="status">
        Cargando…
      </p>
    )
  }
  return <LoadedTemplates initial={initial}>{children}</LoadedTemplates>
}

function LoadedTemplates({ initial, children }: { initial: NoteTemplatesLoadResult; children: ReactNode }) {
  const toast = useToast()
  const [data, setData] = useState<NoteTemplatesData>(initial.data)
  const current = useRef(data)
  const warned = useRef(false)

  useEffect(() => {
    if (warned.current || initial.status !== 'invalid') return
    warned.current = true
    toast.error(`${initial.reason} Se cargaron las plantillas de ejemplo.`)
  }, [initial, toast])

  const commit = useCallback(
    async (next: NoteTemplatesData) => {
      try {
        await (await ops()).noteTemplatesRepository.save({ templates: next.templates, defaultId: next.defaultId, defaultSectionId: next.defaultSectionId, tagTemplateId: next.tagTemplateId ?? '', authorTemplateId: next.authorTemplateId ?? '' })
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

  const templateFor = useCallback(
    (templateId: string | undefined) => {
      // Solo plantillas de nota: una de sección nunca se usa para una nota.
      const list = data.templates.filter((t) => t.pageType === 'articulo')
      return list.find((t) => t.id === templateId) ?? list.find((t) => t.id === data.defaultId) ?? list[0]
    },
    [data],
  )

  const saveTemplate = useCallback(
    async (t: NoteTemplate) => {
      const { normalizeTemplate } = await ops()
      const d = current.current
      const now = new Date().toISOString()
      // Se guarda normalizada: lo guardado tiene siempre la misma forma que lo que se vuelve a leer.
      const raw = { ...t, updatedAt: now, active: t.id === d.defaultId || t.id === d.defaultSectionId ? true : t.active }
      const stamped = normalizeTemplate(raw, now) ?? raw
      const exists = d.templates.some((x) => x.id === t.id)
      return commit({ ...d, templates: exists ? d.templates.map((x) => (x.id === t.id ? stamped : x)) : [...d.templates, stamped] })
    },
    [commit],
  )

  const createTemplate = useCallback(
    async (name: string, pageType: NoteTemplate['pageType'] = 'articulo') => {
      const { createElement, createRegion } = await ops()
      const now = new Date().toISOString()
      const section = pageType === 'seccion'
      const r1 = createRegion(section ? 'Encabezado' : 'Titular', [12], uid, { y: 0 })
      const r2 = createRegion(section ? 'Noticias' : 'Cuerpo', [12], uid, { y: 1 })
      const firstRegionElements = section ? [createElement('seccion-encabezado', uid('el'))] : [createElement('titulo', uid('el')), createElement('bajada', uid('el')), createElement('metadatos', uid('el'))]
      const secondRegionElements = [createElement(section ? 'seccion-listado' : 'cuerpo', uid('el'))]
      if (r1.columns[0]) r1.columns[0].elements = firstRegionElements
      if (r2.columns[0]) r2.columns[0].elements = secondRegionElements
      if (r1.grid?.cells[0]) r1.grid.cells[0].elements = structuredClone(firstRegionElements)
      if (r2.grid?.cells[0]) r2.grid.cells[0].elements = structuredClone(secondRegionElements)
      const t: NoteTemplate = { id: uid(section ? 'st' : 'nt'), name: name.trim().slice(0, 80) || 'Plantilla nueva', description: '', pageType, active: true, showHeader: true, showFooter: true, regions: [r1, r2], styles: {}, createdAt: now, updatedAt: now }
      return (await commit({ ...current.current, templates: [...current.current.templates, t] })) ? t : null
    },
    [commit],
  )

  const duplicateTemplate = useCallback(
    async (id: string) => {
      const { cloneTemplate } = await ops()
      const d = current.current
      const original = d.templates.find((t) => t.id === id)
      if (!original) return null
      const copy = cloneTemplate(original, uid('nt'), `${original.name} (copia)`, new Date().toISOString(), uid)
      const idx = d.templates.indexOf(original)
      const templates = [...d.templates.slice(0, idx + 1), { ...copy, active: true }, ...d.templates.slice(idx + 1)]
      return (await commit({ ...d, templates })) ? copy : null
    },
    [commit],
  )

  const setActive = useCallback(
    async (id: string, active: boolean) => {
      const d = current.current
      if (!active && (id === d.defaultId || id === d.defaultSectionId)) return false
      return commit({ ...d, templates: d.templates.map((t) => (t.id === id ? { ...t, active, updatedAt: new Date().toISOString() } : t)) })
    },
    [commit],
  )

  const setDefault = useCallback(
    async (id: string) => {
      const d = current.current
      const t = d.templates.find((x) => x.id === id && x.active)
      if (!t) return false
      return commit(t.pageType === 'seccion' ? { ...d, defaultSectionId: id } : { ...d, defaultId: id })
    },
    [commit],
  )

  /** Plantilla de las páginas de tags o de autores (ADR 0035); '' = la predeterminada de secciones. */
  const setListingTemplate = useCallback(
    async (kind: 'tag' | 'autor', id: string) => {
      const d = current.current
      if (id && !d.templates.some((t) => t.id === id && t.pageType === 'seccion' && t.active)) return false
      return commit(kind === 'tag' ? { ...d, tagTemplateId: id } : { ...d, authorTemplateId: id })
    },
    [commit],
  )

  const deleteTemplate = useCallback(
    async (id: string) => {
      const d = current.current
      if (id === d.defaultId || id === d.defaultSectionId) return false
      return commit({ ...d, templates: d.templates.filter((t) => t.id !== id) })
    },
    [commit],
  )

  const restoreDemo = useCallback(async () => {
    await commit((await ops()).createDemoNoteTemplates())
  }, [commit])

  const value = useMemo<NoteTemplatesStore>(
    () => ({
      templates: data.templates,
      defaultId: data.defaultId,
      defaultSectionId: data.defaultSectionId,
      tagTemplateId: data.tagTemplateId ?? '',
      authorTemplateId: data.authorTemplateId ?? '',
      templateFor,
      saveTemplate,
      createTemplate,
      duplicateTemplate,
      setActive,
      setDefault,
      setListingTemplate,
      deleteTemplate,
      restoreDemo,
    }),
    [data, templateFor, saveTemplate, createTemplate, duplicateTemplate, setActive, setDefault, setListingTemplate, deleteTemplate, restoreDemo],
  )
  return <NoteTemplatesContext.Provider value={value}>{children}</NoteTemplatesContext.Provider>
}
