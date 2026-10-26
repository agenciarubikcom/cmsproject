// Métricas propias sin cookies (ADR 0038): de dónde llega y desde qué dispositivo; las visitas se suman
// por día; los robots y las precargas no cuentan; un visitante cuenta una vez por día; solo con permiso.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { dailyVisitors, pageViews, visitorHashes } from '../../server/db/schema'
import { dayIn, deviceKind, referrerKind } from '../../server/metrics/classify'
import type { StoredNote } from '../../src/features/contenidos/types'
import { startTestApi } from '../helpers/apiApp'

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

describe('clasificación', () => {
  it('de dónde llega', () => {
    expect(referrerKind('', 'diario.example')).toBe('directo')
    expect(referrerKind('https://www.google.com.uy/', 'diario.example')).toBe('buscadores')
    expect(referrerKind('https://l.facebook.com/l.php?u=x', 'diario.example')).toBe('redes')
    expect(referrerKind('https://t.co/abc', 'diario.example')).toBe('redes')
    expect(referrerKind('https://diario.example/economia', 'diario.example')).toBe('interno')
    expect(referrerKind('https://otro.example/', 'diario.example')).toBe('otros')
    expect(referrerKind('no es una url', 'diario.example')).toBe('directo')
  })

  it('dispositivo y día del medio', () => {
    expect(deviceKind(IPHONE)).toBe('celular')
    expect(deviceKind('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)')).toBe('tablet')
    expect(deviceKind(CHROME)).toBe('escritorio')
    expect(dayIn('America/Montevideo', new Date('2026-10-27T02:00:00Z'))).toBe('2026-10-26')
  })
})

describe('API: métricas', () => {
  let t: Awaited<ReturnType<typeof startTestApi>>
  let owner = ''
  let redactor = ''
  let note: StoredNote
  beforeAll(async () => {
    t = await startTestApi()
    owner = await t.ownerSession()
    redactor = await t.sessionFor(owner, 'usr-martin-ocampo', 'martin.ocampo@demo.example')
    note = ((await t.req('GET', '/api/notes', { cookie: owner })).json() as { notes: StoredNote[] }).notes[0]
  }, 60_000)
  afterAll(async () => t?.close())

  const hit = (body: unknown, headers: Record<string, string> = {}) =>
    t.app.inject({ method: 'POST', url: '/api/public/hit', payload: JSON.stringify(body), headers: { 'content-type': 'text/plain;charset=UTF-8', origin: 'http://localhost:5175', 'user-agent': CHROME, 'x-forwarded-for': '203.0.113.10', ...headers } })

  it('cuenta las páginas vistas por día, origen y dispositivo; no los robots ni las precargas', async () => {
    expect((await hit({ kind: 'nota', refId: note.id, referrer: 'https://www.google.com/' })).statusCode).toBe(204)
    await hit({ kind: 'nota', refId: note.id, referrer: 'http://localhost:5175/' })
    await hit({ kind: 'nota', refId: note.id, referrer: '' }, { 'user-agent': IPHONE, 'x-forwarded-for': '203.0.113.11' })
    await hit({ kind: 'portada', refId: '' })
    await hit({ kind: 'nota', refId: note.id }, { 'user-agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)' })
    await hit({ kind: 'nota', refId: note.id }, { 'sec-purpose': 'prefetch' })
    await hit({ kind: 'cualquiera', refId: '<script>' })
    const rows = await t.db.select().from(pageViews)
    const sum = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).reduce((a, r) => a + r.views, 0)
    expect(sum((r) => r.kind === 'nota')).toBe(3)
    expect(sum((r) => r.kind === 'nota' && r.referrer === 'buscadores')).toBe(1)
    expect(sum((r) => r.kind === 'nota' && r.referrer === 'interno')).toBe(1)
    expect(sum((r) => r.device === 'celular')).toBe(1)
    expect(sum((r) => r.kind === 'otra' && r.refId === '')).toBe(1)
    // Dos visitantes distintos (dirección y navegador); de la huella no se guarda nada más.
    const [v] = await t.db.select().from(dailyVisitors)
    expect(v.visitors).toBe(2)
    const hashes = await t.db.select().from(visitorHashes)
    expect(hashes.every((h) => /^[a-f0-9]{32}$/.test(h.hash) && !h.hash.includes('203'))).toBe(true)
  })

  it('el resumen y las vistas por nota, solo con permiso', async () => {
    expect((await t.req('GET', '/api/metrics')).statusCode).toBe(401)
    expect((await t.req('GET', '/api/metrics', { cookie: redactor })).statusCode).toBe(403)
    const r = await t.req('GET', '/api/metrics?dias=7', { cookie: owner })
    expect(r.statusCode).toBe(200)
    const s = r.json()
    expect(s.byDay).toHaveLength(7)
    expect(s.totals).toEqual({ views: 5, visitors: 2, entries: 4 })
    expect(s.topNotes).toEqual([{ noteId: note.id, views: 3 }])
    expect(s.topSections[0]).toEqual({ categoryId: note.categoryId, views: 3 })
    expect((await t.req('GET', '/api/metrics/notes', { cookie: owner })).json().views).toEqual({ [note.id]: 3 })
  })
})
