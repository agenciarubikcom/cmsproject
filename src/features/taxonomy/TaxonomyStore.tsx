import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useToast } from '../../components/ui/toastContext'
import { SERVER_DATA, STORAGE_MODE } from '../../lib/api'
import { uid } from '../../lib/ids'
import { createDemoTaxonomy } from './demo'
import { lastTaxonomyMigration } from './migration'
import { childrenOf, cleanName, emptyTag, freeSlug, indexTaxonomy, validateCategory, validateTag } from './model'
import { taxonomyRepository, type TaxonomyLoadResult } from './storage'
import { TaxonomyContext, type TaxonomyStore } from './taxonomyStoreContext'
import type { Category, Tag, TaxonomyData } from './types'

/**
 * Categorías y tags (ADR 0012). Envuelve a Contenidos y Portada: las notas guardan ids y toman los
 * nombres de acá. Cada cambio se guarda al confirmarlo (como Banners).
 */
export function TaxonomyStoreProvider({ children, preloaded }: { children: ReactNode; preloaded?: TaxonomyLoadResult }) {
  const [initial, setInitial] = useState<TaxonomyLoadResult | null>(preloaded ?? null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const loadOnce = useRef<Promise<TaxonomyLoadResult> | null>(null)

  useEffect(() => {
    // Datos ya cargados (sitio dibujado en el servidor, ADR 0026): no se vuelve a cargar.
    if (preloaded) return
    let cancelled = false
    loadOnce.current ??= taxonomyRepository.load()
    loadOnce.current
      .then((r) => !cancelled && setInitial(r))
      .catch((err: unknown) => !cancelled && setLoadError(err instanceof Error ? err.message : String(err)))
    return () => {
      cancelled = true
    }
  }, [preloaded])

  if (loadError) return <p className="p-8 text-sm text-danger-ink">No se pudieron cargar las categorías y los tags: {loadError}</p>
  if (!initial) {
    return (
      <p className="p-8 text-sm text-ink-secondary" role="status">
        Cargando…
      </p>
    )
  }
  return <LoadedTaxonomy initial={initial}>{children}</LoadedTaxonomy>
}

function LoadedTaxonomy({ initial, children }: { initial: TaxonomyLoadResult; children: ReactNode }) {
  const toast = useToast()
  const [data, setData] = useState<TaxonomyData>(initial.data)
  const current = useRef(data)
  const warned = useRef(false)

  useEffect(() => {
    if (warned.current) return
    warned.current = true
    if (initial.status === 'invalid') toast.error(`${initial.reason} Se cargaron las categorías y los tags de ejemplo.`)
    // Aviso único después de convertir datos guardados (migración de arranque).
    const m = lastTaxonomyMigration()
    if (m && m.changed.some((x) => x !== 'taxonomy')) {
      toast.info(
        `Las secciones y los tags guardados pasaron a Categorías y Tags (${m.createdCategories} categorías y ${m.createdTags} tags nuevos).${m.review ? ` Hay ${m.review} posibles duplicados para revisar.` : ''} Se guardó una copia previa en Respaldo de datos.`,
      )
    }
    if (m?.errors.length) toast.error(`La conversión a Categorías y Tags tuvo problemas: ${m.errors[0]}`)
  }, [initial, toast])

  const commit = useCallback(
    async (next: TaxonomyData) => {
      try {
        await taxonomyRepository.save({ categories: next.categories, tags: next.tags, review: next.review })
        current.current = next
        setData(next)
        return true
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        toast.error(STORAGE_MODE === 'api' ? `No se pudo guardar: ${message}` : `No se pudo guardar en este navegador: ${message}.`)
        return false
      }
    },
    [toast],
  )

  const saveCategory = useCallback<TaxonomyStore['saveCategory']>(
    async (c) => {
      const d = current.current
      const clean: Category = { ...c, name: cleanName(c.name), description: c.description.trim(), imageAlt: c.imageAlt.trim(), seoTitle: c.seoTitle.trim(), seoDescription: c.seoDescription.trim() }
      const errors = validateCategory(clean, d.categories)
      if (Object.keys(errors).length) return { ok: false, errors }
      const stamped = { ...clean, updatedAt: new Date().toISOString() }
      const exists = d.categories.some((x) => x.id === c.id)
      const ok = await commit({ ...d, categories: exists ? d.categories.map((x) => (x.id === c.id ? stamped : x)) : [...d.categories, stamped] })
      return ok ? { ok: true } : { ok: false, errors: {} }
    },
    [commit],
  )

  const saveTag = useCallback<TaxonomyStore['saveTag']>(
    async (t) => {
      const d = current.current
      const clean: Tag = { ...t, name: cleanName(t.name), description: t.description.trim(), imageAlt: t.imageAlt.trim() }
      const errors = validateTag(clean, d.tags)
      if (Object.keys(errors).length) return { ok: false, errors }
      const stamped = { ...clean, updatedAt: new Date().toISOString() }
      const exists = d.tags.some((x) => x.id === t.id)
      const ok = await commit({ ...d, tags: exists ? d.tags.map((x) => (x.id === t.id ? stamped : x)) : [...d.tags, stamped] })
      return ok ? { ok: true } : { ok: false, errors: {} }
    },
    [commit],
  )

  const createTag = useCallback<TaxonomyStore['createTag']>(
    async (name) => {
      const d = current.current
      const clean = cleanName(name)
      // Si ya existe con ese nombre (sin distinguir mayúsculas), se usa ese: no se crean duplicados.
      const existing = d.tags.find((t) => t.name.toLocaleLowerCase('es') === clean.toLocaleLowerCase('es'))
      if (existing) return existing.active ? { ok: true, tag: existing } : { ok: false, error: `El tag “${existing.name}” existe pero está inactivo.`, existing }
      const now = new Date().toISOString()
      const tag: Tag = { ...emptyTag(uid('tag'), now), name: clean, slug: freeSlug(clean, []) }
      const bySlug = d.tags.find((t) => t.slug === tag.slug)
      if (bySlug) return { ok: false, error: `Ya existe “${bySlug.name}” con la misma dirección (${bySlug.slug}). Usalo o creá el tag desde el módulo Tags con otra dirección.`, existing: bySlug }
      const errors = validateTag(tag, d.tags)
      const first = Object.values(errors)[0]
      if (first) return { ok: false, error: first }
      return (await commit({ ...d, tags: [...d.tags, tag] })) ? { ok: true, tag } : { ok: false, error: 'No se pudo guardar.' }
    },
    [commit],
  )

  const setActive = useCallback<TaxonomyStore['setActive']>(
    async (kind, id, active) => {
      const d = current.current
      const now = new Date().toISOString()
      if (kind === 'category') return commit({ ...d, categories: d.categories.map((c) => (c.id === id ? { ...c, active, updatedAt: now } : c)) })
      return commit({ ...d, tags: d.tags.map((t) => (t.id === id ? { ...t, active, updatedAt: now } : t)) })
    },
    [commit],
  )

  const moveCategory = useCallback<TaxonomyStore['moveCategory']>(
    async (id, delta) => {
      const d = current.current
      const c = d.categories.find((x) => x.id === id)
      if (!c) return false
      const siblings = childrenOf(d.categories, c.parentId)
      const i = siblings.findIndex((x) => x.id === id)
      const j = i + delta
      if (j < 0 || j >= siblings.length) return false
      const order = [...siblings]
      ;[order[i], order[j]] = [order[j], order[i]]
      const rank = new Map(order.map((x, k) => [x.id, k + 1]))
      return commit({ ...d, categories: d.categories.map((x) => (rank.has(x.id) ? { ...x, sortOrder: rank.get(x.id)! } : x)) })
    },
    [commit],
  )

  const deleteCategory = useCallback<TaxonomyStore['deleteCategory']>(
    async (id) => {
      const d = current.current
      const c = d.categories.find((x) => x.id === id)
      if (!c) return false
      const now = new Date().toISOString()
      // Las hijas pasan a depender del padre de la eliminada (la pantalla lo avisa antes).
      const categories = d.categories.filter((x) => x.id !== id).map((x) => (x.parentId === id ? { ...x, parentId: c.parentId, updatedAt: now } : x))
      return commit({ ...d, categories, review: d.review.filter((r) => !r.ids.includes(id)) })
    },
    [commit],
  )

  const deleteTag = useCallback<TaxonomyStore['deleteTag']>(
    async (id) => {
      const d = current.current
      return commit({ ...d, tags: d.tags.filter((t) => t.id !== id), review: d.review.filter((r) => !r.ids.includes(id)) })
    },
    [commit],
  )

  const dismissReview = useCallback<TaxonomyStore['dismissReview']>(async (reviewId) => commit({ ...current.current, review: current.current.review.filter((r) => r.id !== reviewId) }), [commit])

  const ensureDemo = useCallback(async (opts: { tags?: boolean } = {}) => {
    // Con la API local, los de ejemplo los carga el servidor la primera vez (ADR 0023).
    if (SERVER_DATA) return
    const d = current.current
    const demo = createDemoTaxonomy()
    const catIds = new Set(d.categories.map((c) => c.id))
    const tagIds = new Set(d.tags.map((t) => t.id))
    const catSlugs = new Set(d.categories.map((c) => c.slug))
    const tagSlugs = new Set(d.tags.map((t) => t.slug))
    // Las de ejemplo que falten (si su dirección ya la usa otra, se les da una libre).
    const categories = demo.categories.filter((c) => !catIds.has(c.id)).map((c) => (catSlugs.has(c.slug) ? { ...c, slug: freeSlug(c.name, catSlugs) } : c))
    const tags = (opts.tags ? demo.tags : []).filter((t) => !tagIds.has(t.id)).map((t) => (tagSlugs.has(t.slug) ? { ...t, slug: freeSlug(t.name, tagSlugs) } : t))
    if (categories.length || tags.length) await commit({ ...d, categories: [...d.categories, ...categories], tags: [...d.tags, ...tags] })
  }, [commit])

  const index = useMemo(() => indexTaxonomy(data), [data])
  const value = useMemo<TaxonomyStore>(
    () => ({ categories: data.categories, tags: data.tags, review: data.review, index, saveCategory, saveTag, createTag, setActive, moveCategory, deleteCategory, deleteTag, dismissReview, ensureDemo }),
    [data, index, saveCategory, saveTag, createTag, setActive, moveCategory, deleteCategory, deleteTag, dismissReview, ensureDemo],
  )
  return <TaxonomyContext.Provider value={value}>{children}</TaxonomyContext.Provider>
}
