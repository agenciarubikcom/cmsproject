// API local, etapa 3 (ADR 0023): biblioteca de archivos con contenido en disco (carpeta temporal) y
// datos en PostgreSQL (PGlite). El servidor verifica cada archivo y controla los permisos.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { inspectUpload, svgProblem } from '../../server/media/inspect'
import { placeholderImage } from '../../src/lib/placeholder'
import type { MediaAsset } from '../../src/features/archivos/types'
import { startTestApi } from '../helpers/apiApp'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

describe('verificación de archivos (sin DOM)', () => {
  it('reconoce por la firma, no por lo que dice el navegador', () => {
    expect(inspectUpload(PNG)).toMatchObject({ ok: true, format: 'png', kind: 'image', mime: 'image/png', bytes: PNG.length })
    expect(inspectUpload(Buffer.from('no soy una imagen')).ok).toBe(false)
    expect(inspectUpload(Buffer.alloc(0)).ok).toBe(false)
  })

  it('SVG: acepta los del panel y rechaza código, eventos y recursos externos', () => {
    const demo = decodeURIComponent(placeholderImage('Ciudad', 3).split(',')[1])
    expect(svgProblem(demo)).toBeNull()
    expect(svgProblem('<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/png;base64,iVBORw0KGgo="/></svg>')).toBeNull()
    expect(svgProblem('<svg><script>alert(1)</script></svg>')).toMatch(/no permitido/)
    expect(svgProblem('<svg><svg:script>x</svg:script></svg>')).toMatch(/no permitido/)
    expect(svgProblem('<svg><animateMotion/></svg>')).toMatch(/no permitido/)
    expect(svgProblem('<svg onload="x()"></svg>')).toMatch(/evento/)
    expect(svgProblem('<svg><image href="https://otro.example/a.png"/></svg>')).toMatch(/externos/)
    expect(svgProblem('<svg><style>rect{fill:url(https://x.example/a)}</style></svg>')).toMatch(/externos/)
    expect(svgProblem('<!DOCTYPE svg [<!ENTITY a "b">]><svg></svg>')).toMatch(/DOCTYPE/)
  })
})

describe('API: archivos', () => {
  let t: Awaited<ReturnType<typeof startTestApi>>
  let owner = ''
  let colaborador = '' // Diego Saravia: sin permisos de archivos
  beforeAll(async () => {
    t = await startTestApi()
    owner = await t.ownerSession()
    colaborador = await t.sessionFor(owner, 'usr-diego-saravia', 'diego.saravia@demo.example')
  }, 60_000)
  afterAll(async () => t?.close())

  const list = async () => (await t.req('GET', '/api/media', { cookie: owner })).json() as { assets: MediaAsset[]; versions: Record<string, number>; fileIds: string[] }
  const meta = (id: string, format = 'png'): Partial<MediaAsset> => ({ id, format: format as MediaAsset['format'], name: 'Foto de prueba', bytes: 1, width: 1, height: 1, alt: '', credit: '', tags: [] })

  it('sin sesión no se ven; la primera vez carga las ilustraciones de ejemplo, servidas con sandbox', async () => {
    expect((await t.req('GET', '/api/media')).statusCode).toBe(401)
    const { assets } = await list()
    expect(assets.length).toBe(10)
    const file = await t.req('GET', `/api/media/${assets[0].id}/file`, { cookie: owner })
    expect(file.statusCode).toBe(200)
    expect(file.headers['content-type']).toBe('image/svg+xml')
    expect(file.headers['content-security-policy']).toMatch(/sandbox/)
    expect(file.headers['cache-control']).toMatch(/private/)
    expect((await t.req('GET', `/api/media/${assets[0].id}/file`)).statusCode).toBe(401)
  })

  it('sube: contenido verificado y datos con lo que verificó el servidor', async () => {
    const put = await t.req('PUT', '/api/media/med-prueba-1/file', { cookie: owner, binary: PNG })
    expect(put.json()).toMatchObject({ ok: true, format: 'png' })
    // El navegador dice otro peso y otra huella: valen los del servidor.
    const patch = await t.req('PATCH', '/api/media', { cookie: owner, body: { upserts: [{ item: { ...meta('med-prueba-1'), bytes: 999, sha256: 'f'.repeat(64) }, baseVersion: null }], deletes: [] } })
    expect(patch.statusCode).toBe(200)
    const saved = (await list()).assets.find((a) => a.id === 'med-prueba-1')!
    expect(saved.bytes).toBe(PNG.length)
    expect(saved.sha256).not.toBe('f'.repeat(64))
    // El contenido de un archivo con datos no se reemplaza.
    expect((await t.req('PUT', '/api/media/med-prueba-1/file', { cookie: owner, binary: PNG })).statusCode).toBe(409)
  })

  it('rechaza datos sin contenido, con otro formato, o que cambian lo que describe al archivo', async () => {
    expect((await t.req('PATCH', '/api/media', { cookie: owner, body: { upserts: [{ item: meta('med-sin-archivo'), baseVersion: null }], deletes: [] } })).statusCode).toBe(422)
    await t.req('PUT', '/api/media/med-prueba-2/file', { cookie: owner, binary: PNG })
    expect((await t.req('PATCH', '/api/media', { cookie: owner, body: { upserts: [{ item: meta('med-prueba-2', 'jpeg'), baseVersion: null }], deletes: [] } })).json().error).toMatch(/formato/)
    expect((await t.req('PUT', '/api/media/med-falso/file', { cookie: owner, binary: Buffer.from('<svg onload="x()"></svg>') })).statusCode).toBe(422)

    const { assets, versions } = await list()
    const a = assets.find((x) => x.id === 'med-prueba-1')!
    expect((await t.req('PATCH', '/api/media', { cookie: owner, body: { upserts: [{ item: { ...a, width: 4000 }, baseVersion: versions[a.id] }], deletes: [] } })).statusCode).toBe(422)
    const ok = await t.req('PATCH', '/api/media', { cookie: owner, body: { upserts: [{ item: { ...a, alt: 'Una foto', credit: 'Agencia' }, baseVersion: versions[a.id] }], deletes: [] } })
    expect(ok.statusCode).toBe(200)
    // Versión vieja: conflicto.
    expect((await t.req('PATCH', '/api/media', { cookie: owner, body: { upserts: [{ item: { ...a, alt: 'Otra' }, baseVersion: versions[a.id] }], deletes: [] } })).statusCode).toBe(409)
  })

  it('permisos en el servidor y borrar quita también el contenido', async () => {
    expect((await t.req('PUT', '/api/media/med-colab/file', { cookie: colaborador, binary: PNG })).statusCode).toBe(403)
    const { versions } = await list()
    expect((await t.req('PATCH', '/api/media', { cookie: colaborador, body: { upserts: [], deletes: [{ id: 'med-prueba-1', baseVersion: versions['med-prueba-1'] }] } })).statusCode).toBe(403)
    expect((await t.req('PATCH', '/api/media', { cookie: owner, body: { upserts: [], deletes: [{ id: 'med-prueba-1', baseVersion: versions['med-prueba-1'] }] } })).statusCode).toBe(200)
    expect((await t.req('GET', '/api/media/med-prueba-1/file', { cookie: owner })).statusCode).toBe(404)
    expect((await list()).assets.some((a) => a.id === 'med-prueba-1')).toBe(false)
  })
})
