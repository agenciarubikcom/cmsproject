import { describe, expect, it } from 'vitest'
import { createDemoContenidos } from '../../src/features/contenidos/mockData'
import { liveblogByline, liveblogEntries, liveblogEntryAnchorId, liveblogHumanDateLabel, liveblogHumanDateTime, normalizeLiveblog, noteActivityAt, publishedLiveblogEntries } from '../../src/features/contenidos/liveblog'
import { createDefaultSettings } from '../../src/features/general/defaults'
import { createDemoTaxonomy } from '../../src/features/taxonomy/demo'
import { noteMeta } from '../../src/site/seo'
import { setSiteTimeZone } from '../../src/lib/dates'

describe('liveblog guardado', () => {
  it('normaliza colores, fechas y entradas', () => {
    const liveblog = normalizeLiveblog({
      kind: 'deportivo',
      status: 'live',
      startsAt: '2026-10-31T15:00:00-03:00',
      location: 'Estadio Centenario, Montevideo',
      virtualUrl: 'https://stream.example/live',
      homeTeam: 'Peñarol',
      awayTeam: 'Nacional',
      palette: { accent: '#ff0000', soft: 'mal', text: '#112233' },
      entries: [{ id: 'u1', headline: 'Última hora', body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Texto visible' }] }] }, publishedAt: '2026-10-31T16:00:00-03:00', authorId: 'ana', status: 'published', pinToTop: true }],
    })
    expect(liveblog).toMatchObject({
      kind: 'deportivo',
      status: 'live',
      location: 'Estadio Centenario, Montevideo',
      virtualUrl: 'https://stream.example/live',
      homeTeam: 'Peñarol',
      awayTeam: 'Nacional',
      palette: { accent: '#ff0000', soft: '#fee2e2', text: '#112233' },
    })
    expect(liveblog?.entries[0]).toMatchObject({ id: 'u1', headline: 'Última hora', authorIds: ['ana'], authorId: 'ana', status: 'published', pinToTop: true })
  })

  it('ordena las entradas destacadas primero y filtra las publicadas', () => {
    const note = {
      ...createDemoContenidos().notes[0],
      contentType: 'liveblog' as const,
      liveblog: {
        kind: 'general' as const,
        status: 'live' as const,
        startsAt: '',
        endsAt: '',
        location: '',
        virtualUrl: '',
        homeTeam: '',
        awayTeam: '',
        palette: { accent: '#dc2626', soft: '#fee2e2', text: '#7f1d1d' },
        entries: [
          { id: 'a', headline: 'Borrador', body: { type: 'doc', content: [{ type: 'paragraph' }] }, publishedAt: '2026-10-31T15:10:00-03:00', updatedAt: '2026-10-31T15:10:00-03:00', authorIds: [], status: 'draft' as const, pinToTop: false },
          { id: 'b', headline: 'Publicado', body: { type: 'doc', content: [{ type: 'paragraph' }] }, publishedAt: '2026-10-31T15:20:00-03:00', updatedAt: '2026-10-31T15:20:00-03:00', authorIds: [], status: 'published' as const, pinToTop: false },
          { id: 'c', headline: 'Destacado', body: { type: 'doc', content: [{ type: 'paragraph' }] }, publishedAt: '2026-10-31T15:00:00-03:00', updatedAt: '2026-10-31T15:00:00-03:00', authorIds: [], status: 'published' as const, pinToTop: true },
        ],
      },
    }
    expect(liveblogEntries(note).map((entry) => entry.id)).toEqual(['c', 'b', 'a'])
    expect(publishedLiveblogEntries(note).map((entry) => entry.id)).toEqual(['c', 'b'])
  })

  it('muestra fechas humanas para el timeline', () => {
    setSiteTimeZone('America/Montevideo')
    const now = Date.parse('2026-10-31T17:00:00-03:00')
    expect(liveblogHumanDateTime('2026-10-31T16:50:00-03:00', now)).toBe('hace 10 min')
    expect(liveblogHumanDateTime('2026-10-31T11:35:00-03:00', now)).toBe('11:35')
    expect(liveblogHumanDateTime('2026-10-30T22:10:00-03:00', now)).toBe('Ayer, 22:10')
    expect(liveblogHumanDateTime('2026-10-25T09:15:00-03:00', now)).toContain('09:15')
    expect(liveblogHumanDateLabel('2026-10-31T16:50:00-03:00', now)).toBe('hace 10 min')
    expect(liveblogHumanDateLabel('2026-10-31T11:35:00-03:00', now)).toBe('Hoy')
    expect(liveblogHumanDateLabel('2026-10-30T22:10:00-03:00', now)).toBe('Ayer')
    expect(liveblogHumanDateLabel('2026-10-01T09:15:00-03:00', now)).toBe('1 de octubre')
    setSiteTimeZone(undefined)
  })

  it('arma la firma con uno o varios autores', () => {
    expect(liveblogByline([])).toBe('')
    expect(liveblogByline(['Ana Pérez'])).toBe('Por Ana Pérez')
    expect(liveblogByline(['Ana Pérez', 'Luis Gómez'])).toBe('Por Ana Pérez y Luis Gómez')
  })

  it('toma la última actualización publicada como frescura de la nota', () => {
    const note = {
      ...createDemoContenidos().notes[0],
      updatedAt: '2026-10-31T16:10:00-03:00',
      contentType: 'liveblog' as const,
      liveblog: {
        kind: 'general' as const,
        status: 'live' as const,
        startsAt: '',
        endsAt: '',
        location: '',
        virtualUrl: '',
        homeTeam: '',
        awayTeam: '',
        palette: { accent: '#dc2626', soft: '#fee2e2', text: '#7f1d1d' },
        entries: [
          { id: 'a', headline: 'Primera', body: { type: 'doc', content: [{ type: 'paragraph' }] }, publishedAt: '2026-10-31T16:05:00-03:00', updatedAt: '2026-10-31T16:05:00-03:00', authorIds: [], status: 'published' as const, pinToTop: false },
          { id: 'b', headline: 'Última', body: { type: 'doc', content: [{ type: 'paragraph' }] }, publishedAt: '2026-10-31T16:25:00-03:00', updatedAt: '2026-10-31T16:25:00-03:00', authorIds: [], status: 'published' as const, pinToTop: false },
          { id: 'c', headline: 'Borrador nuevo', body: { type: 'doc', content: [{ type: 'paragraph' }] }, publishedAt: '2026-10-31T16:40:00-03:00', updatedAt: '2026-10-31T16:40:00-03:00', authorIds: [], status: 'draft' as const, pinToTop: false },
        ],
      },
    }
    expect(noteActivityAt(note)).toBe('2026-10-31T19:25:00.000Z')
  })
})

describe('seo del liveblog', () => {
  it('publica NewsArticle, LiveBlogPosting y SportsEvent cuando corresponde', () => {
    const settings = createDefaultSettings()
    settings.seo.canonicalBase = 'https://diario.example'
    const tax = createDemoTaxonomy()
    const baseNote = createDemoContenidos().notes[0]
    const users = [
      { id: baseNote.authorId, name: 'Ana Pérez' },
      { id: 'autor-2', name: 'Luis Gómez' },
    ] as never[]
    const note = {
      ...baseNote,
      updatedAt: '2026-10-31T15:05:00-03:00',
      contentType: 'liveblog' as const,
      liveblog: {
        kind: 'deportivo' as const,
        status: 'live' as const,
        startsAt: '2026-10-31T15:00:00-03:00',
        endsAt: '',
        location: 'Estadio Campeon del Siglo, Montevideo',
        virtualUrl: '',
        homeTeam: 'Peñarol',
        awayTeam: 'Wanderers',
        palette: { accent: '#dc2626', soft: '#fee2e2', text: '#7f1d1d' },
        entries: [
          {
            id: 'u1',
            headline: 'Última actualización',
            body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Texto visible en HTML.' }] }] },
            publishedAt: '2026-10-31T16:30:00-03:00',
            updatedAt: '2026-10-31T16:30:00-03:00',
            authorIds: [baseNote.authorId, 'autor-2'],
            status: 'published' as const,
            pinToTop: false,
          },
          {
            id: 'u2',
            headline: 'Borrador interno',
            body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'No debería salir.' }] }] },
            publishedAt: '2026-10-31T16:40:00-03:00',
            updatedAt: '2026-10-31T16:40:00-03:00',
            authorIds: [],
            status: 'draft' as const,
            pinToTop: false,
          },
        ],
      },
    }
    const meta = noteMeta(settings, { note, categories: tax.categories, users, media: [] })
    const ld = (meta.find((item) => 'script:ld+json' in item) as { 'script:ld+json': Record<string, unknown> | Array<Record<string, unknown>> })['script:ld+json']
    expect(Array.isArray(ld)).toBe(true)
    const entries = ld as Array<Record<string, unknown>>
    expect(entries).toHaveLength(3)
    const article = entries.find((item) => item['@type'] === 'NewsArticle')
    const liveblog = entries.find((item) => item['@type'] === 'LiveBlogPosting')
    const sportsEvent = entries.find((item) => item['@type'] === 'SportsEvent')
    expect(article).toMatchObject({ '@type': 'NewsArticle', headline: note.title, dateModified: '2026-10-31T19:30:00.000Z' })
    expect(liveblog).toMatchObject({
      '@type': 'LiveBlogPosting',
      coverageStartTime: '2026-10-31T18:00:00.000Z',
      dateModified: '2026-10-31T19:30:00.000Z',
      about: { '@id': expect.stringContaining('#event') },
      contentLocation: { '@type': 'Place', name: 'Estadio Campeon del Siglo, Montevideo' },
    })
    expect(sportsEvent).toMatchObject({
      '@type': 'SportsEvent',
      location: { '@type': 'Place', name: 'Estadio Campeon del Siglo, Montevideo' },
      homeTeam: { '@type': 'SportsTeam', name: 'Peñarol' },
      awayTeam: { '@type': 'SportsTeam', name: 'Wanderers' },
    })
    const updates = (liveblog?.liveBlogUpdate ?? []) as Array<Record<string, unknown>>
    expect(updates).toHaveLength(1)
    expect(updates[0]).toMatchObject({
      '@type': 'BlogPosting',
      headline: 'Última actualización',
      url: `https://diario.example/${tax.categories.find((category) => category.id === note.categoryId)?.slug}/${note.slug}#${liveblogEntryAnchorId('u1')}`,
      author: [
        { '@type': 'Person', name: 'Ana Pérez' },
        { '@type': 'Person', name: 'Luis Gómez' },
      ],
    })
  })

  it('publica Event con VirtualLocation cuando el liveblog es un evento virtual', () => {
    const settings = createDefaultSettings()
    settings.seo.canonicalBase = 'https://diario.example'
    const tax = createDemoTaxonomy()
    const note = {
      ...createDemoContenidos().notes[0],
      contentType: 'liveblog' as const,
      liveblog: {
        kind: 'evento_virtual' as const,
        status: 'live' as const,
        startsAt: '2026-10-31T15:00:00-03:00',
        endsAt: '',
        location: '',
        virtualUrl: 'https://stream.example/final',
        homeTeam: '',
        awayTeam: '',
        palette: { accent: '#dc2626', soft: '#fee2e2', text: '#7f1d1d' },
        entries: [],
      },
    }
    const meta = noteMeta(settings, { note, categories: tax.categories, users: [{ id: note.authorId, name: 'Ana Pérez' }] as never[], media: [] })
    const ld = (meta.find((item) => 'script:ld+json' in item) as { 'script:ld+json': Record<string, unknown> | Array<Record<string, unknown>> })['script:ld+json']
    expect(Array.isArray(ld)).toBe(true)
    const entries = ld as Array<Record<string, unknown>>
    const liveblog = entries.find((item) => item['@type'] === 'LiveBlogPosting')
    const event = entries.find((item) => item['@type'] === 'Event')
    expect(liveblog).toMatchObject({
      '@type': 'LiveBlogPosting',
      about: { '@id': expect.stringContaining('#event') },
    })
    expect(event).toMatchObject({
      '@type': 'Event',
      eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
      location: { '@type': 'VirtualLocation', url: 'https://stream.example/final' },
    })
  })
})
