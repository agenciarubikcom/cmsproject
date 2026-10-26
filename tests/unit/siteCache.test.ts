// Caché del sitio al publicar (ADR 0029): la versión de lo publicado, el borrado de la caché de
// Cloudflare cuando cambia y los encabezados de las páginas.
import { and, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { edgePurgeConfig, purgeRequest, watchEdgePurge } from '../../server/cache/cloudflare'
import { edgeSeconds, pageCacheControl } from '../../server/cache/pages'
import { notes } from '../../server/db/schema'
import { siteVersion } from '../../server/public/version'
import { defaultTenant } from '../../server/users/repo'
import type { StoredNote } from '../../src/features/contenidos/types'
import { startTestApi } from '../helpers/apiApp'

describe('versión de lo publicado', () => {
  let t: Awaited<ReturnType<typeof startTestApi>>
  let owner = ''
  const tenant = defaultTenant().id
  beforeAll(async () => {
    t = await startTestApi()
    owner = await t.ownerSession()
    await t.req('GET', '/api/notes', { cookie: owner })
  }, 60_000)
  afterAll(async () => t?.close())

  it('cambia al guardar, y cuando una nota programada llega a su hora; si no, se mantiene', async () => {
    const v1 = (await t.req('GET', '/api/public/version')).json().version
    expect(v1).toMatch(/^[a-f0-9]{16}$/)
    expect((await t.req('GET', '/api/public/version')).headers['cache-control']).toBe('no-store')
    expect(await siteVersion(t.db, tenant)).toBe(v1)
    const { notes: list, versions } = (await t.req('GET', '/api/notes', { cookie: owner })).json() as { notes: StoredNote[]; versions: Record<string, number> }
    const n = list[0]
    expect((await t.req('PATCH', '/api/notes', { cookie: owner, body: { upserts: [{ item: { ...n, title: `${n.title} (editada)` }, baseVersion: versions[n.id] }], deletes: [] } })).statusCode).toBe(200)
    const v2 = await siteVersion(t.db, tenant)
    expect(v2).not.toBe(v1)
    // Una nota programada en el pasado (sin tocar su versión) se ve: la versión cambia.
    await t.db.update(notes).set({ status: 'programada', date: new Date(Date.now() + 3_600_000) }).where(and(eq(notes.tenantId, tenant), eq(notes.id, list[1].id)))
    const v3 = await siteVersion(t.db, tenant)
    await t.db.execute(sql`update notes set date = now() - interval '1 minute' where id = ${list[1].id}`)
    expect(await siteVersion(t.db, tenant)).not.toBe(v3)
  })

  it('Cloudflare: borra la caché cuando cambia la versión, y reintenta si falla', async () => {
    const cfg = edgePurgeConfig({ CLOUDFLARE_ZONE_ID: '0123456789abcdef0123456789abcdef', CLOUDFLARE_API_TOKEN: 'token-de-prueba', CLOUDFLARE_PURGE_HOSTS: 'www.diario.example, otro mal!' })!
    expect(cfg.hosts).toEqual(['www.diario.example'])
    expect(JSON.parse(purgeRequest(cfg).init.body as string)).toEqual({ hosts: ['www.diario.example'] })
    expect(JSON.parse(purgeRequest({ ...cfg, hosts: [] }).init.body as string)).toEqual({ purge_everything: true })
    expect(edgePurgeConfig({})).toBeNull()
    expect(() => edgePurgeConfig({ CLOUDFLARE_ZONE_ID: 'no', CLOUDFLARE_API_TOKEN: 'x' })).toThrow(/zona/)

    let version = 'a'
    let ok = false
    const calls: string[] = []
    const logs: string[] = []
    const fakeFetch = (async (url: string) => {
      calls.push(url)
      return new Response(JSON.stringify({ success: ok }), { status: ok ? 200 : 500 })
    }) as unknown as typeof fetch
    const w = watchEdgePurge({ db: t.db, tenantId: tenant, cfg, intervalMs: 60_000, fetch: fakeFetch, log: (m) => logs.push(m), version: async () => version })
    await w.tick()
    expect(calls).toEqual([]) // la primera vuelta solo toma la versión
    version = 'b'
    await w.tick()
    expect(calls.length).toBe(1)
    expect(logs.at(-1)).toMatch(/Se reintenta/)
    ok = true
    await w.tick()
    expect(calls.length).toBe(2)
    await w.tick()
    expect(calls.length).toBe(2) // sin cambios, no se borra de nuevo
    expect(logs.join(' ')).not.toContain('token-de-prueba')
    w.stop()
  })
})

describe('encabezados de las páginas', () => {
  it('Cloudflare guarda las páginas; el navegador siempre consulta; errores, nunca', () => {
    expect(pageCacheControl(200, 3600)).toBe('public, max-age=0, s-maxage=3600, stale-while-revalidate=60')
    expect(pageCacheControl(301, 3600)).toContain('s-maxage=3600')
    expect(pageCacheControl(404, 3600)).toBe('public, max-age=0, s-maxage=60')
    expect(pageCacheControl(500, 3600)).toBe('no-store')
    expect(edgeSeconds({})).toBe(60)
    expect(edgeSeconds({ SITE_EDGE_SECONDS: '86400' })).toBe(86400)
    expect(edgeSeconds({ SITE_EDGE_SECONDS: 'mucho' })).toBe(60)
  })
})
