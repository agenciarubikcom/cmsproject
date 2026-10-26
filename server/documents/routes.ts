// Documentos de la etapa 4 (ADR 0023 y 0028). General: uno por medio, entero, con el mismo sobre que
// usaba el navegador ({ savedAt, data }) y versión (PUT). Portada, plantillas, módulos, menús y banners:
// cada ítem en su tabla con su versión, y lo demás del documento con la suya (PATCH): dos
// personas que cambian ítems distintos no chocan. Los permisos se controlan sobre el documento armado,
// con las mismas reglas de siempre (documentProblem).
import { and, eq, sql } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { accessFor, can } from '../../src/features/usuarios/access'
import type { RequireSession } from '../content/routes'
import { loadTaxonomy } from '../content/repo'
import type { Db } from '../db/client'
import { documents } from '../db/schema'
import { assemble, collectionFields, isCollectionModule, ITEM_ID, type CollectionModule, type Item } from './collections'
import { deleteItems, loadDocuments, loadItems, writeItems, type ItemChange, type Tx } from './repo'
import { documentProblem, isDocumentModule, portadaBroken } from './rules'

/** Pueden traer imágenes viejas guardadas dentro (data URI), como el respaldo. */
const DOCUMENT_BODY_LIMIT = 25 * 1024 * 1024

const CONFLICT = 'Otra persona guardó cambios en lo mismo que editabas. Recargá la página para ver la versión actual (tus cambios no se guardaron).'

class Rejected extends Error {
  readonly code: number
  readonly conflicts?: string[]
  constructor(code: number, message: string, conflicts?: string[]) {
    super(message)
    this.code = code
    this.conflicts = conflicts
  }
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const isVersion = (v: unknown, min: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min

/** Valida la forma del pedido de cambios por ítems (sin mirar la base). */
function parseChanges(module: CollectionModule, raw: unknown): ItemChange[] {
  if (!Array.isArray(raw)) throw new Rejected(400, 'Pedido inválido.')
  const fields = new Set(collectionFields(module))
  const seenFields = new Set<string>()
  return raw.map((c) => {
    const r = obj(c)
    const field = String(r.field ?? '')
    if (!fields.has(field) || seenFields.has(field)) throw new Rejected(400, 'Pedido inválido.')
    seenFields.add(field)
    const ids = new Set<string>()
    const once = (id: unknown) => {
      if (typeof id !== 'string' || !ITEM_ID.test(id) || ids.has(id)) throw new Rejected(400, 'Pedido inválido.')
      ids.add(id)
      return id
    }
    const upserts = (Array.isArray(r.upserts) ? r.upserts : []).map((u) => {
      const x = obj(u)
      if (!isObject(x.item) || !isVersion(x.position, 0) || !(x.baseVersion === null || isVersion(x.baseVersion, 1))) throw new Rejected(400, 'Pedido inválido.')
      once(x.item.id)
      return { item: x.item as Item, position: x.position, baseVersion: x.baseVersion as number | null }
    })
    const deletes = (Array.isArray(r.deletes) ? r.deletes : []).map((d) => {
      const x = obj(d)
      if (!isVersion(x.baseVersion, 1)) throw new Rejected(400, 'Pedido inválido.')
      return { id: once(x.id), baseVersion: x.baseVersion }
    })
    return { field, upserts, deletes }
  })
}

/** Cada colección después de los cambios, en orden (posición pedida o la que tenía). */
function applyToItems(current: Record<string, Item[]>, changes: ItemChange[]): Record<string, Item[]> {
  const out: Record<string, Item[]> = { ...current }
  for (const c of changes) {
    const placed = new Map((current[c.field] ?? []).map((item, position) => [item.id, { item, position }]))
    for (const d of c.deletes) placed.delete(d.id)
    for (const u of c.upserts) placed.set(u.item.id, { item: u.item, position: u.position })
    out[c.field] = [...placed.values()].sort((a, b) => a.position - b.position || (a.item.id < b.item.id ? -1 : 1)).map((p) => p.item)
  }
  return out
}

export function registerDocumentRoutes(app: FastifyInstance, db: Db, requireSession: RequireSession) {
  const lock = (tx: Tx, tenantId: string, module: string) => tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${tenantId}:doc:${module}`}))`)
  const metaRow = async (tx: Tx, tenantId: string, module: string) => (await tx.select().from(documents).where(and(eq(documents.tenantId, tenantId), eq(documents.module, module))))[0]
  const moduleOf = (params: unknown) => String(obj(params).module ?? '')

  app.get('/api/documents', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    return { docs: await loadDocuments(db, s.tenantId) }
  })

  /** General: guarda el documento entero si nadie lo cambió desde `baseVersion` (0 = no existía). */
  app.put('/api/documents/:module', { bodyLimit: DOCUMENT_BODY_LIMIT }, async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    const module = moduleOf(req.params)
    if (!isDocumentModule(module)) return reply.code(404).send({ error: 'Módulo desconocido.' })
    if (isCollectionModule(module)) return reply.code(400).send({ error: 'Este módulo se guarda por ítems (PATCH).' })
    const body = (req.body ?? {}) as { data?: unknown; savedAt?: unknown; baseVersion?: unknown }
    if (!isObject(body.data)) return reply.code(422).send({ error: 'El documento no tiene un formato válido.' })
    if (!isVersion(body.baseVersion, 0)) return reply.code(400).send({ error: 'Pedido inválido.' })
    const access = accessFor(s.user, s.data, (await loadTaxonomy(db, s.tenantId)).categories)
    const savedAt = typeof body.savedAt === 'string' ? body.savedAt.slice(0, 40) : new Date().toISOString()
    const result = await db.transaction(async (tx) => {
      await lock(tx, s.tenantId, module)
      const current = await metaRow(tx, s.tenantId, module)
      if ((current?.version ?? 0) !== body.baseVersion) return { conflict: true as const }
      const problem = documentProblem(module, current?.data ?? null, body.data, (p) => can(access, p))
      if (problem) return { problem }
      const version = (current?.version ?? 0) + 1
      const row = { tenantId: s.tenantId, module, data: body.data, savedAt, version, updatedAt: new Date(), updatedBy: s.user.id }
      await tx.insert(documents).values(row).onConflictDoUpdate({ target: [documents.tenantId, documents.module], set: row })
      return { version }
    })
    if ('conflict' in result) return reply.code(409).send({ error: 'Otra persona guardó cambios en este módulo mientras editabas. Recargá la página para ver la versión actual (tus cambios no se guardaron).' })
    if ('problem' in result) return reply.code(403).send({ error: result.problem })
    return { version: result.version }
  })

  /**
   * Portada, plantillas, módulos, menús y banners: cambios por ítem, cada uno con la versión que se editó.
   * `meta` (lo que no es un ítem) va solo si cambió, y entonces se controla su versión (`baseVersion`).
   * Responde la versión nueva de lo que no es un ítem (null si no se mandó) y la de cada ítem guardado.
   */
  app.patch('/api/documents/:module', { bodyLimit: DOCUMENT_BODY_LIMIT }, async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    const module = moduleOf(req.params)
    if (!isDocumentModule(module)) return reply.code(404).send({ error: 'Módulo desconocido.' })
    if (!isCollectionModule(module)) return reply.code(400).send({ error: 'Este módulo se guarda entero (PUT).' })
    try {
      const body = obj(req.body)
      if (!isVersion(body.baseVersion, 0)) throw new Rejected(400, 'Pedido inválido.')
      if (body.meta !== undefined && !isObject(body.meta)) throw new Rejected(422, 'El documento no tiene un formato válido.')
      const meta = body.meta as Record<string, unknown> | undefined
      const changes = parseChanges(module, body.changes)
      const savedAt = typeof body.savedAt === 'string' ? body.savedAt.slice(0, 40) : new Date().toISOString()
      const access = accessFor(s.user, s.data, (await loadTaxonomy(db, s.tenantId)).categories)
      const result = await db.transaction(async (tx) => {
        await lock(tx, s.tenantId, module)
        const row = await metaRow(tx, s.tenantId, module)
        const current = await loadItems(tx, s.tenantId, module)
        // Conflictos: lo que no es un ítem, si se cambia; cada ítem, contra su versión.
        const stale: string[] = []
        if (meta && (row?.version ?? 0) !== body.baseVersion) stale.push('(ajustes del módulo)')
        for (const c of changes) {
          const v = current.versions[c.field] ?? {}
          for (const u of c.upserts) if ((u.baseVersion === null ? u.item.id in v : v[u.item.id] !== u.baseVersion)) stale.push(u.item.id)
          for (const d of c.deletes) if (v[d.id] !== d.baseVersion) stale.push(d.id)
        }
        if (stale.length) throw new Rejected(409, CONFLICT, stale)
        const prev = assemble(module, row?.data ?? {}, current.items)
        const next = assemble(module, meta ?? row?.data ?? {}, applyToItems(current.items, changes))
        const problem = documentProblem(module, prev, next, (p) => can(access, p))
        if (problem) throw new Rejected(403, problem)
        if (module === 'portada') {
          // Otra persona cambió algo relacionado (borró un bloque o una estructura que este cambio usa).
          const before = portadaBroken(prev)
          const broken = [...portadaBroken(next)].filter((x) => !before.has(x))
          if (broken.length) throw new Rejected(409, `${broken[0]} Otra persona cambió Portada mientras editabas: recargá la página (tus cambios no se guardaron).`)
        }
        const items = await writeItems(tx, s.tenantId, module, changes, s.user.id)
        let version: number | null = null
        if (meta) {
          version = (row?.version ?? 0) + 1
          const values = { tenantId: s.tenantId, module, data: meta, savedAt, version, updatedAt: new Date(), updatedBy: s.user.id }
          await tx.insert(documents).values(values).onConflictDoUpdate({ target: [documents.tenantId, documents.module], set: values })
        } else if (row) {
          await tx.update(documents).set({ savedAt, updatedAt: new Date(), updatedBy: s.user.id }).where(and(eq(documents.tenantId, s.tenantId), eq(documents.module, module)))
        }
        return { version, items }
      })
      return result
    } catch (err) {
      if (err instanceof Rejected) return reply.code(err.code).send({ error: err.message, ...(err.conflicts ? { conflicts: err.conflicts } : {}) })
      throw err
    }
  })

  /** Vuelve a los de ejemplo: borra el documento y sus ítems (el panel arma los de ejemplo, como sin datos). */
  app.delete('/api/documents/:module', async (req, reply) => {
    const s = await requireSession(req, reply)
    if (!s) return
    const module = moduleOf(req.params)
    if (!isDocumentModule(module)) return reply.code(404).send({ error: 'Módulo desconocido.' })
    const base = Number((req.query as { baseVersion?: string }).baseVersion)
    const access = accessFor(s.user, s.data, (await loadTaxonomy(db, s.tenantId)).categories)
    const result = await db.transaction(async (tx) => {
      await lock(tx, s.tenantId, module)
      const current = await metaRow(tx, s.tenantId, module)
      if ((current?.version ?? 0) !== base) return { conflict: true as const }
      // Volver a los de ejemplo es un cambio del documento: el mismo permiso que guardarlo (sin código).
      // Con el documento armado: en los de colecciones, los ítems no están en `documents`.
      const prev = isCollectionModule(module) ? assemble(module, current?.data ?? {}, (await loadItems(tx, s.tenantId, module)).items) : (current?.data ?? null)
      const problem = documentProblem(module, prev, {}, (p) => can(access, p))
      if (problem) return { problem }
      await tx.delete(documents).where(and(eq(documents.tenantId, s.tenantId), eq(documents.module, module)))
      if (isCollectionModule(module)) await deleteItems(tx, s.tenantId, module)
      return { ok: true }
    })
    if ('conflict' in result) return reply.code(409).send({ error: 'Otra persona guardó cambios en este módulo. Recargá la página.' })
    if ('problem' in result) return reply.code(403).send({ error: result.problem })
    return { ok: true }
  })
}
