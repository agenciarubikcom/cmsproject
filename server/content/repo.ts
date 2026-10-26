// Categorías, tags y notas en PostgreSQL (ADR 0023, etapa 2). Siempre por medio (`tenantId`). Cada
// registro guarda el objeto del panel en `data`; las columnas repiten lo que hace falta para el slug
// único y las consultas. Los cambios llegan como diferencias con la versión que se editó.
import { and, eq, inArray, ne, sql } from 'drizzle-orm'
import { noteSearchText } from '../../src/features/contenidos/search'
import { createDemoContenidos } from '../../src/features/contenidos/mockData'
import type { StoredNote } from '../../src/features/contenidos/types'
import { createDemoTaxonomy } from '../../src/features/taxonomy/demo'
import type { Category, Tag, TaxonomyReview } from '../../src/features/taxonomy/types'
import type { SyncChanges } from '../../src/lib/sync'
import type { Db } from '../db/client'
import { categories, moduleState, notes, noteTags, tags, taxonomyReviews } from '../db/schema'

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/** Uno o más registros que otra persona cambió antes (o que ya no existen). */
export class ConflictError extends Error {
  readonly ids: string[]
  constructor(ids: string[], what: string) {
    super(`Otra persona cambió ${what} mientras editabas. Recargá la página para ver la versión actual (tus cambios no se guardaron).`)
    this.ids = ids
  }
}

const date = (iso: unknown) => {
  const t = typeof iso === 'string' ? Date.parse(iso) : NaN
  return Number.isNaN(t) ? new Date() : new Date(t)
}

// --- Inicialización: los de ejemplo, una sola vez por medio ---

async function initialize(db: Db, tenantId: string, module: string, seed: (tx: Tx) => Promise<void>) {
  const [done] = await db.select().from(moduleState).where(and(eq(moduleState.tenantId, tenantId), eq(moduleState.module, module)))
  if (done) return
  await db.transaction(async (tx) => {
    const inserted = await tx.insert(moduleState).values({ tenantId, module }).onConflictDoNothing().returning()
    if (inserted.length) await seed(tx)
  })
}

/** Marca un módulo como inicializado sin cargar los de ejemplo (importación). */
export async function markInitialized(db: Db | Tx, tenantId: string, module: string) {
  await db.insert(moduleState).values({ tenantId, module }).onConflictDoNothing()
}

// --- Categorías y tags ---

const categoryRow = (tenantId: string, c: Category, version: number) => ({
  tenantId,
  id: c.id,
  slug: c.slug,
  name: c.name,
  parentId: c.parentId,
  active: c.active,
  sortOrder: c.sortOrder,
  data: c,
  updatedAt: date(c.updatedAt),
  version,
})

const tagRow = (tenantId: string, t: Tag, version: number) => ({ tenantId, id: t.id, slug: t.slug, name: t.name, active: t.active, data: t, updatedAt: date(t.updatedAt), version })

export async function ensureTaxonomy(db: Db, tenantId: string) {
  await initialize(db, tenantId, 'taxonomy', async (tx) => {
    const demo = createDemoTaxonomy()
    if (demo.categories.length) await tx.insert(categories).values(demo.categories.map((c) => categoryRow(tenantId, c, 1)))
    if (demo.tags.length) await tx.insert(tags).values(demo.tags.map((t) => tagRow(tenantId, t, 1)))
  })
}

export async function loadTaxonomy(db: Db | Tx, tenantId: string) {
  const cats = await db.select().from(categories).where(eq(categories.tenantId, tenantId))
  const tgs = await db.select().from(tags).where(eq(tags.tenantId, tenantId))
  const rev = await db.select().from(taxonomyReviews).where(eq(taxonomyReviews.tenantId, tenantId))
  return {
    categories: cats.map((r) => r.data as Category).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'es')),
    tags: tgs.map((r) => r.data as Tag).sort((a, b) => a.name.localeCompare(b.name, 'es')),
    review: rev.map((r) => r.data as TaxonomyReview),
    versions: { categories: Object.fromEntries(cats.map((r) => [r.id, r.version])), tags: Object.fromEntries(tgs.map((r) => [r.id, r.version])) },
  }
}

function checkVersions(current: Map<string, number>, changes: SyncChanges<{ id: string }>, what: string) {
  const bad = [
    ...changes.upserts.filter((u) => (u.baseVersion === null ? current.has(u.item.id) : current.get(u.item.id) !== u.baseVersion)).map((u) => u.item.id),
    ...changes.deletes.filter((d) => current.get(d.id) !== d.baseVersion).map((d) => d.id),
  ]
  if (bad.length) throw new ConflictError(bad, what)
}

/**
 * Aplica cambios de categorías y tags ya validados. `review` reemplaza la lista de posibles duplicados.
 * Devuelve las versiones nuevas.
 */
export async function applyTaxonomy(
  tx: Tx,
  tenantId: string,
  change: { categories: SyncChanges<Category>; tags: SyncChanges<Tag>; review: TaxonomyReview[] | null },
  current: { categories: Record<string, number>; tags: Record<string, number> },
) {
  checkVersions(new Map(Object.entries(current.categories)), change.categories, 'una categoría')
  checkVersions(new Map(Object.entries(current.tags)), change.tags, 'un tag')
  const versions = { categories: {} as Record<string, number>, tags: {} as Record<string, number> }
  // Primero se borran (libera slugs) y después se guardan.
  for (const d of change.categories.deletes) await tx.delete(categories).where(and(eq(categories.tenantId, tenantId), eq(categories.id, d.id)))
  for (const d of change.tags.deletes) await tx.delete(tags).where(and(eq(tags.tenantId, tenantId), eq(tags.id, d.id)))
  // Slugs intercambiados entre dos registros: primero se liberan con uno provisorio.
  for (const u of change.categories.upserts.filter((x) => x.baseVersion !== null))
    await tx.update(categories).set({ slug: `__${u.item.id}` }).where(and(eq(categories.tenantId, tenantId), eq(categories.id, u.item.id)))
  for (const u of change.tags.upserts.filter((x) => x.baseVersion !== null))
    await tx.update(tags).set({ slug: `__${u.item.id}` }).where(and(eq(tags.tenantId, tenantId), eq(tags.id, u.item.id)))
  for (const u of change.categories.upserts) {
    const v = (u.baseVersion ?? 0) + 1
    const row = categoryRow(tenantId, u.item, v)
    await tx.insert(categories).values(row).onConflictDoUpdate({ target: [categories.tenantId, categories.id], set: row })
    versions.categories[u.item.id] = v
  }
  for (const u of change.tags.upserts) {
    const v = (u.baseVersion ?? 0) + 1
    const row = tagRow(tenantId, u.item, v)
    await tx.insert(tags).values(row).onConflictDoUpdate({ target: [tags.tenantId, tags.id], set: row })
    versions.tags[u.item.id] = v
  }
  if (change.review) {
    await tx.delete(taxonomyReviews).where(eq(taxonomyReviews.tenantId, tenantId))
    if (change.review.length) await tx.insert(taxonomyReviews).values(change.review.map((r) => ({ tenantId, id: r.id, data: r })))
  }
  return versions
}

// --- Notas ---

const noteRow = (tenantId: string, n: StoredNote, version: number) => ({
  tenantId,
  id: n.id,
  slug: n.slug,
  title: n.title,
  status: n.status,
  categoryId: n.categoryId,
  authorId: n.authorId,
  date: Number.isNaN(Date.parse(n.date)) ? null : new Date(n.date),
  data: n,
  updatedAt: date(n.updatedAt),
  version,
  // Búsqueda interna (ADR 0032): la base arma el índice en español con estos textos.
  ...searchColumns(n),
})

const searchColumns = (n: StoredNote) => {
  const t = noteSearchText(n)
  return { searchTitle: t.title, searchBody: t.body }
}

async function writeNote(tx: Tx, tenantId: string, n: StoredNote, version: number) {
  const row = noteRow(tenantId, n, version)
  await tx.insert(notes).values(row).onConflictDoUpdate({ target: [notes.tenantId, notes.id], set: row })
  await tx.delete(noteTags).where(and(eq(noteTags.tenantId, tenantId), eq(noteTags.noteId, n.id)))
  const unique = [...new Set(n.tagIds)]
  if (unique.length) await tx.insert(noteTags).values(unique.map((tagId, position) => ({ tenantId, noteId: n.id, tagId, position })))
}

export async function ensureNotes(db: Db, tenantId: string) {
  await initialize(db, tenantId, 'contenidos', async (tx) => {
    for (const n of createDemoContenidos().notes) await writeNote(tx, tenantId, n, 1)
  })
}

export async function loadNotes(db: Db | Tx, tenantId: string) {
  const rows = await db.select().from(notes).where(eq(notes.tenantId, tenantId))
  const list = rows.map((r) => r.data as StoredNote).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return { notes: list, versions: Object.fromEntries(rows.map((r) => [r.id, r.version])) as Record<string, number> }
}

/**
 * Notas guardadas antes de la búsqueda (ADR 0032): completa su texto de búsqueda. Solo las que no lo
 * tienen todavía; después de la primera vez no hace nada.
 */
export async function fillSearchText(db: Db, tenantId: string) {
  const missing = await db.select({ id: notes.id, data: notes.data }).from(notes).where(and(eq(notes.tenantId, tenantId), eq(notes.searchTitle, ''), ne(notes.title, '')))
  for (const r of missing) await db.update(notes).set(searchColumns(r.data as StoredNote)).where(and(eq(notes.tenantId, tenantId), eq(notes.id, r.id)))
  return missing.length
}

/**
 * Búsqueda de texto en español en todas las notas del medio (todos los estados): todas las palabras,
 * la última también a medio escribir, ordenadas por relevancia (título y volanta pesan más) y fecha.
 */
export async function searchNotes(db: Db, tenantId: string, terms: string[], limit = 200): Promise<string[]> {
  if (terms.length === 0) return []
  // Las palabras solo tienen letras y números (`searchTerms`): no pueden alterar la consulta.
  const query = terms.map((w, i) => (i === terms.length - 1 ? `${w}:*` : w)).join(' & ')
  const q = sql`to_tsquery('spanish', ${query})`
  const rows = await db
    .select({ id: notes.id })
    .from(notes)
    .where(and(eq(notes.tenantId, tenantId), sql`${notes.searchVector} @@ ${q}`))
    .orderBy(sql`ts_rank(${notes.searchVector}, ${q}) desc`, sql`${notes.date} desc nulls last`)
    .limit(limit)
  return rows.map((r) => r.id)
}

export async function notesByIds(db: Db | Tx, tenantId: string, ids: string[]) {
  if (!ids.length) return new Map<string, { note: StoredNote; version: number }>()
  const rows = await db.select().from(notes).where(and(eq(notes.tenantId, tenantId), inArray(notes.id, ids)))
  return new Map(rows.map((r) => [r.id, { note: r.data as StoredNote, version: r.version }]))
}

export async function applyNotes(tx: Tx, tenantId: string, change: SyncChanges<StoredNote>, current: Map<string, number>) {
  checkVersions(current, change, 'una noticia')
  const versions: Record<string, number> = {}
  for (const d of change.deletes) await tx.delete(notes).where(and(eq(notes.tenantId, tenantId), eq(notes.id, d.id)))
  for (const u of change.upserts.filter((x) => x.baseVersion !== null)) await tx.update(notes).set({ slug: `__${u.item.id}` }).where(and(eq(notes.tenantId, tenantId), eq(notes.id, u.item.id)))
  for (const u of change.upserts) {
    const v = (u.baseVersion ?? 0) + 1
    await writeNote(tx, tenantId, u.item, v)
    versions[u.item.id] = v
  }
  return versions
}

/** Reemplaza todas las notas del medio (restaurar los de ejemplo o importar un respaldo). */
export async function replaceNotes(tx: Tx, tenantId: string, list: StoredNote[]) {
  await tx.delete(notes).where(eq(notes.tenantId, tenantId))
  for (const n of list) await writeNote(tx, tenantId, n, 1)
}

/** Reemplaza todas las categorías, tags y revisiones del medio (importar un respaldo). */
export async function replaceTaxonomy(tx: Tx, tenantId: string, data: { categories: Category[]; tags: Tag[]; review: TaxonomyReview[] }) {
  await tx.delete(categories).where(eq(categories.tenantId, tenantId))
  await tx.delete(tags).where(eq(tags.tenantId, tenantId))
  await tx.delete(taxonomyReviews).where(eq(taxonomyReviews.tenantId, tenantId))
  if (data.categories.length) await tx.insert(categories).values(data.categories.map((c) => categoryRow(tenantId, c, 1)))
  if (data.tags.length) await tx.insert(tags).values(data.tags.map((t) => tagRow(tenantId, t, 1)))
  if (data.review.length) await tx.insert(taxonomyReviews).values(data.review.map((r) => ({ tenantId, id: r.id, data: r })))
}
