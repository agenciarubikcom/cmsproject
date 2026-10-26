// API local, etapa 4 (ADR 0023): Portada, plantillas, módulos, menús, banners y General como documentos
// con versión; permisos y código (HTML, publicitario) controlados en el servidor; y la capa de
// lib/localStore que los lee y guarda en la API.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { documentProblem } from '../../server/documents/rules'
import { enableRemoteDocuments, readStored, remoteSaved, removeStored, writeStored } from '../../src/lib/localStore'
import type { PermissionId } from '../../src/features/usuarios/types'
import { startTestApi } from '../helpers/apiApp'

const allow = (...ps: PermissionId[]) => (p: PermissionId) => ps.includes(p)
const htmlModule = (code: string) => ({ id: 'mod-1', name: 'M', grid: { slots: [{ id: 's1', kind: 'html', html: { code, title: 'x' } }] } })
const banner = (contentType: string, code = '') => ({ id: 'b1', variants: { desktop: { contentType, code: { provider: 'html', code, adUnitPath: '' } } } })

describe('reglas de los documentos', () => {
  it('cada documento con su permiso', () => {
    expect(documentProblem('portada', null, {}, allow('portada.editar'))).toBeNull()
    expect(documentProblem('portada', null, {}, allow('contenidos.crear'))).toMatch(/Portada/)
    expect(documentProblem('menus', null, {}, allow('menus.gestionar'))).toBeNull()
    expect(documentProblem('general', null, {}, allow('portada.editar'))).toMatch(/General/)
    expect(documentProblem('portada', null, { schemaVersion: 99 }, allow('portada.editar'))).toMatch(/más nueva/)
  })

  it('módulos: las colocaciones con sesión; las definiciones con permiso; el HTML con el de código', () => {
    const prev = { modules: [htmlModule('<b>1</b>')], placements: [] }
    expect(documentProblem('modulos', prev, { ...prev, placements: [{ id: 'p' }] }, allow())).toBeNull()
    expect(documentProblem('modulos', prev, { modules: [{ ...htmlModule('<b>1</b>'), name: 'Otro' }], placements: [] }, allow())).toMatch(/módulos/)
    expect(documentProblem('modulos', prev, { modules: [{ ...htmlModule('<b>1</b>'), name: 'Otro' }], placements: [] }, allow('modulos.gestionar'))).toBeNull()
    expect(documentProblem('modulos', prev, { modules: [htmlModule('<b>2</b>')], placements: [] }, allow('modulos.gestionar'))).toMatch(/HTML/)
    expect(documentProblem('modulos', prev, { modules: [htmlModule('<b>2</b>')], placements: [] }, allow('modulos.gestionar', 'modulos.codigo'))).toBeNull()
  })

  it('banners: cambiar o agregar código publicitario exige su permiso', () => {
    const prev = { positions: [banner('imagen')] }
    expect(documentProblem('banners', prev, { positions: [banner('imagen'), { ...banner('imagen'), id: 'b2' }] }, allow('banners.gestionar'))).toBeNull()
    expect(documentProblem('banners', prev, { positions: [banner('codigo', '<div></div>')] }, allow('banners.gestionar'))).toMatch(/código/)
    expect(documentProblem('banners', prev, { positions: [banner('imagen'), { ...banner('codigo', 'x'), id: 'b2' }] }, allow('banners.gestionar'))).toMatch(/código/)
    expect(documentProblem('banners', prev, { positions: [banner('codigo', '<div></div>')] }, allow('banners.gestionar', 'banners.codigo'))).toBeNull()
    // El mismo código con las claves en otro orden (como las devuelve la base) no es un cambio de código.
    const coded = { id: 'b1', name: 'A', variants: { desktop: { contentType: 'codigo', code: { provider: 'html', code: '<i></i>', adUnitPath: '' } }, mobile: { contentType: 'imagen' } } }
    const reordered = { id: 'b1', name: 'B', variants: { mobile: { contentType: 'imagen' }, desktop: { code: { adUnitPath: '', code: '<i></i>', provider: 'html' }, contentType: 'codigo' } } }
    expect(documentProblem('banners', { positions: [coded] }, { positions: [reordered] }, allow('banners.gestionar'))).toBeNull()
  })
})

describe('lib/localStore con documentos de la API', () => {
  const KEY = 'redaccion-cms.menus.v1'
  it('guarda en orden con la versión confirmada; si se rechaza, vuelve a lo confirmado', async () => {
    const calls: number[] = []
    let fail = false
    enableRemoteDocuments(new Map([[KEY, { raw: null, version: 0 }]]), {
      writable: true,
      put: async (_k, _env, base) => {
        calls.push(base)
        if (fail) throw new Error('Otra persona guardó cambios')
        return base + 1
      },
      reset: async () => undefined,
    })
    expect(readStored(KEY).kind).toBe('empty')
    writeStored(KEY, { a: 1 })
    writeStored(KEY, { a: 2 })
    await remoteSaved(KEY)
    expect(calls).toEqual([0, 1])
    fail = true
    writeStored(KEY, { a: 3 })
    await expect(remoteSaved(KEY)).rejects.toThrow(/Otra persona/)
    const r = readStored(KEY)
    expect(r.kind === 'ok' && r.envelope.data).toEqual({ a: 2 })
    fail = false
    removeStored(KEY)
    await remoteSaved(KEY)
    expect(readStored(KEY).kind).toBe('empty')
  })

  it('sin sesión no manda nada', async () => {
    let called = false
    enableRemoteDocuments(new Map([[KEY, { raw: null, version: 0 }]]), { writable: false, put: async () => ((called = true), 1), reset: async () => undefined })
    writeStored(KEY, { a: 1 })
    await remoteSaved(KEY)
    expect(called).toBe(false)
  })
})

describe('API: documentos', () => {
  let t: Awaited<ReturnType<typeof startTestApi>>
  let owner = ''
  let redactor = ''
  beforeAll(async () => {
    t = await startTestApi()
    owner = await t.ownerSession()
    redactor = await t.sessionFor(owner, 'usr-martin-ocampo', 'martin.ocampo@demo.example')
  }, 60_000)
  afterAll(async () => t?.close())

  const put = (cookie: string, module: string, data: unknown, baseVersion: number) => t.req('PUT', `/api/documents/${module}`, { cookie, body: { data, savedAt: '2026-10-25T10:00:00.000Z', baseVersion } })
  const patch = (cookie: string, module: string, body: Record<string, unknown>) => t.req('PATCH', `/api/documents/${module}`, { cookie, body: { savedAt: '2026-10-25T10:00:00.000Z', ...body } })
  const docs = async () => (await t.req('GET', '/api/documents', { cookie: owner })).json().docs

  it('Portada y General: enteros, con versión; rechaza la desactualizada y vuelve a los de ejemplo', async () => {
    expect((await t.req('GET', '/api/documents')).statusCode).toBe(401)
    expect(await docs()).toEqual({})
    expect((await put(owner, 'general', { schemaVersion: 1, a: 1 }, 0)).json()).toEqual({ version: 1 })
    expect((await put(owner, 'general', { schemaVersion: 1, a: 2 }, 1)).json()).toEqual({ version: 2 })
    expect((await put(owner, 'general', { schemaVersion: 1, a: 3 }, 1)).statusCode).toBe(409)
    expect((await docs()).general).toMatchObject({ version: 2, savedAt: '2026-10-25T10:00:00.000Z', data: { a: 2 } })
    expect((await t.req('DELETE', '/api/documents/general?baseVersion=2', { cookie: owner })).statusCode).toBe(200)
    expect((await docs()).general).toBeUndefined()
    expect((await put(owner, 'contenidos', {}, 0)).statusCode).toBe(404)
    // Los de colecciones no se guardan enteros.
    expect((await put(owner, 'menus', { schemaVersion: 1, menus: [] }, 0)).statusCode).toBe(400)
  })

  it('colecciones: cada ítem en su tabla y con su versión; ítems distintos no chocan', async () => {
    const menu = (id: string, name: string) => ({ id, name, items: [] })
    const first = await patch(owner, 'menus', {
      baseVersion: 0,
      meta: { schemaVersion: 1, assignments: { home: 'm1' } },
      changes: [{ field: 'menus', upserts: [{ item: menu('m1', 'Principal'), position: 0, baseVersion: null }, { item: menu('m2', 'Pie'), position: 1, baseVersion: null }], deletes: [] }],
    })
    expect(first.json()).toEqual({ version: 1, items: { menus: { m1: 1, m2: 1 } } })
    expect((await docs()).menus).toMatchObject({ version: 1, items: { menus: { m1: 1, m2: 1 } }, data: { assignments: { home: 'm1' }, menus: [menu('m1', 'Principal'), menu('m2', 'Pie')] } })
    // Dos personas, cada una con su ítem, a partir de la misma versión: las dos se guardan.
    expect((await patch(owner, 'menus', { baseVersion: 1, changes: [{ field: 'menus', upserts: [{ item: menu('m1', 'Principal 2'), position: 0, baseVersion: 1 }], deletes: [] }] })).json()).toEqual({ version: null, items: { menus: { m1: 2 } } })
    expect((await patch(owner, 'menus', { baseVersion: 1, changes: [{ field: 'menus', upserts: [{ item: menu('m2', 'Pie 2'), position: 1, baseVersion: 1 }], deletes: [] }] })).statusCode).toBe(200)
    // El mismo ítem con una versión vieja: conflicto, con su id.
    const stale = await patch(owner, 'menus', { baseVersion: 1, changes: [{ field: 'menus', upserts: [{ item: menu('m1', 'Viejo'), position: 0, baseVersion: 1 }], deletes: [] }] })
    expect(stale.statusCode).toBe(409)
    expect(stale.json().conflicts).toEqual(['m1'])
    // Lo que no es un ítem, con su versión.
    expect((await patch(owner, 'menus', { baseVersion: 1, meta: { schemaVersion: 1, assignments: { home: 'm2' } }, changes: [] })).json().version).toBe(2)
    expect((await patch(owner, 'menus', { baseVersion: 1, meta: { schemaVersion: 1, assignments: {} }, changes: [] })).statusCode).toBe(409)
    // Orden y borrado.
    expect((await patch(owner, 'menus', { baseVersion: 2, changes: [{ field: 'menus', upserts: [{ item: menu('m2', 'Pie 2'), position: 0, baseVersion: 2 }], deletes: [{ id: 'm1', baseVersion: 2 }] }] })).statusCode).toBe(200)
    expect((await docs()).menus.data).toEqual({ schemaVersion: 1, assignments: { home: 'm2' }, menus: [menu('m2', 'Pie 2')] })
    // Volver a los de ejemplo borra también los ítems.
    expect((await t.req('DELETE', '/api/documents/menus?baseVersion=2', { cookie: owner })).statusCode).toBe(200)
    expect((await docs()).menus).toBeUndefined()
    // Pedidos mal formados.
    expect((await patch(owner, 'menus', { baseVersion: 0, changes: [{ field: 'otro', upserts: [], deletes: [] }] })).statusCode).toBe(400)
    expect((await patch(owner, 'menus', { baseVersion: 0, changes: [{ field: 'menus', upserts: [{ item: { name: 'sin id' }, position: 0, baseVersion: null }], deletes: [] }] })).statusCode).toBe(400)
    expect((await patch(owner, 'general', { baseVersion: 0, changes: [] })).statusCode).toBe(400)
  })

  it('controla los permisos en el servidor, sobre el documento armado', async () => {
    expect((await patch(redactor, 'portada', { baseVersion: 0, meta: { schemaVersion: 7 }, changes: [] })).statusCode).toBe(403)
    expect((await put(redactor, 'general', { schemaVersion: 1 }, 0)).statusCode).toBe(403)
    // Las colocaciones de módulos las sincroniza el panel para cualquiera con sesión.
    expect((await patch(redactor, 'modulos', { baseVersion: 0, meta: { schemaVersion: 1 }, changes: [{ field: 'placements', upserts: [{ item: { id: 'p' }, position: 0, baseVersion: null }], deletes: [] }] })).statusCode).toBe(200)
    expect((await patch(redactor, 'modulos', { baseVersion: 1, changes: [{ field: 'modules', upserts: [{ item: { id: 'm' }, position: 0, baseVersion: null }], deletes: [] }] })).statusCode).toBe(403)
    expect((await patch(owner, 'modulos', { baseVersion: 1, changes: [{ field: 'modules', upserts: [{ item: { id: 'm', name: 'M' }, position: 0, baseVersion: null }], deletes: [] }] })).statusCode).toBe(200)
    // Con módulos guardados, volver a los de ejemplo exige el permiso (antes se comparaba sin los ítems).
    expect((await t.req('DELETE', '/api/documents/modulos?baseVersion=1', { cookie: redactor })).statusCode).toBe(403)
    // El código publicitario de una posición nueva exige su permiso también por ítem.
    const withCode = { id: 'b9', variants: { desktop: { contentType: 'codigo', code: { provider: 'html', code: '<div></div>', adUnitPath: '' } } } }
    expect((await patch(redactor, 'banners', { baseVersion: 0, meta: { schemaVersion: 1 }, changes: [{ field: 'positions', upserts: [{ item: withCode, position: 0, baseVersion: null }], deletes: [] }] })).statusCode).toBe(403)
  })
  it('Portada: estructuras, bloques (mapa por id) y páginas por ítem; no deja referencias rotas', async () => {
    const tpl = (id: string, objs: string[]) => ({ id, description: id, plantillaId: 'p', regions: { r1: objs } })
    const page = (id: string, slug: string, templateId: string) => ({ id, kind: 'page', name: id, slug, templateId, assignments: {} })
    const ch = (field: string, upserts: unknown[], deletes: unknown[] = []) => ({ field, upserts, deletes })
    const up = (item: unknown, position = 0, baseVersion: number | null = null) => ({ item, position, baseVersion })
    const first = await patch(owner, 'portada', {
      baseVersion: 0,
      meta: { schemaVersion: 7 },
      changes: [ch('templates', [up(tpl('t1', ['o1', 'o2']))]), ch('objects', [up({ id: 'o1', name: 'Uno' }), up({ id: 'o2', name: 'Dos' })]), ch('pages', [up(page('home', 'home', 't1'))])],
    })
    expect(first.statusCode).toBe(200)
    const doc = (await docs()).portada
    expect(doc.data).toEqual({ schemaVersion: 7, templates: [tpl('t1', ['o1', 'o2'])], objects: { o1: { id: 'o1', name: 'Uno' }, o2: { id: 'o2', name: 'Dos' } }, pages: [page('home', 'home', 't1')] })
    // Una persona saca el bloque o2 de la estructura y lo borra; otra (desactualizada) cambia la página: pasa.
    expect((await patch(owner, 'portada', { baseVersion: 1, changes: [ch('templates', [up(tpl('t1', ['o1']), 0, 1)]), ch('objects', [], [{ id: 'o2', baseVersion: 1 }])] })).statusCode).toBe(200)
    expect((await patch(owner, 'portada', { baseVersion: 1, changes: [ch('pages', [up({ ...page('home', 'home', 't1'), assignments: { o1: [] } }, 0, 1)])] })).statusCode).toBe(200)
    // Una página nueva con una estructura que no existe, o con una dirección repetida: conflicto.
    const orphan = await patch(owner, 'portada', { baseVersion: 1, changes: [ch('pages', [up(page('p2', 'otra', 't-borrada'), 1)])] })
    expect(orphan.statusCode).toBe(409)
    expect(orphan.json().error).toMatch(/estructura que ya no existe/)
    expect((await patch(owner, 'portada', { baseVersion: 1, changes: [ch('pages', [up(page('p3', 'home', 't1'), 1)])] })).json().error).toMatch(/dirección “home”/)
    // Volver a poner en la estructura un bloque que otra persona borró: conflicto.
    expect((await patch(owner, 'portada', { baseVersion: 1, changes: [ch('templates', [up(tpl('t1', ['o1', 'o2']), 0, 2)])] })).statusCode).toBe(409)
    expect((await docs()).portada.data.objects).toEqual({ o1: { id: 'o1', name: 'Uno' } })
  })
})
