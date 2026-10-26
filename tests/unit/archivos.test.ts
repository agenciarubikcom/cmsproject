// Biblioteca de archivos (ADR 0016): referencias, datos guardados, firmas de video, búsqueda, reglas de
// cada lugar y usos.
import { describe, expect, it } from 'vitest'
import { acceptProblem, cleanTags, filterAssets, formatBytes, nameFromFile, normalizeLibrary, sniffVideo, validateAssetMeta } from '../../src/features/archivos/model'
import type { MediaAsset } from '../../src/features/archivos/types'
import { collectMediaUsage, mediaIdsIn } from '../../src/features/archivos/usage'
import { normalizePromo, promoView } from '../../src/features/contenidos/promo'
import { isSafeImageSource, sanitizeStoredImage } from '../../src/lib/imageSafety'
import { isMediaRef, mediaIdOf, mediaRef } from '../../src/lib/mediaRef'

const NOW = '2026-10-14T12:00:00.000Z'
const asset = (over: Partial<MediaAsset>): MediaAsset => ({
  id: 'med-1',
  kind: 'image',
  format: 'jpeg',
  mime: 'image/jpeg',
  name: 'Foto',
  bytes: 200_000,
  width: 1200,
  height: 800,
  alt: '',
  credit: '',
  tags: [],
  sha256: 'a'.repeat(64),
  origin: 'subida',
  createdAt: NOW,
  updatedAt: NOW,
  ...over,
})

describe('referencias a la biblioteca', () => {
  it('media:<id> con un id seguro', () => {
    expect(mediaRef('med-abc_1')).toBe('media:med-abc_1')
    expect(mediaIdOf('media:med-abc_1')).toBe('med-abc_1')
    for (const bad of ['media:', 'media:../x', 'media:<script>', 'MEDIA:abc', 'https://x.com/a.jpg', 42, null]) expect(isMediaRef(bad), String(bad)).toBe(false)
    expect(() => mediaRef('../x')).toThrow()
  })
  it('las imágenes guardadas aceptan referencias (y siguen rechazando lo peligroso)', () => {
    expect(isSafeImageSource('media:med-1')).toBe(true)
    expect(sanitizeStoredImage('media:med-1')).toBe('media:med-1')
    expect(isSafeImageSource('media:javascript:alert(1)')).toBe(false)
    expect(isSafeImageSource('javascript:alert(1)')).toBe(false)
  })
})

describe('datos guardados', () => {
  it('normaliza: tipo según el formato, MIME verificado, campos recortados, sin duplicados ni basura', () => {
    const lib = normalizeLibrary(
      {
        assets: [
          { id: 'a', format: 'webm', kind: 'image', mime: 'text/html', name: 'Clip', duration: 12.5, tags: ['  uno ', 'UNO', 'dos', 3], extra: 'x' },
          { id: 'a', format: 'png' },
          { id: '../b', format: 'png' },
          { id: 'c', format: 'exe' },
          'basura',
        ],
      },
      NOW,
    )
    expect(lib?.assets).toHaveLength(1)
    expect(lib?.assets[0]).toMatchObject({ id: 'a', kind: 'video', mime: 'video/webm', duration: 12.5, tags: ['uno', 'dos'], origin: 'subida' })
    expect(normalizeLibrary({}, NOW)).toBeNull()
  })
  it('valida los datos editables', () => {
    expect(validateAssetMeta({ name: ' ', alt: '', credit: '', tags: [] }).name).toBeTruthy()
    expect(validateAssetMeta({ name: 'ok', alt: 'x'.repeat(151), credit: '', tags: [] }).alt).toMatch(/150/)
    expect(cleanTags(Array.from({ length: 15 }, (_, i) => `t${i}`))).toHaveLength(10)
  })
})

describe('archivos subidos', () => {
  it('reconoce video por la firma, no por el nombre', () => {
    const mp4 = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d])
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f])
    expect(sniffVideo(mp4)).toBe('mp4')
    expect(sniffVideo(webm)).toBe('webm')
    expect(sniffVideo(new TextEncoder().encode('esto no es un video'))).toBeNull()
  })
  it('nombre a partir del archivo; pesos legibles', () => {
    expect(nameFromFile('foto_del-acto.final.JPG')).toBe('foto del acto.final')
    expect(formatBytes(900)).toBe('900 B')
    expect(formatBytes(340_000)).toBe('340 KB')
    expect(formatBytes(2_100_000)).toBe('2,1 MB')
  })
})

describe('búsqueda y reglas de cada lugar', () => {
  const list = [asset({ id: 'a', name: 'Acto en la plaza', tags: ['Ciudad'] }), asset({ id: 'b', name: 'Clip', kind: 'video', format: 'webm', bytes: 3_000_000, createdAt: '2026-10-15T00:00:00Z' }), asset({ id: 'c', name: 'Logo', format: 'svg', alt: 'Escudo del club' })]
  it('busca en nombre, texto alternativo y etiquetas, sin acentos; filtra y ordena', () => {
    expect(filterAssets(list, { query: 'acto ciudad' }).map((a) => a.id)).toEqual(['a'])
    expect(filterAssets(list, { query: 'escudo' }).map((a) => a.id)).toEqual(['c'])
    expect(filterAssets(list, { kind: 'video' }).map((a) => a.id)).toEqual(['b'])
    expect(filterAssets(list, {}).map((a) => a.id)[0]).toBe('b')
    expect(filterAssets(list, { sort: 'nombre' }).map((a) => a.id)).toEqual(['a', 'b', 'c'])
  })
  it('dice por qué un archivo no sirve en un lugar', () => {
    expect(acceptProblem(list[1], { kinds: ['image'] })).toMatch(/imágenes/)
    expect(acceptProblem(list[0], { kinds: ['image'], formats: ['png', 'svg', 'ico'] })).toMatch(/JPG/)
    expect(acceptProblem(list[0], { kinds: ['image'], maxBytes: 100_000 })).toMatch(/100 KB/)
    expect(acceptProblem(list[2], { kinds: ['image'], formats: ['svg'] })).toBeNull()
  })
})

describe('usos', () => {
  it('encuentra referencias en cualquier campo y arma la lista por archivo', () => {
    const nota = { id: 'n1', image: 'media:a', promo: { clip: 'media:b', image: 'https://x.com/i.jpg' }, body: { content: [{ attrs: { src: 'media:a' } }] } }
    expect([...mediaIdsIn(nota)].sort()).toEqual(['a', 'b'])
    const uses = collectMediaUsage([
      { module: 'Contenidos', label: 'Nota 1', to: '/contenidos/n1', data: nota },
      { module: 'General', label: 'Configuración', to: '/general', data: { identity: { logo: 'media:a' } } },
    ])
    expect(uses.get('a')?.map((u) => u.module)).toEqual(['Contenidos', 'General'])
    expect(uses.get('b')).toHaveLength(1)
    expect(uses.get('z')).toBeUndefined()
  })
})

describe('clip propio en la promo', () => {
  it('se guarda solo una referencia válida y excluye al video de YouTube', () => {
    expect(normalizePromo({ clip: 'media:med-9', video: { provider: 'youtube', id: 'aqz-KE-bpKQ' } })).toEqual({ clip: 'media:med-9' })
    expect(normalizePromo({ clip: 'javascript:alert(1)', title: 'T' })).toEqual({ title: 'T' })
    expect(normalizePromo({ image: 'media:med-1' })?.image).toBe('media:med-1')
    const v = promoView({ volanta: '', title: 'T', copete: '', image: '', imageAlt: '', promo: { clip: 'media:med-9', video: { provider: 'youtube', id: 'aqz-KE-bpKQ' } } })
    expect(v.clip).toBe('media:med-9')
    expect(v.video).toBeUndefined()
  })
})
