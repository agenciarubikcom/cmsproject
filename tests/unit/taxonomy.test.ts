// Categorías y tags (ADR 0012): reglas, migración de textos a ids y relaciones.
import { beforeEach, describe, expect, it } from 'vitest'

// localStorage en memoria (la migración y los repositorios lo usan a través de lib/localStore).
const mem = new Map<string, string>()
;(globalThis as unknown as { window: unknown }).window = {
  localStorage: { getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null), setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k) },
}

const { categoryPath, categoryTree, cleanName, freeSlug, indexTaxonomy, normalizeTaxonomy, toSlug, validateCategory, validateTag, wouldCycle, emptyCategory, emptyTag } = await import('../../src/features/taxonomy/model')
const { runTaxonomyMigration, noteToV2 } = await import('../../src/features/taxonomy/migration')
const { selectionNamesToIds } = await import('../../src/features/taxonomy/resolver')
const { noteCounts, taxonomyReferences } = await import('../../src/features/taxonomy/usage')
const { toStoredNote, withTaxonomyNames } = await import('../../src/features/contenidos/taxonomyLinks')
const { createDemoContenidos, DEMO_NOTES } = await import('../../src/features/contenidos/mockData')
const { createDemoData } = await import('../../src/features/portada/mockData')
const { STORAGE_KEYS } = await import('../../src/lib/storageKeys')

const NOW = '2026-10-12T00:00:00.000Z'
const cat = (id: string, name: string, parentId: string | null = null, sortOrder = 0) => ({ ...emptyCategory(id, NOW, sortOrder), name, slug: toSlug(name), parentId })
const tag = (id: string, name: string) => ({ ...emptyTag(id, NOW), name, slug: toSlug(name) })
const put = (key: string, data: unknown, tenantId?: string) => mem.set(key, JSON.stringify({ ...(tenantId ? { tenantId } : {}), savedAt: NOW, data }))
const read = (key: string) => JSON.parse(mem.get(key)!).data
let n = 0
const makeId = (p: string) => `${p}-x${++n}`

describe('reglas', () => {
  it('nombres y direcciones', () => {
    expect(cleanName('  Costa   Bruma ')).toBe('Costa Bruma')
    expect(toSlug('Educación Física')).toBe('educacion-fisica')
    expect(freeSlug('Cine', ['cine', 'cine-2'])).toBe('cine-3')
  })
  it('valida nombre obligatorio, nombre repetido y dirección única y con formato', () => {
    const all = [cat('a', 'Ciudad'), cat('b', 'Cultura')]
    expect(validateCategory({ ...cat('n', ''), slug: 'x' }, all).name).toBeTruthy()
    expect(validateCategory(cat('n', 'ciudad'), all).name).toMatch(/Ya existe/)
    expect(validateCategory({ ...cat('n', 'Otra'), slug: 'cultura' }, all).slug).toMatch(/ya la usa/)
    expect(validateCategory({ ...cat('n', 'Otra'), slug: 'Con Espacio' }, all).slug).toMatch(/Solo minúsculas/)
    expect(validateCategory(cat('a', 'Ciudad'), all)).toEqual({})
    expect(validateTag({ ...tag('t', 'Cine'), slug: 'cine' }, [tag('u', 'Cine')]).name).toMatch(/Ya existe/)
  })
  it('jerarquía sin ciclos y con profundidad máxima', () => {
    const all = [cat('a', 'A'), cat('b', 'B', 'a'), cat('c', 'C', 'b')]
    expect(wouldCycle(all, 'a', 'c')).toBe(true)
    expect(wouldCycle(all, 'a', 'a')).toBe(true)
    expect(wouldCycle(all, 'c', 'a')).toBe(false)
    expect(validateCategory({ ...all[0], parentId: 'c' }, all).parentId).toMatch(/sí misma/)
    expect(validateCategory(cat('d', 'D', 'c'), [...all, cat('d', 'D', 'c')]).parentId).toMatch(/niveles/)
    expect(categoryTree(all).map((x) => `${x.category.id}${x.depth}`).join()).toBe('a0,b1,c2')
    expect(categoryPath(indexTaxonomy({ categories: all, tags: [] }), 'c')).toBe('A › B › C')
  })
  it('normaliza lo guardado: ids únicos, ciclos cortados, slugs repetidos a revisar, imágenes seguras', () => {
    const data = normalizeTaxonomy(
      {
        categories: [{ id: 'a', name: 'A', parentId: 'b' }, { id: 'b', name: 'B', parentId: 'a' }, { id: 'a', name: 'Dup' }, { id: 'c', name: 'x', image: 'javascript:alert(1)' }],
        tags: [{ id: 't1', name: 'Educación' }, { id: 't2', name: 'educacion' }, 'basura'],
      },
      NOW,
    )!
    expect(data.categories.map((c) => c.id).join()).toBe('a,b,c')
    expect(data.categories.filter((c) => c.parentId).length).toBeLessThan(2)
    expect(data.categories[2].image).toBe('')
    expect(data.tags.map((t) => t.slug)).toEqual(['educacion', 'educacion-2'])
    expect(data.review).toHaveLength(1)
    expect(normalizeTaxonomy('x', NOW)).toBeNull()
  })
})

describe('notas ↔ taxonomía', () => {
  it('nombres derivados al leer; al guardar solo ids', () => {
    const index = indexTaxonomy({ categories: [cat('c1', 'Ciudad')], tags: [tag('t1', 'Agua'), tag('t2', 'Obras')] })
    const stored = { ...toStoredNote(DEMO_NOTES[0]), categoryId: 'c1', tagIds: ['t1', 'borrado', 't2'] }
    const view = withTaxonomyNames(stored, index)
    expect(view.section).toBe('Ciudad')
    expect(view.tags).toEqual(['Agua', 'Obras'])
    const back = toStoredNote(view) as Record<string, unknown>
    expect('section' in back || 'tags' in back).toBe(false)
    expect(back.tagIds).toEqual(['t1', 'borrado', 't2'])
  })
  it('las notas de ejemplo ya vienen con ids y sin textos', () => {
    const notes = createDemoContenidos().notes as unknown as Array<Record<string, unknown>>
    expect(notes.every((x) => typeof x.categoryId === 'string' && (x.categoryId as string).startsWith('cat-') && !('section' in x))).toBe(true)
  })
  it('recuentos y referencias (Portada, bloques y plantillas)', () => {
    const notes = createDemoContenidos().notes
    expect(noteCounts(notes, 'category').get('cat-002')).toBe(6)
    const portada = createDemoData()
    const refs = taxonomyReferences('category', 'cat-004', { notes, portada, templates: [] })
    expect(refs.some((r) => r.includes('Carrusel Cultura'))).toBe(true)
    expect(refs.some((r) => r.includes('sección de la página “Cultura”'))).toBe(true)
    expect(taxonomyReferences('tag', 'tag-010', { notes, portada, templates: [] })).toEqual([])
  })
})

describe('migración de textos a ids', () => {
  beforeEach(() => {
    mem.clear()
    n = 0
  })

  it('traduce filtros guardados con nombres (los autores siguen por nombre)', () => {
    const r = { category: (x: string) => `c:${x}`, tag: (x: string) => `t:${x}` }
    expect(selectionNamesToIds({ mode: 'automatico', include: { authors: ['Ana'], sections: ['Ciudad', '@contexto'], tags: ['Agua', 'Agua'] }, exclude: { authors: [], sections: [], tags: ['Cine'] } }, r)).toEqual({
      mode: 'automatico',
      include: { authors: ['Ana'], sections: ['c:Ciudad', '@contexto'], tags: ['t:Agua'] },
      exclude: { authors: [], sections: [], tags: ['t:Cine'] },
    })
    const note = noteToV2({ id: 'n', title: 'T', section: 'Ciudad', tags: ['Agua', 'Agua'], body: { type: 'doc' }, extra: 1 }, r)
    expect(note).toEqual({ id: 'n', title: 'T', body: { type: 'doc' }, extra: 1, categoryId: 'c:Ciudad', tagIds: ['t:Agua'] })
  })

  it('convierte notas, Portada y plantillas; ambiguos para revisar; copia previa; idempotente', () => {
    // Notas v1 (como las guardaba la versión anterior) con un caso ambiguo y espacios de más.
    const v1 = (DEMO_NOTES.slice(0, 4) as unknown as Array<Record<string, unknown>>).map(({ categoryId: _c, tagIds: _t, ...rest }) => ({ ...rest }))
    ;(v1[0].tags as string[]).push('educacion', '  Costa   Bruma ')
    v1[1].section = 'Opinión'
    put(STORAGE_KEYS.contenidos, { schemaVersion: 1, notes: v1 })
    // Portada v5 con la sección de la página y un filtro por nombre.
    const portada = createDemoData() as unknown as { schemaVersion: number; pages: Array<Record<string, unknown>>; objects: Record<string, Record<string, unknown>> }
    portada.schemaVersion = 5
    for (const pg of portada.pages) if (pg.categoryId) {
      pg.section = { 'cat-001': 'Ciudad', 'cat-002': 'Economía', 'cat-003': 'Ciencia', 'cat-004': 'Cultura', 'cat-005': 'Deportes' }[pg.categoryId as string]
      delete pg.categoryId
    }
    portada.objects['obj-carrusel-cultura'].section = 'Cultura'
    portada.objects['obj-ultimas'].selection = { include: { authors: [], sections: [], tags: ['Arenales'] }, exclude: { authors: [], sections: ['Deportes'], tags: [] }, tagsMatch: 'any', order: 'publicacion-desc', pinnedIgnoreExclusions: false }
    put(STORAGE_KEYS.portada, portada, 'tenant-demo')

    const report = runTaxonomyMigration(NOW, makeId)
    expect(report.errors).toEqual([])
    expect(report.changed.sort()).toEqual(['contenidos', 'portada', 'taxonomy'])
    const tax = read(STORAGE_KEYS.taxonomy)
    const notes = read(STORAGE_KEYS.contenidos).notes
    expect(read(STORAGE_KEYS.contenidos).schemaVersion).toBe(2)
    expect(notes.every((x: Record<string, unknown>) => !('section' in x) && !('tags' in x))).toBe(true)
    // Nombres de ejemplo → ids de ejemplo; nombres nuevos → ids nuevos.
    expect(notes[0].categoryId).toBe('cat-001')
    expect(tax.categories.find((c: { name: string }) => c.name === 'Opinión').id).toMatch(/^cat-x/)
    // “Educación” y “educacion”: dos tags distintos, para revisar; “Costa Bruma” normalizado.
    const edu = tax.tags.filter((t: { name: string }) => t.name.toLowerCase().replace('ó', 'o') === 'educacion')
    expect(edu).toHaveLength(2)
    expect(tax.review.some((r: { ids: string[] }) => r.ids.length === 2 && edu.every((e: { id: string }) => r.ids.includes(e.id)))).toBe(true)
    expect(tax.tags.filter((t: { name: string }) => t.name === 'Costa Bruma')).toHaveLength(1)
    // El resto de cada nota no cambia.
    expect(notes[2].title).toBe(DEMO_NOTES[2].title)
    expect(notes[2].body).toEqual(DEMO_NOTES[2].body)
    // Portada al día (v7: los widgets ya son módulos, ADR 0021).
    const p = read(STORAGE_KEYS.portada)
    expect(p.schemaVersion).toBe(7)
    expect(p.pages.find((x: { id: string }) => x.id === 'pag-cultura').categoryId).toBe('cat-004')
    expect(p.objects['obj-carrusel-cultura'].section).toBe('cat-004')
    expect(p.objects['obj-ultimas'].selection.include.tags).toEqual(['tag-006'])
    expect(p.objects['obj-ultimas'].selection.exclude.sections).toEqual(['cat-005'])
    // Copias previas.
    expect(mem.has(`${STORAGE_KEYS.contenidos}.respaldo`) && mem.has(`${STORAGE_KEYS.portada}.respaldo`)).toBe(true)
    // Repetir: no cambia nada.
    const snapshot = JSON.stringify([...mem.entries()])
    const again = runTaxonomyMigration(NOW, makeId)
    expect(again.changed).toEqual([])
    expect(JSON.stringify([...mem.entries()])).toBe(snapshot)
  })

  it('sin nada guardado no escribe nada', () => {
    expect(runTaxonomyMigration(NOW, makeId).changed).toEqual([])
    expect(mem.size).toBe(0)
  })

  it('reusa categorías y tags que ya existen por nombre (no duplica)', () => {
    put(STORAGE_KEYS.taxonomy, { schemaVersion: 1, categories: [cat('mia', 'Ciudad')], tags: [tag('t-mio', 'Agua')], review: [] }, 'tenant-demo')
    put(STORAGE_KEYS.contenidos, { schemaVersion: 1, notes: [{ ...toStoredNote(DEMO_NOTES[0]), categoryId: undefined, tagIds: undefined, section: 'Ciudad', tags: ['Agua', 'Nuevo'] }] })
    runTaxonomyMigration(NOW, makeId)
    const note = read(STORAGE_KEYS.contenidos).notes[0]
    expect(note.categoryId).toBe('mia')
    expect(note.tagIds[0]).toBe('t-mio')
    expect(read(STORAGE_KEYS.taxonomy).tags).toHaveLength(2)
  })
})
