// Promo de una nota (ADR 0014): enlaces de YouTube, datos seguros y prioridad al mostrar.
import { describe, expect, it } from 'vitest'
import { formatClock, normalizePromo, parseClock, promoTitleStyle, parseVideoUrl, parseYouTube, promoErrors, promoView, segmentEnd, youTubeLoopSrc, youTubePlayerInfo, youTubePlayingFromMessage } from '../../src/features/contenidos/promo'
import { displayCopete, displayKicker, displayMedia, displayTitle, displayTitleStyle, hasMedia, type ResolvedItem } from '../../src/features/portada/selectors'
import type { Note } from '../../src/features/contenidos/types'

describe('enlaces de YouTube', () => {
  it('acepta los formatos habituales y el id solo', () => {
    for (const url of [
      'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
      'youtube.com/watch?v=aqz-KE-bpKQ&list=PL123',
      'https://youtu.be/aqz-KE-bpKQ',
      'https://m.youtube.com/watch?v=aqz-KE-bpKQ',
      'https://www.youtube.com/shorts/aqz-KE-bpKQ',
      'https://www.youtube.com/embed/aqz-KE-bpKQ',
      'https://www.youtube.com/live/aqz-KE-bpKQ',
      'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ',
      'aqz-KE-bpKQ',
    ])
      expect(parseYouTube(url)?.id, url).toBe('aqz-KE-bpKQ')
  })
  it('lee el segundo de inicio', () => {
    expect(parseYouTube('https://youtu.be/aqz-KE-bpKQ?t=30')).toEqual({ id: 'aqz-KE-bpKQ', start: 30 })
    expect(parseYouTube('https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=1m5s')).toEqual({ id: 'aqz-KE-bpKQ', start: 65 })
  })
  it('rechaza lo que no es un video de YouTube', () => {
    for (const bad of ['https://vimeo.com/123', 'https://evil.com/watch?v=aqz-KE-bpKQ', 'https://youtu.be/corto', 'javascript:alert(1)', '<iframe src=x>', 'https://www.youtube.com/watch?v=aqz-KE-bpKQ"><script>', ''])
      expect(parseYouTube(bad), bad).toBeNull()
  })
  it('el reproductor va en loop, sin sonido, sin controles y desde youtube-nocookie', () => {
    const src = new URL(youTubeLoopSrc({ provider: 'youtube', id: 'aqz-KE-bpKQ', start: 30, length: 0 }))
    expect(src.origin + src.pathname).toBe('https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ')
    expect(Object.fromEntries(src.searchParams)).toMatchObject({ autoplay: '1', mute: '1', loop: '1', playlist: 'aqz-KE-bpKQ', controls: '0', playsinline: '1', start: '30' })
  })
})

describe('clip propio por URL directa', () => {
  it('acepta una URL https a un archivo .mp4/.webm (con parámetros, como URLs firmadas)', () => {
    expect(parseVideoUrl('https://cdn.ejemplo.com/video.mp4')).toBe('https://cdn.ejemplo.com/video.mp4')
    expect(parseVideoUrl('  https://cdn.ejemplo.com/a/b.webm  ')).toBe('https://cdn.ejemplo.com/a/b.webm')
    expect(parseVideoUrl('https://cdn.ejemplo.com/video.MP4?token=abc')).toBe('https://cdn.ejemplo.com/video.MP4?token=abc')
  })
  it('rechaza lo que no es una dirección de video segura', () => {
    for (const bad of ['http://cdn.ejemplo.com/video.mp4', 'https://cdn.ejemplo.com/video.mov', 'https://cdn.ejemplo.com/video', 'https://youtu.be/aqz-KE-bpKQ', 'javascript:alert(1)', '/local/video.mp4', 'video.mp4', ''])
      expect(parseVideoUrl(bad), bad).toBeNull()
  })
  it('se guarda como clip y excluye al video de YouTube', () => {
    expect(normalizePromo({ clip: 'https://cdn.ejemplo.com/video.mp4', title: 'T' })).toEqual({ title: 'T', clip: 'https://cdn.ejemplo.com/video.mp4' })
    expect(normalizePromo({ clip: 'https://cdn.ejemplo.com/video.mp4', video: { provider: 'youtube', id: 'aqz-KE-bpKQ' } })).toEqual({ clip: 'https://cdn.ejemplo.com/video.mp4' })
    expect(normalizePromo({ clip: 'javascript:alert(1)', title: 'T' })).toEqual({ title: 'T' })
  })
  it('al mostrar, el clip (incluida la URL) tiene prioridad sobre el video', () => {
    expect(promoView(note({ clip: 'https://cdn.ejemplo.com/video.mp4', video: { provider: 'youtube', id: 'aqz-KE-bpKQ' } }))).toMatchObject({ clip: 'https://cdn.ejemplo.com/video.mp4', video: undefined })
  })
})

describe('promo guardada', () => {
  it('normaliza: solo campos conocidos y valores seguros; vacía = sin promo', () => {
    expect(normalizePromo({ title: 'Llamador', extra: 'x', image: 'javascript:alert(1)', imageAlt: 'sin imagen', video: { provider: 'youtube', id: 'mal' } })).toEqual({ title: 'Llamador' })
    expect(normalizePromo({ video: { provider: 'youtube', id: 'aqz-KE-bpKQ', start: 30 }, image: 'https://ejemplo.com/a.jpg', imageAlt: 'Alt' })).toEqual({ video: { provider: 'youtube', id: 'aqz-KE-bpKQ', start: 30 }, image: 'https://ejemplo.com/a.jpg', imageAlt: 'Alt' })
    expect(normalizePromo({ video: { provider: 'vimeo', id: 'aqz-KE-bpKQ' } })).toBeUndefined()
    expect(normalizePromo({})).toBeUndefined()
    expect(normalizePromo('x')).toBeUndefined()
  })
  it('valida largos', () => {
    expect(promoErrors({ title: 'x'.repeat(161) }).promoTitle).toMatch(/160/)
    expect(promoErrors({ title: 'ok' })).toEqual({})
  })
})

const note = (promo?: Note['promo']): Note =>
  ({ id: 'n', volanta: 'V', title: 'Título nota', copete: 'Bajada nota', image: 'https://img/nota.jpg', imageAlt: 'Alt nota', section: 'Ciencia', promo }) as unknown as Note
const item = (n: Note, extra = {}): ResolvedItem => ({ note: n, item: { noteId: n.id, ...extra } }) as ResolvedItem

describe('qué se muestra agrupada', () => {
  it('sin promo, la nota', () => {
    expect(promoView(note())).toMatchObject({ title: 'Título nota', copete: 'Bajada nota', image: 'https://img/nota.jpg', imageAlt: 'Alt nota' })
  })
  it('con promo, lo de la promo (y lo vacío, de la nota)', () => {
    const v = promoView(note({ title: 'Llamador', image: 'https://img/promo.jpg' }))
    expect(v).toMatchObject({ title: 'Llamador', copete: 'Bajada nota', image: 'https://img/promo.jpg', imageAlt: '' })
  })
  it('en Portada: Título/Copete Portada > promo > nota; volanta de la promo o sección', () => {
    const n = note({ title: 'Llamador', copete: 'Bajada promo', volanta: 'EXCLUSIVO', video: { provider: 'youtube', id: 'aqz-KE-bpKQ' } })
    expect(displayTitle(item(n))).toBe('Llamador')
    expect(displayTitle(item(n, { tituloPortada: 'Propio del bloque' }))).toBe('Propio del bloque')
    expect(displayCopete(item(n))).toBe('Bajada promo')
    expect(displayKicker(item(n))).toBe('EXCLUSIVO')
    expect(displayKicker(item(note()))).toBe('Ciencia')
    expect(displayMedia(item(n)).video?.id).toBe('aqz-KE-bpKQ')
    expect(hasMedia(item({ ...note({ video: { provider: 'youtube', id: 'aqz-KE-bpKQ' } }), image: '' }))).toBe(true)
  })
})

describe('solo el video (sin textos de YouTube)', () => {
  it('lee el estado del reproductor de sus mensajes', () => {
    expect(youTubePlayingFromMessage(JSON.stringify({ event: 'onStateChange', info: 1 }))).toBe(true)
    expect(youTubePlayingFromMessage(JSON.stringify({ event: 'infoDelivery', info: { playerState: 1, currentTime: 3 } }))).toBe(true)
    expect(youTubePlayingFromMessage(JSON.stringify({ event: 'infoDelivery', info: { playerState: 3 } }))).toBe(false)
    expect(youTubePlayingFromMessage({ event: 'onStateChange', info: 2 })).toBe(false)
  })
  it('ignora lo que no es un estado', () => {
    for (const m of ['no es json', JSON.stringify({ event: 'onReady' }), JSON.stringify({ event: 'infoDelivery', info: { currentTime: 1 } }), JSON.stringify({ event: 'onStateChange', info: '1' }), null, 42, 'x'.repeat(30000)])
      expect(youTubePlayingFromMessage(m)).toBeNull()
  })
  it('el reproductor no muestra anotaciones ni pantalla completa y avisa su estado al origen del panel', () => {
    const src = new URL(youTubeLoopSrc({ provider: 'youtube', id: 'aqz-KE-bpKQ' }, 'http://localhost:5173'))
    expect(Object.fromEntries(src.searchParams)).toMatchObject({ iv_load_policy: '3', fs: '0', enablejsapi: '1', origin: 'http://localhost:5173' })
    expect(new URL(youTubeLoopSrc({ provider: 'youtube', id: 'aqz-KE-bpKQ' }, 'javascript:alert(1)')).searchParams.has('origin')).toBe(false)
  })
})

describe('tramo del loop', () => {
  it('con tramo, el reproductor se detiene al final del tramo y no usa el loop de YouTube (que vuelve al segundo 0)', () => {
    const src = new URL(youTubeLoopSrc({ provider: 'youtube', id: 'aqz-KE-bpKQ', start: 40, length: 30 }))
    expect(src.searchParams.get('start')).toBe('40')
    expect(src.searchParams.get('end')).toBe('70')
    expect(src.searchParams.has('loop')).toBe(false)
    expect(src.searchParams.has('playlist')).toBe(false)
    expect(segmentEnd({ provider: 'youtube', id: 'aqz-KE-bpKQ', length: 30 })).toBe(30)
    // Sin tramo guardado (promos de antes): 30 s. Con 0: el video entero, con el loop de YouTube.
    expect(segmentEnd({ provider: 'youtube', id: 'aqz-KE-bpKQ', start: 10 })).toBe(40)
    expect(segmentEnd({ provider: 'youtube', id: 'aqz-KE-bpKQ', length: 0 })).toBeUndefined()
    expect(new URL(youTubeLoopSrc({ provider: 'youtube', id: 'aqz-KE-bpKQ' })).searchParams.get('end')).toBe('30')
  })
  it('guarda solo tramos válidos', () => {
    const v = (length: unknown) => normalizePromo({ video: { provider: 'youtube', id: 'aqz-KE-bpKQ', length } })?.video
    expect(v(30)).toEqual({ provider: 'youtube', id: 'aqz-KE-bpKQ', length: 30 })
    expect(v(0)).toEqual({ provider: 'youtube', id: 'aqz-KE-bpKQ', length: 0 })
    for (const bad of [2, 121, 12.5, '30', -5]) expect(v(bad), String(bad)).toEqual({ provider: 'youtube', id: 'aqz-KE-bpKQ' })
  })
  it('lee el segundo actual de los mensajes del reproductor', () => {
    expect(youTubePlayerInfo(JSON.stringify({ event: 'infoDelivery', info: { currentTime: 29.8 } }))).toEqual({ time: 29.8 })
    expect(youTubePlayerInfo(JSON.stringify({ event: 'infoDelivery', info: { currentTime: 'x', playerState: 0 } }))).toEqual({ state: 0 })
    expect(youTubePlayerInfo(JSON.stringify({ event: 'onReady' }))).toBeNull()
  })
})

describe('línea de tiempo del tramo', () => {
  it('muestra y lee tiempos como reloj', () => {
    expect([0, 5, 65, 600, 3725].map(formatClock)).toEqual(['0:00', '0:05', '1:05', '10:00', '1:02:05'])
    expect(['1:05', '65', '0:00', '1:02:05', ' 2:30 '].map(parseClock)).toEqual([65, 65, 0, 3725, 150])
    for (const bad of ['', 'abc', '1:75', '1:-5', '1.5', '1:2:3:4', '99999:00']) expect(parseClock(bad), bad).toBeNull()
  })
  it('lee la duración que avisa el reproductor (y descarta valores raros)', () => {
    expect(youTubePlayerInfo(JSON.stringify({ event: 'infoDelivery', info: { duration: 300.5 } }))).toEqual({ duration: 300.5 })
    expect(youTubePlayerInfo(JSON.stringify({ event: 'infoDelivery', info: { duration: 0 } }))).toBeNull()
    expect(youTubePlayerInfo(JSON.stringify({ event: 'infoDelivery', info: { duration: 'largo' } }))).toBeNull()
  })
})

describe('tamaño del título de la promo', () => {
  it('guarda solo los tamaños conocidos', () => {
    expect(normalizePromo({ titleSize: 'grande' })).toEqual({ titleSize: 'grande' })
    expect(normalizePromo({ title: 'T', titleSize: 'gigante' })).toEqual({ title: 'T' })
    expect(normalizePromo({ titleSize: 'toString' })).toBeUndefined()
  })

  it('usa la escala de General y, sin tamaño, el del bloque', () => {
    expect(promoTitleStyle('muy-grande')).toEqual({ fontSize: 'var(--site-h1, 2rem)' })
    expect(promoTitleStyle(undefined)).toEqual({})
    expect(promoView({ volanta: '', title: 'N', copete: '', image: '', imageAlt: '', promo: { titleSize: 'chico' } }).titleSize).toBe('chico')
  })
})

describe('tamaño del título por lugar', () => {
  it('el del lugar gana sobre el de la promo; sin ninguno, el del bloque', () => {
    expect(displayTitleStyle(item(note({ titleSize: 'chico' }), { titleSize: 'muy-grande' }))).toEqual({ fontSize: 'var(--site-h1, 2rem)' })
    expect(displayTitleStyle(item(note({ titleSize: 'chico' })))).toEqual({ fontSize: 'var(--site-font-size, 1rem)' })
    expect(displayTitleStyle(item(note()))).toEqual({})
    // Un valor alterado en el lugar se ignora.
    expect(displayTitleStyle(item(note({ titleSize: 'grande' }), { titleSize: 'gigante' }))).toEqual({ fontSize: 'var(--site-h2, 1.5rem)' })
  })
})
