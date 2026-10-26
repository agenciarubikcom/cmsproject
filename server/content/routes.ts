// Rutas de categorías, tags y notas (ADR 0023, etapa 2). Cada escritura va en una transacción con un
// bloqueo por medio y módulo: dos guardados a la vez no pueden pasar los dos el control de versión.
import { and, eq, inArray, notInArray, sql } from 'drizzle-orm'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { createDemoContenidos } from '../../src/features/contenidos/mockData'
import type { StoredNote } from '../../src/features/contenidos/types'
import { createDemoTaxonomy } from '../../src/features/taxonomy/demo'
import { freeSlug } from '../../src/features/taxonomy/model'
import type { Category, Tag, TaxonomyReview } from '../../src/features/taxonomy/types'
import { accessFor, can, type AccessUser } from '../../src/features/usuarios/access'
import { createDemoUsers } from '../../src/features/usuarios/demo'
import type { CmsUser, UsersData } from '../../src/features/usuarios/types'
import type { SyncChanges } from '../../src/lib/sync'
import type { Db } from '../db/client'
import { notes as notesTable, noteTags } from '../db/schema'
import * as users from '../users/repo'
import * as repo from './repo'
import { searchTerms } from '../../src/features/contenidos/search'
import { cleanCategory, cleanTag, noteChangeProblem, noteDataProblem, noteDeleteProblem, taxonomyProblem } from './rules'

export interface SessionLike {
  tenantId: string
  user: CmsUser
  data: UsersData
}

export type RequireSession = (req: FastifyRequest, reply: FastifyReply) => Promise<SessionLike | null>

/** Las notas pueden traer imágenes viejas guardadas dentro (data URI), como el respaldo. */
const NOTES_BODY_LIMIT = 25 * 1024 * 1024

class Rejected extends Error {
  readonly code: number
  constructor(code: number, message: string) {
    super(message)
    this.code = code
  }
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

/** Lee un cambio del cuerpo del pedido con la forma esperada (los ítems se validan después). */
function readChanges(raw: unknown): SyncChanges<unknown> {
  const r = obj(raw)
  const upserts = (Array.isArray(r.upserts) ? r.upserts : []).map((u) => {
    const x = obj(u)
    const base = x.baseVersion
    if (base !== null && !(typeof base === 'number' && Number.isInteger(base) && base > 0)) throw new Rejected(400, 'Pedido inválido.')
    return { item: x.item, baseVersion: base as number | null }
  })
  const deletes = (Array.isArray(r.deletes) ? r.deletes : []).map((d) => {
    const x = obj(d)
    if (typeof x.id !== 'string' || typeof x.baseVersion !== 'number') throw new Rejected(400, 'Pedido inválido.')
    return { id: x.id, baseVersion: x.baseVersion }
  })
  const ids = [...upserts.map((u) => String(obj(u.item).id)), ...deletes.map((d) => d.id)]
  if (new Set(ids).size !== ids.length) throw new Rejected(400, 'Pedido inválido: un registro aparece dos veces.')
  return { upserts, deletes }
}

export function registerContentRoutes(app: FastifyInstance, db: Db, requireSession: RequireSession) {
  const lock = (tx: Parameters<Parameters<Db['transaction']>[0]>[0], tenantId: string, module: string) => tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${tenantId}:${module}`}))`)

  async function accessOf(s: SessionLike): Promise<AccessUser> {
    const { categories } = await repo.loadTaxonomy(db, s.tenantId)
    return accessFor(s.user, s.data, categories)
  }

  const fail = (reply: FastifyReply, err: unknown) => {
    if (err instanceof repo.ConflictError) return reply.code(409).send({ error: err.message, conflicts: err.ids })
    if (err instanceof Rejected) return reply.code(err.code).send({ error: err.message })
    throw err
  }

  // --- Categorías y tags ---
  app.get('/api/taxonomy', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    await repo.ensureTaxonomy(db, s.tenantId)
    return repo.loadTaxonomy(db, s.tenantId)
  })

  app.patch('/api/taxonomy', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    try {
      if (!can(await accessOf(s), 'taxonomia.gestionar')) throw new Rejected(403, 'Tu perfil no permite cambiar categorías ni tags.')
      const body = obj(req.body)
      const now = new Date().toISOString()
      const catChanges = readChanges(body.categories)
      const tagChanges = readChanges(body.tags)
      const cats: SyncChanges<Category> = {
        deletes: catChanges.deletes,
        upserts: catChanges.upserts.map((u) => {
          const c = cleanCategory(u.item, now)
          if (!c) throw new Rejected(422, 'Una categoría no tiene un formato válido.')
          return { item: c, baseVersion: u.baseVersion }
        }),
      }
      const tgs: SyncChanges<Tag> = {
        deletes: tagChanges.deletes,
        upserts: tagChanges.upserts.map((u) => {
          const t = cleanTag(u.item, now)
          if (!t) throw new Rejected(422, 'Un tag no tiene un formato válido.')
          return { item: t, baseVersion: u.baseVersion }
        }),
      }
      const review = Array.isArray(body.review)
        ? (body.review.filter((r) => typeof obj(r).id === 'string' && Array.isArray(obj(r).ids)).slice(0, 500) as TaxonomyReview[])
        : null
      const versions = await db.transaction(async (tx) => {
        await lock(tx, s.tenantId, 'taxonomy')
        const current = await repo.loadTaxonomy(tx, s.tenantId)
        // Resultado combinado, para validar como en el panel.
        const drop = (list: { id: string }[], c: SyncChanges<{ id: string }>) => list.filter((x) => !c.deletes.some((d) => d.id === x.id) && !c.upserts.some((u) => u.item.id === x.id))
        const allCats = [...drop(current.categories, cats), ...cats.upserts.map((u) => u.item)] as Category[]
        const allTags = [...drop(current.tags, tgs), ...tgs.upserts.map((u) => u.item)] as Tag[]
        const problem = taxonomyProblem(allCats, allTags, { categories: new Set(cats.upserts.map((u) => u.item.id)), tags: new Set(tgs.upserts.map((u) => u.item.id)) })
        if (problem) throw new Rejected(422, problem)
        const orphan = allCats.find((c) => c.parentId && !allCats.some((p) => p.id === c.parentId))
        if (orphan) throw new Rejected(422, `La categoría “${orphan.name}” depende de una que se elimina: cambiala antes.`)
        // No se elimina lo que todavía usan noticias (el panel las reasigna antes).
        const delCats = cats.deletes.map((d) => d.id)
        if (delCats.length) {
          const used = await tx.select({ id: notesTable.categoryId }).from(notesTable).where(and(eq(notesTable.tenantId, s.tenantId), inArray(notesTable.categoryId, delCats))).limit(1)
          if (used.length) throw new Rejected(409, `La categoría “${current.categories.find((c) => c.id === used[0].id)?.name ?? used[0].id}” todavía tiene noticias: reasignalas antes de eliminarla.`)
        }
        const delTags = tgs.deletes.map((d) => d.id)
        if (delTags.length) {
          const used = await tx.select({ id: noteTags.tagId }).from(noteTags).where(and(eq(noteTags.tenantId, s.tenantId), inArray(noteTags.tagId, delTags))).limit(1)
          if (used.length) throw new Rejected(409, `El tag “${current.tags.find((t) => t.id === used[0].id)?.name ?? used[0].id}” todavía está en noticias: quitalo antes de eliminarlo.`)
        }
        return repo.applyTaxonomy(tx, s.tenantId, { categories: cats, tags: tgs, review }, current.versions)
      })
      return { versions }
    } catch (err) {
      return fail(reply, err)
    }
  })

  // --- Notas ---
  app.get('/api/notes', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    await repo.ensureTaxonomy(db, s.tenantId)
    await repo.ensureNotes(db, s.tenantId)
    return repo.loadNotes(db, s.tenantId)
  })

  /**
   * Búsqueda interna (ADR 0032): ids de las notas que tienen todas las palabras, de la más relevante a
   * la menos, en todos los estados. Las mismas notas que entrega `GET /api/notes` a la sesión.
   */
  app.get('/api/notes/search', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    const q = String((req.query as { q?: unknown } | null)?.q ?? '')
    await repo.fillSearchText(db, s.tenantId)
    reply.header('Cache-Control', 'no-store')
    return { ids: await repo.searchNotes(db, s.tenantId, searchTerms(q)) }
  })

  app.patch('/api/notes', { bodyLimit: NOTES_BODY_LIMIT }, async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    try {
      const access = await accessOf(s)
      const changes = readChanges(req.body)
      const { categories, tags } = await repo.loadTaxonomy(db, s.tenantId)
      const refs = { categories: new Set(categories.map((c) => c.id)), tags: new Set(tags.map((t) => t.id)), users: new Set(s.data.users.map((u) => u.id)) }
      const upserts = changes.upserts.map((u) => {
        const problem = noteDataProblem(u.item, refs)
        if (problem) throw new Rejected(422, problem)
        return { item: u.item as StoredNote, baseVersion: u.baseVersion }
      })
      const versions = await db.transaction(async (tx) => {
        await lock(tx, s.tenantId, 'contenidos')
        const ids = [...upserts.map((u) => u.item.id), ...changes.deletes.map((d) => d.id)]
        const prev = await repo.notesByIds(tx, s.tenantId, ids)
        for (const u of upserts) {
          const problem = noteChangeProblem(access, prev.get(u.item.id)?.note, u.item)
          if (problem) throw new Rejected(403, `“${u.item.title}”: ${problem}`)
        }
        for (const d of changes.deletes) {
          const p = prev.get(d.id)
          const problem = p ? noteDeleteProblem(access, p.note) : null
          if (problem) throw new Rejected(403, `“${p!.note.title}”: ${problem}`)
        }
        // Slug único entre las noticias del medio (también lo garantiza un índice único).
        const slugs = upserts.map((u) => u.item.slug)
        if (new Set(slugs).size !== slugs.length) throw new Rejected(422, 'Dos noticias quedarían con el mismo slug.')
        if (slugs.length) {
          const taken = await tx
            .select({ slug: notesTable.slug })
            .from(notesTable)
            .where(and(eq(notesTable.tenantId, s.tenantId), inArray(notesTable.slug, slugs), notInArray(notesTable.id, ids)))
            .limit(1)
          if (taken.length) throw new Rejected(422, `Ya hay otra noticia con el slug “${taken[0].slug}”.`)
        }
        return repo.applyNotes(tx, s.tenantId, { upserts, deletes: changes.deletes }, new Map([...prev].map(([id, p]) => [id, p.version])))
      })
      return { versions }
    } catch (err) {
      return fail(reply, err)
    }
  })

  /** Restaurar las noticias de ejemplo (y las categorías, tags y autores que usan, si faltan). */
  app.post('/api/notes/reset-demo', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    const access = await accessOf(s)
    if (!can(access, 'contenidos.eliminar') || !can(access, 'contenidos.editar')) return reply.code(403).send({ error: 'Tu perfil no permite restaurar las noticias de ejemplo.' })
    const demoTax = createDemoTaxonomy()
    await db.transaction(async (tx) => {
      await lock(tx, s.tenantId, 'taxonomy')
      await lock(tx, s.tenantId, 'contenidos')
      const current = await repo.loadTaxonomy(tx, s.tenantId)
      const catSlugs = new Set(current.categories.map((c) => c.slug))
      const tagSlugs = new Set(current.tags.map((t) => t.slug))
      const addCats = demoTax.categories.filter((c) => !current.versions.categories[c.id]).map((c) => (catSlugs.has(c.slug) ? { ...c, slug: freeSlug(c.name, catSlugs) } : c))
      const addTags = demoTax.tags.filter((t) => !current.versions.tags[t.id]).map((t) => (tagSlugs.has(t.slug) ? { ...t, slug: freeSlug(t.name, tagSlugs) } : t))
      await repo.applyTaxonomy(
        tx,
        s.tenantId,
        { categories: { upserts: addCats.map((item) => ({ item, baseVersion: null })), deletes: [] }, tags: { upserts: addTags.map((item) => ({ item, baseVersion: null })), deletes: [] }, review: null },
        current.versions,
      )
      await repo.replaceNotes(tx, s.tenantId, createDemoContenidos().notes)
    })
    // Autores de ejemplo que falten (las notas de ejemplo los firman).
    const ids = new Set(s.data.users.map((u) => u.id))
    const emails = new Set(s.data.users.map((u) => u.email).filter(Boolean))
    for (const u of createDemoUsers().filter((x) => !ids.has(x.id))) await users.upsertUser(db, s.tenantId, emails.has(u.email) ? { ...u, email: '' } : u)
    return repo.loadNotes(db, s.tenantId)
  })
}

