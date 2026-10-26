// Imágenes data URI de las notas → biblioteca (ADR 0027): se verifican como una subida, la nota guarda
// solo `media:<id>`, la misma imagen queda una vez, la versión de la nota sube y es idempotente.
import { and, eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { decodeDataImage, moveLegacyImages } from '../../server/media/legacy'
import { MediaFiles } from '../../server/media/repo'
import { notes } from '../../server/db/schema'
import { defaultTenant } from '../../server/users/repo'
import type { StoredNote } from '../../src/features/contenidos/types'
import { placeholderImage } from '../../src/lib/placeholder'
import { startTestApi } from '../helpers/apiApp'

const PNG_URI = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

describe('imágenes guardadas dentro de las notas', () => {
  let t: Awaited<ReturnType<typeof startTestApi>>
  let owner = ''
  const tenant = defaultTenant().id
  // Levanta una API de prueba completa: con todas las pruebas en paralelo puede pasar de los 10 s por defecto.
  beforeAll(async () => {
    t = await startTestApi()
    owner = await t.ownerSession()
  }, 60_000)
  afterAll(() => t.close())

  it('lee data URI en base64 y en texto (los SVG de ejemplo); lo demás no', () => {
    expect(decodeDataImage(PNG_URI)?.subarray(1, 4).toString()).toBe('PNG')
    expect(decodeDataImage(placeholderImage('Ciudad', 1))?.toString()).toMatch(/<svg/)
    expect(decodeDataImage('media:med-1')).toBeNull()
    expect(decodeDataImage('https://x.example/a.png')).toBeNull()
  })

  it('las pasa a Archivos y la nota guarda solo la referencia', async () => {
    const list = (await t.req('GET', '/api/notes', { cookie: owner })).json() as { notes: StoredNote[]; versions: Record<string, number> }
    const [a, b, c] = list.notes
    const put = (n: StoredNote) => t.db.update(notes).set({ data: n }).where(and(eq(notes.tenantId, tenant), eq(notes.id, n.id)))
    await put({ ...a, image: PNG_URI })
    await put({ ...b, image: PNG_URI, promo: { ...b.promo, image: PNG_URI } })
    await put({ ...c, image: 'data:image/png;base64,bm8gc295IHVuYSBpbWFnZW4=' })

    const files = new MediaFiles(t.mediaDir)
    const preview = await moveLegacyImages(t.db, files, tenant, { dryRun: true })
    expect((await t.req('GET', '/api/notes', { cookie: owner })).json().notes.find((n: StoredNote) => n.id === a.id).image).toBe(PNG_URI)

    const report = await moveLegacyImages(t.db, files, tenant)
    expect(report.moved.length).toBe(preview.moved.length)
    expect(report.skipped).toContainEqual(expect.objectContaining({ note: c.slug, field: 'imagen principal' }))
    const after = (await t.req('GET', '/api/notes', { cookie: owner })).json() as { notes: StoredNote[]; versions: Record<string, number> }
    const get = (id: string) => after.notes.find((n) => n.id === id)!
    expect(get(a.id).image).toMatch(/^media:med-/)
    // La misma imagen en tres lugares: un solo archivo.
    expect(get(b.id).image).toBe(get(a.id).image)
    expect(get(b.id).promo?.image).toBe(get(a.id).image)
    expect(get(c.id).image).toMatch(/^data:/)
    expect(after.versions[a.id]).toBe(list.versions[a.id] + 1)

    const id = get(a.id).image.slice('media:'.length)
    const file = await t.req('GET', `/api/media/${id}/file`, { cookie: owner })
    expect(file.statusCode).toBe(200)
    expect(file.headers['content-type']).toBe('image/png')
    const media = (await t.req('GET', '/api/media', { cookie: owner })).json() as { assets: { id: string; name: string }[] }
    expect(media.assets.find((x) => x.id === id)?.name).toBe(a.title.slice(0, 120))

    // Idempotente.
    expect((await moveLegacyImages(t.db, files, tenant)).moved).toEqual([])
  })
})
