// Listados del sitio (ADR 0030): notas de un tag y de un autor, búsqueda, paginación y direcciones.
import { describe, expect, it } from 'vitest'
import { createDemoContenidos } from '../../src/features/contenidos/mockData'
import { emptyDoc } from '../../src/features/contenidos/selectors'
import type { StoredNote } from '../../src/features/contenidos/types'
import { authorHref, authorSlug, searchHref, tagHref } from '../../src/features/general/site/surface'
import { validateCategory } from '../../src/features/taxonomy/model'
import { createDemoTaxonomy } from '../../src/features/taxonomy/demo'
import { notesForAuthor, notesForTag, pageParam, paginate, searchNotes, searchTerms } from '../../src/site/listings'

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

  it('búsqueda: todas las palabras, sin acentos, en el cuerpo y en la sección; primero las del título', () => {
    const body = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Llegan los cruceros al puerto.' }] }] } as StoredNote['body']
    const list = [note('en-cuerpo', '2026-03-01', { body }), note('Puerto nuevo', '2026-01-01', { title: 'El puerto crece' }), note('nada', '2026-02-01')]
    const names = { category: () => 'Economía', tags: () => [], author: () => 'Ana' }
    expect(searchNotes(list, 'PUERTO', names)).toEqual(['Puerto nuevo', 'en-cuerpo'])
    expect(searchNotes(list, 'puerto cruceros', names)).toEqual(['en-cuerpo'])
    expect(searchNotes(list, 'economia', names)).toHaveLength(3)
    expect(searchNotes(list, 'a', names)).toEqual([])
    expect(searchTerms('  El  río, el RÍO ')).toEqual(['el', 'rio'])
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
