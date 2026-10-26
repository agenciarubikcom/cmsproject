// Listados del sitio (ADR 0030): notas de un tag y de un autor, paginación y direcciones (la búsqueda,
// en apiSearch.test.ts).
import { describe, expect, it } from 'vitest'
import { createDemoContenidos } from '../../src/features/contenidos/mockData'
import { emptyDoc } from '../../src/features/contenidos/selectors'
import type { StoredNote } from '../../src/features/contenidos/types'
import { authorHref, authorSlug, searchHref, tagHref } from '../../src/features/general/site/surface'
import { validateCategory } from '../../src/features/taxonomy/model'
import { createDemoTaxonomy } from '../../src/features/taxonomy/demo'
import { notesForAuthor, notesForTag, pageParam, paginate } from '../../src/site/listings'

const note = (id: string, date: string, extra: Partial<StoredNote> = {}): StoredNote => ({ ...(createDemoContenidos().notes[0] as StoredNote), id, slug: id, date, tagIds: [], authorId: 'a1', title: id, volanta: '', copete: '', body: emptyDoc(), ...extra })

describe('listados', () => {
  it('por tag y por autor, de la más nueva a la más vieja', () => {
    const list = [note('vieja', '2026-01-01', { tagIds: ['t1'] }), note('nueva', '2026-02-01', { tagIds: ['t1'], authorId: 'a2' }), note('otra', '2026-03-01')]
    expect(notesForTag(list, 't1').map((n) => n.id)).toEqual(['nueva', 'vieja'])
    expect(notesForAuthor(list, 'a2').map((n) => n.id)).toEqual(['nueva'])
  })

  it('paginación', () => {
    expect(pageParam('/tag/x?pagina=3')).toBe(3)
    expect(pageParam('/tag/x?pagina=0')).toBe(1)
    expect(pageParam('/tag/x?pagina=abc')).toBe(1)
    const p = paginate(Array.from({ length: 45 }, (_, i) => i), 3)
    expect(p).toMatchObject({ page: 3, pages: 3, total: 45 })
    expect(p.items).toEqual([40, 41, 42, 43, 44])
    expect(paginate([], 1).pages).toBe(1)
  })
})

describe('direcciones', () => {
  it('tag, autor (con id si dos firmas se llaman igual) y búsqueda', () => {
    expect(tagHref({ slug: 'costa-bruma' })).toBe('/tag/costa-bruma')
    const users = [{ id: 'u1', name: 'Ana Pérez' }, { id: 'u2', name: 'Juan Gómez' }]
    expect(authorSlug(users[0], users)).toBe('ana-perez')
    const twins = [...users, { id: 'u3', name: 'Ana  Perez' }]
    expect(authorSlug(twins[0], twins)).toBe('ana-perez-u1')
    expect(authorHref(twins[2], twins)).toBe('/autor/ana-perez-u3')
    expect(searchHref('río & mar')).toBe('/buscar?q=r%C3%ADo%20%26%20mar')
  })

  it('las categorías no pueden usar las direcciones de los listados', () => {
    for (const slug of ['tag', 'autor', 'buscar']) {
      const c = { ...createDemoTaxonomy().categories[0], slug }
      expect(validateCategory(c, [c]).slug).toMatch(/la usa el sitio/)
    }
  })
})

describe('páginas de tags y autores con plantilla de sección (ADR 0035)', () => {
  it('la «sección» de un tag o un autor filtra su listado por eso', async () => {
    const { listingSubject, sectionListNotes } = await import('../../src/features/notetemplates/section')
    const list = [note('t', '2026-03-01', { tagIds: ['t1'], status: 'publicada' }), note('a', '2026-02-01', { authorId: 'a2', status: 'publicada' }), note('otra', '2026-01-01', { status: 'publicada' })]
    const tag = listingSubject('tag', { id: 't1', name: 'Puerto', slug: 'puerto', description: '' })
    expect(tag.category).toMatchObject({ id: 'tag:t1', name: 'Puerto', parentId: null })
    expect(sectionListNotes(tag, list as never, {}, 10).items.map((n) => n.id)).toEqual(['t'])
    const author = listingSubject('autor', { id: 'a2', name: 'Ana', slug: 'ana', description: 'Bio' })
    expect(sectionListNotes(author, list as never, {}, 10).items.map((n) => n.id)).toEqual(['a'])
  })

  it('plantilla elegida (de sección y activa) o la predeterminada de secciones', async () => {
    const { listingTemplate } = await import('../../src/features/notetemplates/model')
    const t = (id: string, pageType: 'seccion' | 'articulo', active = true) => ({ id, pageType, active }) as never
    const data = { templates: [t('st-a', 'seccion'), t('st-b', 'seccion'), t('st-off', 'seccion', false), t('nt', 'articulo')], defaultSectionId: 'st-a', tagTemplateId: 'st-b', authorTemplateId: 'st-off' }
    expect(listingTemplate('tag', data)?.id).toBe('st-b')
    expect(listingTemplate('autor', data)?.id).toBe('st-a')
    expect(listingTemplate('tag', { ...data, tagTemplateId: 'nt' })?.id).toBe('st-a')
  })

  it('fondo a todo el ancho por tamaño de pantalla', async () => {
    const { bleedClasses } = await import('../../src/features/general/site/responsive')
    expect(bleedClasses({ desktop: true, tablet: true, mobile: true })).toBe('site-bleed')
    expect(bleedClasses({ desktop: false, tablet: true, mobile: true })).toBe('rb-bleed-tablet rb-bleed-mobile')
  })
})
