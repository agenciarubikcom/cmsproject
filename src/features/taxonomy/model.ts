// Reglas puras de categorías y tags (ADR 0012): normalización de lo guardado, validación, slugs,
// jerarquía sin ciclos y nombres para mostrar. Sin React.
import { slugify } from '../../lib/slug'
import { isMediaRef } from '../../lib/mediaRef'
import type { Category, Tag, TaxonomyData, TaxonomyIndex, TaxonomyKind, TaxonomyReview } from './types'

export const TAXONOMY_SCHEMA_VERSION = 1

export const TAXONOMY_LIMITS = {
  name: 60,
  slug: 80,
  description: 300,
  imageAlt: 150,
  seoTitle: 70,
  seoDescription: 200,
  /** Profundidad máxima de la jerarquía de categorías (1 = sin subcategorías). */
  depth: 3,
} as const


type Raw = Record<string, unknown>
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {})
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

/** Nombre normalizado: sin espacios de más. Es la clave con la que la migración identifica entidades. */
export function cleanName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, TAXONOMY_LIMITS.name)
}

/** Slug a partir de un texto ('' si no queda nada usable). */
export function toSlug(text: string): string {
  const s = slugify(text)
  return s === 'pagina' && !/pagina/i.test(text) ? '' : s.slice(0, TAXONOMY_LIMITS.slug)
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Imagen aceptable: URL https, data URI de imagen (ya validada por ImageInput al subirla) o archivo de la biblioteca. */
function image(v: unknown): string {
  return typeof v === 'string' && (/^https:\/\/\S+$/.test(v) || /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(v) || isMediaRef(v)) ? v : ''
}

const ID_RE = /^[\w-]{1,80}$/

export function normalizeCategory(raw: unknown, now: string): Category | null {
  const r = obj(raw)
  if (typeof r.id !== 'string' || !ID_RE.test(r.id)) return null
  const name = cleanName(str(r.name, 200))
  if (!name) return null
  const slug = typeof r.slug === 'string' && SLUG_RE.test(r.slug) ? r.slug.slice(0, TAXONOMY_LIMITS.slug) : toSlug(name)
  return {
    id: r.id,
    name,
    slug,
    description: str(r.description, TAXONOMY_LIMITS.description),
    image: image(r.image),
    imageAlt: str(r.imageAlt, TAXONOMY_LIMITS.imageAlt),
    parentId: typeof r.parentId === 'string' && ID_RE.test(r.parentId) ? r.parentId : null,
    active: typeof r.active === 'boolean' ? r.active : true,
    sortOrder: typeof r.sortOrder === 'number' && Number.isFinite(r.sortOrder) ? Math.round(r.sortOrder) : 0,
    seoTitle: str(r.seoTitle, TAXONOMY_LIMITS.seoTitle),
    seoDescription: str(r.seoDescription, TAXONOMY_LIMITS.seoDescription),
    ...(typeof r.templateId === 'string' && ID_RE.test(r.templateId) ? { templateId: r.templateId } : {}),
    ...(typeof r.menuId === 'string' && ID_RE.test(r.menuId) ? { menuId: r.menuId } : {}),
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : now,
  }
}

export function normalizeTag(raw: unknown, now: string): Tag | null {
  const r = obj(raw)
  if (typeof r.id !== 'string' || !ID_RE.test(r.id)) return null
  const name = cleanName(str(r.name, 200))
  if (!name) return null
  const slug = typeof r.slug === 'string' && SLUG_RE.test(r.slug) ? r.slug.slice(0, TAXONOMY_LIMITS.slug) : toSlug(name)
  return {
    id: r.id,
    name,
    slug,
    description: str(r.description, TAXONOMY_LIMITS.description),
    image: image(r.image),
    imageAlt: str(r.imageAlt, TAXONOMY_LIMITS.imageAlt),
    active: typeof r.active === 'boolean' ? r.active : true,
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : now,
  }
}

/** Slugs únicos en una lista: los repetidos reciben sufijo y se informa para revisar. */
function dedupeSlugs<T extends { id: string; slug: string; name: string }>(items: T[], kind: TaxonomyKind, now: string): { items: T[]; review: TaxonomyReview[] } {
  const bySlug = new Map<string, T>()
  const review: TaxonomyReview[] = []
  const out = items.map((item) => {
    let slug = item.slug || 'sin-nombre'
    const first = bySlug.get(slug)
    if (first) {
      let n = 2
      while (bySlug.has(`${slug}-${n}`)) n++
      slug = `${slug}-${n}`
      review.push({ id: `rev-${kind}-${item.id}`, kind, ids: [first.id, item.id], reason: `“${first.name}” y “${item.name}” tienen la misma dirección (${first.slug}).`, createdAt: now })
    }
    const next = { ...item, slug }
    bySlug.set(slug, next)
    return next
  })
  return { items: out, review }
}

/** Padres válidos: que existan y que no formen ciclos (un ciclo se corta en la que lo cierra). */
function fixParents(categories: Category[]): Category[] {
  const byId = new Map(categories.map((c) => [c.id, c]))
  return categories.map((c) => {
    if (!c.parentId) return c
    if (!byId.has(c.parentId) || c.parentId === c.id) return { ...c, parentId: null }
    const seen = new Set([c.id])
    let p: string | null = c.parentId
    while (p) {
      if (seen.has(p)) return { ...c, parentId: null }
      seen.add(p)
      p = byId.get(p)?.parentId ?? null
    }
    return c
  })
}

/** Documento guardado normalizado. null si no tiene la forma mínima. */
export function normalizeTaxonomy(raw: unknown, now: string): TaxonomyData | null {
  const r = obj(raw)
  if (!Array.isArray(r.categories) || !Array.isArray(r.tags)) return null
  const seen = new Set<string>()
  const keep = <T extends { id: string }>(x: T | null): x is T => {
    if (!x || seen.has(x.id)) return false
    seen.add(x.id)
    return true
  }
  const cats = dedupeSlugs(r.categories.map((c) => normalizeCategory(c, now)).filter(keep), 'category', now)
  const tags = dedupeSlugs(r.tags.map((t) => normalizeTag(t, now)).filter(keep), 'tag', now)
  const ids = new Set([...cats.items.map((c) => c.id), ...tags.items.map((t) => t.id)])
  const stored = (Array.isArray(r.review) ? r.review : []).map(obj).flatMap((v): TaxonomyReview[] => {
    const list = Array.isArray(v.ids) ? v.ids.filter((x): x is string => typeof x === 'string' && ids.has(x)) : []
    if (list.length < 2 || (v.kind !== 'category' && v.kind !== 'tag') || typeof v.id !== 'string') return []
    return [{ id: v.id, kind: v.kind, ids: list, reason: str(v.reason, 300), createdAt: typeof v.createdAt === 'string' ? v.createdAt : now }]
  })
  const review = [...stored, ...cats.review, ...tags.review].filter((v, i, all) => all.findIndex((w) => w.id === v.id) === i)
  return { schemaVersion: TAXONOMY_SCHEMA_VERSION, categories: fixParents(cats.items), tags: tags.items, review }
}

export function indexTaxonomy(data: Pick<TaxonomyData, 'categories' | 'tags'>): TaxonomyIndex {
  return { categories: new Map(data.categories.map((c) => [c.id, c])), tags: new Map(data.tags.map((t) => [t.id, t])) }
}

// ---------------------------------------------------------------------------
// Jerarquía
// ---------------------------------------------------------------------------

/** true si poner `parentId` como padre de `id` crearía un ciclo (o es ella misma). */
export function wouldCycle(categories: Category[], id: string, parentId: string | null): boolean {
  if (!parentId) return false
  if (parentId === id) return true
  const byId = new Map(categories.map((c) => [c.id, c]))
  let p: string | null = parentId
  const seen = new Set<string>()
  while (p) {
    if (p === id) return true
    if (seen.has(p)) return true
    seen.add(p)
    p = byId.get(p)?.parentId ?? null
  }
  return false
}

export function depthOf(categories: Category[], id: string | null): number {
  const byId = new Map(categories.map((c) => [c.id, c]))
  let d = 0
  let p = id
  while (p && d < 50) {
    d++
    p = byId.get(p)?.parentId ?? null
  }
  return d
}

/** Hijas directas, por orden editorial. */
export function childrenOf(categories: Category[], parentId: string | null): Category[] {
  return categories.filter((c) => c.parentId === parentId).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'es'))
}

/** Todas las categorías en orden de árbol (padre y después sus hijas), con su profundidad. */
export function categoryTree(categories: Category[]): Array<{ category: Category; depth: number }> {
  const out: Array<{ category: Category; depth: number }> = []
  const walk = (parent: string | null, depth: number) => {
    for (const c of childrenOf(categories, parent)) {
      out.push({ category: c, depth })
      walk(c.id, depth + 1)
    }
  }
  walk(null, 0)
  // Por si quedó alguna fuera del árbol (datos alterados): al final.
  for (const c of categories) if (!out.some((x) => x.category.id === c.id)) out.push({ category: c, depth: 0 })
  return out
}

/** “Padre › Hija” (para listas y selects). */
export function categoryPath(index: TaxonomyIndex, id: string): string {
  const parts: string[] = []
  let p: string | null = id
  const seen = new Set<string>()
  while (p && !seen.has(p)) {
    seen.add(p)
    const c = index.categories.get(p)
    if (!c) break
    parts.unshift(c.name)
    p = c.parentId
  }
  return parts.join(' › ')
}

/** Ids de la categoría y todas sus descendientes. */
export function descendantIds(categories: Category[], id: string): string[] {
  const out = [id]
  for (let i = 0; i < out.length; i++) for (const c of categories) if (c.parentId === out[i]) out.push(c.id)
  return out
}

// ---------------------------------------------------------------------------
// Validación (la usan las pantallas y la creación de tags desde el editor de notas)
// ---------------------------------------------------------------------------

export type TaxonomyErrors = Partial<Record<'name' | 'slug' | 'parentId' | 'description' | 'imageAlt' | 'seoTitle' | 'seoDescription', string>>

function common(item: { id: string; name: string; slug: string; description: string; image: string; imageAlt: string }, others: Array<{ id: string; name: string; slug: string }>, what: string): TaxonomyErrors {
  const e: TaxonomyErrors = {}
  const name = cleanName(item.name)
  if (!name) e.name = `El ${what} necesita un nombre.`
  else if (item.name.trim().length > TAXONOMY_LIMITS.name) e.name = `Hasta ${TAXONOMY_LIMITS.name} caracteres.`
  else {
    const same = others.find((o) => o.id !== item.id && cleanName(o.name).toLocaleLowerCase('es') === name.toLocaleLowerCase('es'))
    if (same) e.name = `Ya existe “${same.name}”.`
  }
  if (!item.slug) e.slug = 'La dirección no puede quedar vacía.'
  else if (!SLUG_RE.test(item.slug)) e.slug = 'Solo minúsculas, números y guiones (sin espacios ni acentos).'
  else if (item.slug.length > TAXONOMY_LIMITS.slug) e.slug = `Hasta ${TAXONOMY_LIMITS.slug} caracteres.`
  else {
    const taken = others.find((o) => o.id !== item.id && o.slug === item.slug)
    if (taken) e.slug = `La dirección “${item.slug}” ya la usa “${taken.name}”.`
  }
  if (item.description.length > TAXONOMY_LIMITS.description) e.description = `Hasta ${TAXONOMY_LIMITS.description} caracteres.`
  if (item.imageAlt.length > TAXONOMY_LIMITS.imageAlt) e.imageAlt = `Hasta ${TAXONOMY_LIMITS.imageAlt} caracteres.`
  return e
}

/** Direcciones que usa el sitio público (ADR 0026): una categoría no puede tener ese slug. */
export const RESERVED_CATEGORY_SLUGS = ['seccion', 'nota', 'api', 'assets', 'tag', 'autor', 'buscar', 'cuenta', 'suscripcion', 'vista-previa', 'cms-edit', 'healthz'] as const

export function validateCategory(c: Category, all: Category[]): TaxonomyErrors {
  const e = common(c, all, 'categoría')
  if (!e.slug && (RESERVED_CATEGORY_SLUGS as readonly string[]).includes(c.slug)) e.slug = `La dirección “${c.slug}” la usa el sitio: elegí otra.`
  if (c.parentId) {
    if (!all.some((x) => x.id === c.parentId)) e.parentId = 'La categoría padre ya no existe.'
    else if (wouldCycle(all, c.id, c.parentId)) e.parentId = 'No puede depender de sí misma ni de una de sus subcategorías.'
    else {
      // Profundidad: la del padre + 1 + lo que cuelga de esta.
      const below = Math.max(...descendantIds(all, c.id).map((id) => depthOf(all, id) - depthOf(all, c.id)), 0)
      if (depthOf(all, c.parentId) + 1 + below > TAXONOMY_LIMITS.depth) e.parentId = `Hasta ${TAXONOMY_LIMITS.depth} niveles de categorías.`
    }
  }
  if (c.seoTitle.length > TAXONOMY_LIMITS.seoTitle) e.seoTitle = `Hasta ${TAXONOMY_LIMITS.seoTitle} caracteres.`
  if (c.seoDescription.length > TAXONOMY_LIMITS.seoDescription) e.seoDescription = `Hasta ${TAXONOMY_LIMITS.seoDescription} caracteres.`
  return e
}

export function validateTag(t: Tag, all: Tag[]): TaxonomyErrors {
  return common(t, all, 'tag')
}

export function emptyCategory(id: string, now: string, sortOrder = 0): Category {
  return { id, name: '', slug: '', description: '', image: '', imageAlt: '', parentId: null, active: true, sortOrder, seoTitle: '', seoDescription: '', createdAt: now, updatedAt: now }
}

export function emptyTag(id: string, now: string): Tag {
  return { id, name: '', slug: '', description: '', image: '', imageAlt: '', active: true, createdAt: now, updatedAt: now }
}

/** Dirección libre a partir de un nombre (agrega -2, -3… si ya existe). */
export function freeSlug(name: string, taken: Iterable<string>): string {
  const base = toSlug(name) || 'sin-nombre'
  const used = new Set(taken)
  let slug = base
  let n = 2
  while (used.has(slug)) slug = `${base}-${n++}`
  return slug
}
