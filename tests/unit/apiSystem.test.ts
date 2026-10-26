// Monitoreo (ADR 0037): estado para un monitor externo, registro de errores (agrupado, sin secretos),
// errores del navegador con tope y el estado detallado solo con permiso.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { errorEvents } from '../../server/db/schema'
import { diskInfo, recordError, scrub } from '../../server/system/monitor'
import { startTestApi } from '../helpers/apiApp'

describe('API: monitoreo', () => {
  let t: Awaited<ReturnType<typeof startTestApi>>
  let owner = ''
  let redactor = ''
  beforeAll(async () => {
    t = await startTestApi()
    owner = await t.ownerSession()
    redactor = await t.sessionFor(owner, 'usr-martin-ocampo', 'martin.ocampo@demo.example')
  }, 60_000)
  afterAll(async () => t?.close())

  it('/api/healthz: sin sesión, sin datos internos, nunca en caché', async () => {
    const r = await t.req('GET', '/api/healthz')
    expect(r.statusCode).toBe(200)
    expect(r.json()).toEqual({ status: 'ok' })
    expect(r.headers['cache-control']).toBe('no-store')
  })

  it('el registro agrupa el mismo error y no guarda secretos', async () => {
    expect(scrub('falló postgres://usuario:clave@host/db con token abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOP')).toBe('falló postgres://… con token …')
    await recordError(t.db, { source: 'api', message: 'Algo falló', path: 'GET /api/notes?id=1' })
    await recordError(t.db, { source: 'api', message: 'Algo falló', path: 'GET /api/notes?id=2' })
    const rows = await t.db.select().from(errorEvents)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ source: 'api', message: 'Algo falló', path: 'GET /api/notes', count: 2 })
  })

  it('errores del navegador: se registran (también como texto, como los manda sendBeacon) y con tope', async () => {
    const send = (body: unknown) => t.req('POST', '/api/public/client-error', { body })
    expect((await send({ source: 'sitio', message: 'x is not a function', path: '/economia/nota' })).statusCode).toBe(204)
    const text = await t.app.inject({ method: 'POST', url: '/api/public/client-error', payload: JSON.stringify({ source: 'panel', message: 'Fallo del panel' }), headers: { 'content-type': 'text/plain;charset=UTF-8', origin: 'http://localhost:5173' } })
    expect(text.statusCode).toBe(204)
    const rows = await t.db.select().from(errorEvents)
    expect(rows.map((r) => `${r.source}:${r.message}`).sort()).toEqual(['api:Algo falló', 'panel:Fallo del panel', 'sitio:x is not a function'])
    let last = 0
    for (let i = 0; i < 25; i++) last = (await send({ message: `e${i}` })).statusCode
    expect(last).toBe(429)
  })

  it('el estado detallado, solo con permiso; vaciar el registro también', async () => {
    expect((await t.req('GET', '/api/system/status')).statusCode).toBe(401)
    expect((await t.req('GET', '/api/system/status', { cookie: redactor })).statusCode).toBe(403)
    await t.req('GET', '/api/media', { cookie: owner }) // carga las ilustraciones de ejemplo
    const r = await t.req('GET', '/api/system/status', { cookie: owner })
    expect(r.statusCode).toBe(200)
    const s = r.json()
    expect(s.database.ok).toBe(true)
    expect(s.media.files).toBeGreaterThan(0)
    expect(s.errors.length).toBeGreaterThan(0)
    expect((await t.req('DELETE', '/api/system/errors', { cookie: redactor })).statusCode).toBe(403)
    expect((await t.req('DELETE', '/api/system/errors', { cookie: owner })).statusCode).toBe(200)
    expect(await t.db.select().from(errorEvents)).toHaveLength(0)
  })

  it('espacio en disco', async () => {
    const d = await diskInfo(t.mediaDir)
    expect(d && d.totalBytes > 0 && d.freePct >= 0 && d.freePct <= 100).toBe(true)
  })
})
