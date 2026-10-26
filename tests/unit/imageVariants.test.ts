// Tamaños de las fotos (ADR 0036): la API genera versiones más chicas en WebP la primera vez que se piden,
// las guarda y las borra con el archivo; el navegador recibe un `srcset` para elegir.
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { MediaAsset } from '../../src/features/archivos/types'
import { imageSrcSet, variantWidth } from '../../src/lib/imageSizes'
import { defaultTenant } from '../../server/users/repo'
import { startTestApi } from '../helpers/apiApp'

describe('srcset', () => {
  it('los anchos menores que el original y el original; sin ancho conocido, todos; nada para SVG', () => {
    expect(variantWidth('500')).toBe(640)
    expect(variantWidth(5000)).toBe(1920)
    expect(variantWidth('x')).toBeNull()
    const s = imageSrcSet('/api/public/media/m1/file', 'jpeg', 1000)!
    expect(s.srcSet).toBe('/api/public/media/m1/file?w=320 320w, /api/public/media/m1/file?w=640 640w, /api/public/media/m1/file?w=960 960w, /api/public/media/m1/file?w=1280 1000w')
    expect(s.src).toBe('/api/public/media/m1/file?w=1280')
    expect(imageSrcSet('/x', 'svg', 1000)).toBeNull()
    expect(imageSrcSet('/x', 'png', 0)?.srcSet).toContain('/x?w=1920 1920w')
  })
})

describe('API: versiones de las fotos', () => {
  let t: Awaited<ReturnType<typeof startTestApi>>
  let owner = ''
  const tenant = defaultTenant().id
  beforeAll(async () => {
    t = await startTestApi()
    owner = await t.ownerSession()
    await t.req('GET', '/api/media', { cookie: owner })
  }, 60_000)
  afterAll(async () => t?.close())

  const meta = (id: string, format: string, width: number, height: number): Partial<MediaAsset> => ({ id, format: format as MediaAsset['format'], name: 'Foto', bytes: 1, width, height, alt: '', credit: '', tags: [] })

  it('una foto grande se sirve achicada en WebP; se guarda y se borra con el archivo', async () => {
    const photo = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: { r: 200, g: 60, b: 40 } } }).jpeg({ quality: 95 }).toBuffer()
    expect((await t.req('PUT', '/api/media/med-foto/file', { cookie: owner, binary: photo })).statusCode).toBe(200)
    expect((await t.req('PATCH', '/api/media', { cookie: owner, body: { upserts: [{ item: meta('med-foto', 'jpeg', 2400, 1200), baseVersion: null }], deletes: [] } })).statusCode).toBe(200)

    const original = await t.req('GET', '/api/media/med-foto/file', { cookie: owner })
    expect(original.headers['content-type']).toBe('image/jpeg')
    const small = await t.req('GET', '/api/media/med-foto/file?w=600', { cookie: owner })
    expect(small.headers['content-type']).toBe('image/webp')
    expect((await sharp(small.rawPayload).metadata()).width).toBe(640)
    expect(small.rawPayload.length).toBeLessThan(original.rawPayload.length)
    // El sitio público, igual (y sin sesión).
    const pub = await t.req('GET', '/api/public/media/med-foto/file?w=320')
    expect(pub.headers['content-type']).toBe('image/webp')
    expect((await sharp(pub.rawPayload).metadata()).width).toBe(320)
    // Nunca más ancha que el original.
    expect((await sharp((await t.req('GET', '/api/public/media/med-foto/file?w=5000')).rawPayload).metadata()).width).toBe(1920)
    const dir = join(t.mediaDir, tenant, '_v')
    expect(readdirSync(dir).sort()).toEqual(['med-foto-1920.webp', 'med-foto-320.webp', 'med-foto-640.webp'])

    const versions = (await t.req('GET', '/api/media', { cookie: owner })).json().versions as Record<string, number>
    expect((await t.req('PATCH', '/api/media', { cookie: owner, body: { upserts: [], deletes: [{ id: 'med-foto', baseVersion: versions['med-foto'] }] } })).statusCode).toBe(200)
    expect(existsSync(join(dir, 'med-foto-640.webp'))).toBe(false)
  })

  it('los SVG se sirven como se subieron, aunque se pida un ancho', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>')
    await t.req('PUT', '/api/media/med-svg/file', { cookie: owner, binary: svg })
    await t.req('PATCH', '/api/media', { cookie: owner, body: { upserts: [{ item: meta('med-svg', 'svg', 10, 10), baseVersion: null }], deletes: [] } })
    expect((await t.req('GET', '/api/media/med-svg/file?w=320', { cookie: owner })).headers['content-type']).toBe('image/svg+xml')
  })
})
