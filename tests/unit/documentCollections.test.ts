// Documentos de colecciones en tablas propias (ADR 0028): lo que manda el panel (solo lo que cambió) y la
// migración que pasa los documentos guardados a sus tablas sin perder nada ni cambiar el orden.
import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { COLLECTIONS } from '../../server/documents/collections'
import { MIGRATIONS_DIR } from '../../server/scripts/migrate'
import { COLLECTION_FIELDS, collectionChanges } from '../../src/lib/remoteDocuments'
import { syncedState } from '../../src/lib/sync'

describe('panel: cambios de un documento de colecciones', () => {
  const fields = ['menus']
  const placed = (list: { id: string }[]) => list.map((item, position) => ({ id: item.id, position, item }))
  const state = (menus: { id: string }[], meta: unknown) => ({ meta: JSON.stringify(meta), fields: { menus: syncedState(placed(menus), { a: 3, b: 5 }) } })
  const a = { id: 'a', name: 'A' }
  const b = { id: 'b', name: 'B' }

  it('las mismas colecciones en el panel y en la API', () => {
    expect(Object.fromEntries(Object.entries(COLLECTIONS).map(([m, f]) => [m, Object.keys(f)]))).toEqual(COLLECTION_FIELDS)
  })

  it('los bloques de Portada (mapa por id): el orden no cuenta como cambio', () => {
    const s = { meta: JSON.stringify({}), fields: { objects: syncedState([{ id: 'o1', position: 0, item: { id: 'o1', name: 'A' } }, { id: 'o2', position: 0, item: { id: 'o2', name: 'B' } }], { o1: 2, o2: 2 }) } }
    expect(collectionChanges(['objects'], s, { objects: { o2: { name: 'B', id: 'o2' }, o1: { id: 'o1', name: 'A' } } }, 3).diffs).toEqual([])
    const changed = collectionChanges(['objects'], s, { objects: { o2: { id: 'o2', name: 'B2' }, o1: { id: 'o1', name: 'A' } } }, 3)
    expect(changed.diffs[0].changes.upserts.map((u) => [u.item.id, u.item.position, u.baseVersion])).toEqual([['o2', 0, 2]])
  })

  it('manda solo los ítems que cambiaron, con su versión; lo demás, solo si cambió', () => {
    const s = state([a, b], { schemaVersion: 1 })
    expect(collectionChanges(fields, s, { schemaVersion: 1, menus: [a, b] }, 4)).toMatchObject({ sendMeta: false, diffs: [] })
    const edit = collectionChanges(fields, s, { schemaVersion: 1, menus: [a, { ...b, name: 'B2' }] }, 4)
    expect(edit.sendMeta).toBe(false)
    expect(edit.diffs[0].changes.upserts).toEqual([{ item: { id: 'b', position: 1, item: { id: 'b', name: 'B2' } }, baseVersion: 5 }])
    // Mover también es un cambio (posición), y borrar lleva la versión.
    const moved = collectionChanges(fields, s, { schemaVersion: 1, menus: [b] }, 4)
    expect(moved.diffs[0].changes.upserts.map((u) => [u.item.id, u.item.position])).toEqual([['b', 0]])
    expect(moved.diffs[0].changes.deletes).toEqual([{ id: 'a', baseVersion: 3 }])
    expect(collectionChanges(fields, s, { schemaVersion: 2, menus: [a, b] }, 4)).toMatchObject({ sendMeta: true, meta: { schemaVersion: 2 } })
    // Sin nada guardado todavía, lo que no es un ítem va siempre.
    expect(collectionChanges(fields, s, { schemaVersion: 1, menus: [a, b] }, 0).sendMeta).toBe(true)
  })
})

describe('migraciones 0004 y 0005: de los documentos a sus tablas', () => {
  it('pasa cada ítem a su tabla en el mismo orden y deja en documents lo demás', async () => {
    const db = new PGlite()
    const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()
    const run = async (file: string) => {
      for (const stmt of readFileSync(join(MIGRATIONS_DIR, file), 'utf8').split('--> statement-breakpoint')) if (stmt.trim()) await db.exec(stmt)
    }
    for (const f of files.filter((f) => f < '0004')) await run(f)
    await db.exec(`insert into tenants (id, name, slug) values ('t1', 'Medio', 'medio')`)
    const doc = (module: string, data: unknown) => db.query(`insert into documents (tenant_id, module, data, saved_at, version) values ('t1', $1, $2, '2026-10-25', 7)`, [module, JSON.stringify(data)])
    await doc('noteTemplates', { schemaVersion: 3, defaultId: 'nt-b', templates: [{ id: 'nt-b', name: 'B', pageType: 'articulo', active: true }, { id: 'nt-a', name: 'A', pageType: 'seccion', active: false }, { name: 'sin id' }] })
    await doc('modulos', { schemaVersion: 1, modules: [{ id: 'mod-1', name: 'M', type: 'lista', active: true }], placements: [{ id: 'obj-1', moduleId: 'mod-1' }] })
    await doc('menus', { schemaVersion: 1, assignments: { home: 'm1' }, menus: [{ id: 'm1', name: 'Principal' }, { id: 'm1', name: 'Repetido' }] })
    await doc('banners', { schemaVersion: 1, positions: [{ id: 'b1', key: 'top', name: 'Arriba', enabled: true }] })
    await doc('general', { schemaVersion: 1, identity: { name: 'X' } })
    await doc('portada', { schemaVersion: 7, templates: [{ id: 't1', description: 'Home', pageType: 'portada', regions: { r1: ['o2', 'o1'] } }], objects: { o2: { id: 'o2', name: 'B', type: 'lista' }, o1: { id: 'o1', name: 'A', type: 'grilla' } }, pages: [{ id: 'home', slug: 'home', templateId: 't1', name: 'Home' }, { id: 'p2', slug: 'eco', templateId: 't1', categoryId: 'cat-1', name: 'Eco' }] })
    await run(files.find((f) => f.startsWith('0004'))!)
    await run(files.find((f) => f.startsWith('0005'))!)

    const rows = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows
    expect(await rows(`select id, position, name, page_type, active, version from note_templates order by position`)).toEqual([
      { id: 'nt-b', position: 0, name: 'B', page_type: 'articulo', active: true, version: 1 },
      { id: 'nt-a', position: 1, name: 'A', page_type: 'seccion', active: false, version: 1 },
    ])
    expect(await rows(`select id, type, active from reusable_modules`)).toEqual([{ id: 'mod-1', type: 'lista', active: true }])
    expect(await rows(`select id, module_id from module_placements`)).toEqual([{ id: 'obj-1', module_id: 'mod-1' }])
    expect(await rows(`select id, name from menus`)).toEqual([{ id: 'm1', name: 'Principal' }])
    expect(await rows(`select id, key, enabled, data from banner_positions`)).toEqual([{ id: 'b1', key: 'top', enabled: true, data: { id: 'b1', key: 'top', name: 'Arriba', enabled: true } }])
    const docs = Object.fromEntries((await rows(`select module, data, version from documents`)).map((r) => [r.module, r]))
    expect(docs.noteTemplates).toEqual({ module: 'noteTemplates', data: { schemaVersion: 3, defaultId: 'nt-b' }, version: 7 })
    expect(docs.modulos.data).toEqual({ schemaVersion: 1 })
    expect(docs.menus.data).toEqual({ schemaVersion: 1, assignments: { home: 'm1' } })
    expect(docs.general.data).toEqual({ schemaVersion: 1, identity: { name: 'X' } })
    expect(docs.portada.data).toEqual({ schemaVersion: 7 })
    expect(await rows(`select id, name, page_type from portada_templates`)).toEqual([{ id: 't1', name: 'Home', page_type: 'portada' }])
    expect(await rows(`select id, position, type from portada_objects order by id`)).toEqual([{ id: 'o1', position: 0, type: 'grilla' }, { id: 'o2', position: 0, type: 'lista' }])
    expect(await rows(`select id, position, slug, template_id, category_id from portada_pages order by position`)).toEqual([
      { id: 'home', position: 0, slug: 'home', template_id: 't1', category_id: null },
      { id: 'p2', position: 1, slug: 'eco', template_id: 't1', category_id: 'cat-1' },
    ])
    await db.close()
  }, 30_000)
})
