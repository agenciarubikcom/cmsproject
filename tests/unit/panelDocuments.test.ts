// De punta a punta (ADR 0028): dos paneles con los repositorios reales (lib/localStore +
// remoteDocuments) guardan en la API de prueba. Cambios en ítems distintos se guardan los dos; el mismo
// ítem desactualizado es un conflicto, nada se pisa y el panel vuelve a lo confirmado.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { normalizeMenusData } from '../../src/features/menus/model'
import type { MenusData } from '../../src/features/menus/types'
import { startTestApi } from '../helpers/apiApp'

const mem = new Map<string, string>()

describe('panel ↔ API: documentos de colecciones', () => {
  let t: Awaited<ReturnType<typeof startTestApi>>
  let cookie = ''
  beforeAll(async () => {
    t = await startTestApi()
    cookie = await t.ownerSession()
    // localStorage en memoria (copias de respaldo de lib/localStore). Después de PGlite, que mira `window`.
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) } })
    // El fetch del panel va a la API de prueba, con la cookie de la sesión.
    vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
      const res = await t.app.inject({ method: (init.method ?? 'GET') as 'GET', url: path, payload: init.body as string | undefined, headers: { cookie, origin: 'http://localhost:5173', ...(init.body ? { 'content-type': 'application/json' } : {}) } })
      return new Response(res.body || null, { status: res.statusCode, headers: { 'content-type': 'application/json' } })
    })
  }, 60_000)
  afterAll(async () => {
    vi.unstubAllGlobals()
    await t?.close()
  })

  /** Un panel recién abierto: sus propios módulos (localStore, documentos) cargados de la API. */
  async function openPanel() {
    vi.resetModules()
    const { startRemoteDocuments } = await import('../../src/lib/remoteDocuments')
    await startRemoteDocuments()
    const { menusRepository } = await import('../../src/features/menus/storage')
    return menusRepository
  }

  const now = '2026-10-26T10:00:00.000Z'
  const data = (menus: { id: string; name: string }[], assignments = {}) => normalizeMenusData({ schemaVersion: 1, menus: menus.map((m) => ({ ...m, items: [], createdAt: now, updatedAt: now })), assignments }, now)
  const loaded = async (repo: Awaited<ReturnType<typeof openPanel>>) => {
    const r = await repo.load()
    if (r.status !== 'saved') throw new Error(`esperaba menús guardados: ${r.status}`)
    return r.data
  }
  const rename = (d: MenusData, id: string, name: string): MenusData => ({ ...d, menus: d.menus.map((m) => (m.id === id ? { ...m, name } : m)) })

  it('dos paneles abiertos a la vez: cambios en menús distintos se guardan los dos; el mismo menú, conflicto', async () => {
    const first = await openPanel()
    expect((await first.load()).status).toBe('empty')
    await first.save(data([{ id: 'm1', name: 'Principal' }, { id: 'm2', name: 'Pie' }]))

    // Cada `openPanel` tiene sus propios módulos: son dos pestañas independientes.
    const a = await openPanel()
    const docA = await loaded(a)
    const b = await openPanel()
    const docB = await loaded(b)
    await a.save(rename(docA, 'm1', 'Principal A'))
    // B no vio el cambio de A, pero toca otro menú: se guarda.
    await b.save(rename(docB, 'm2', 'Pie B'))
    expect((await loaded(await openPanel())).menus.map((m) => m.name)).toEqual(['Principal A', 'Pie B'])

    // B cambia m1, que A ya había cambiado: conflicto, no pisa, y B vuelve a lo confirmado.
    await expect(b.save(rename(rename(docB, 'm2', 'Pie B'), 'm1', 'Principal B'))).rejects.toThrow(/Otra persona/)
    expect((await loaded(b)).menus.map((m) => m.name)).toEqual(['Principal', 'Pie B'])
    expect((await loaded(await openPanel())).menus.map((m) => m.name)).toEqual(['Principal A', 'Pie B'])
  })

  it('lo que no es un ítem (menú por tipo de página) tiene su propia versión', async () => {
    const a = await openPanel()
    const docA = await loaded(a)
    const b = await openPanel()
    const docB = await loaded(b)
    await a.save({ ...docA, assignments: { ...docA.assignments, home: 'm2' } })
    // B cambia un menú: pasa, aunque A cambió la asignación.
    await b.save(rename(docB, 'm2', 'Pie B2'))
    // B cambia la asignación desde su versión vieja: conflicto.
    await expect(b.save({ ...rename(docB, 'm2', 'Pie B2'), assignments: { ...docB.assignments, home: 'm1' } })).rejects.toThrow(/Otra persona/)
    const final = await loaded(await openPanel())
    expect(final.assignments.home).toBe('m2')
    expect(final.menus.map((m) => m.name)).toEqual(['Principal A', 'Pie B2'])
  })
  it('Portada real (datos de ejemplo): se guarda por ítems y dos paneles cambian páginas distintas', async () => {
    const open = async () => {
      vi.resetModules()
      const { startRemoteDocuments } = await import('../../src/lib/remoteDocuments')
      await startRemoteDocuments()
      return (await import('../../src/features/portada/storage')).portadaRepository
    }
    const first = await open()
    const demo = await first.load()
    expect(demo.status).toBe('demo')
    await first.save(demo.data)
    const a = await open()
    const b = await open()
    const docA = (await a.load()).data
    const docB = (await b.load()).data
    expect(docA.pages.length).toBeGreaterThan(1)
    const [p0, p1] = docA.pages
    await a.save({ ...docA, pages: docA.pages.map((p) => (p.id === p0.id ? { ...p, name: 'Cambiada por A' } : p)) })
    await b.save({ ...docB, pages: docB.pages.map((p) => (p.id === p1.id ? { ...p, name: 'Cambiada por B' } : p)) })
    const final = (await (await open()).load()).data
    expect(final.pages.find((p) => p.id === p0.id)?.name).toBe('Cambiada por A')
    expect(final.pages.find((p) => p.id === p1.id)?.name).toBe('Cambiada por B')
    expect(Object.keys(final.objects).sort()).toEqual(Object.keys(demo.data.objects).sort())
    // La misma página desde B, desactualizada: conflicto.
    await expect(b.save({ ...docB, pages: docB.pages.map((p) => (p.id === p0.id ? { ...p, name: 'B pisa' } : p)) })).rejects.toThrow(/Otra persona/)
  })
})

