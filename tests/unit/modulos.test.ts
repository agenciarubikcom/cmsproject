// Módulos reutilizables (ADR 0019): resolución de la configuración, normalización y sincronización de
// las colocaciones con los templates.
import { describe, expect, it } from 'vitest'
import { copyModule, emptyModule, maxColumns, normalizeModulesData, overriddenKeys, resolveModuleConfig, validateModule } from '../../src/features/reutilizables/model'
import { noteTemplateAnchors, portadaAnchors, syncPlacements, type Anchor } from '../../src/features/reutilizables/sync'
import type { ModuleDefinition, ModulePlacement } from '../../src/features/reutilizables/types'
import { addSlot, applyGridPreset, defaultGrid, fillSlots, gridBreakpoint, htmlSignature, normalizeGrid, removeSlot, resizeSlots, slotProblem, validateGrid, withSlotCells } from '../../src/features/reutilizables/grid'
import { taxonomyReferences } from '../../src/features/taxonomy/usage'
import { normalizeModule, syncGridCount } from '../../src/features/reutilizables/model'
import type { Note } from '../../src/features/contenidos/types'

const NOW = '2026-10-17T12:00:00.000Z'
const ultimas = (): ModuleDefinition => ({ ...emptyModule('mod-1', NOW), name: 'Últimas noticias' })
const pl = (id: string, extra: Partial<ModulePlacement> = {}): ModulePlacement => ({ id, moduleId: 'mod-1', target: null, order: 0, status: 'pendiente', overrides: {}, createdAt: NOW, updatedAt: NOW, ...extra })
const anchor = (id: string, extra: Partial<Anchor> = {}): Anchor => ({ id, moduleId: 'mod-1', target: { kind: 'portada', templateId: 't1', regionId: 'r1' }, order: 0, ...extra })
const mods = new Set(['mod-1'])

describe('definición', () => {
  it('el ejemplo pedido: custom, tarjetas, 6, compartido', () => {
    const m = ultimas()
    expect([m.type, m.presentation, m.news.selection.limit, m.reuse, m.capabilities]).toEqual(['custom', 'cards', 6, 'shared', ['noticias']])
    expect(validateModule(m, [])).toEqual({})
  })
  it('valida nombre, tipos y presentaciones no disponibles y cantidad', () => {
    expect(validateModule({ ...ultimas(), name: ' ' }, []).name).toBeTruthy()
    expect(validateModule({ ...ultimas(), id: 'mod-2' }, [ultimas()]).name).toMatch(/Ya hay/)
    expect(validateModule({ ...ultimas(), type: 'media' }, []).type).toBeTruthy()
    expect(validateModule({ ...ultimas(), presentation: 'list' }, []).presentation).toBeTruthy()
    expect(validateModule({ ...ultimas(), news: { ...ultimas().news, selection: { ...ultimas().news.selection, limit: 30 } } }, []).itemCount).toBeTruthy()
  })
  it('normaliza datos alterados sin perder lo válido', () => {
    const d = normalizeModulesData({ modules: [ultimas(), { id: '<x>', name: 'Malo' }, { ...ultimas(), presentation: 'html', style: { columns: 9 } }], placements: [pl('a', { overrides: { itemCount: 99, columns: 2, showImage: 'sí' } as never }), pl('a')] }, NOW)!
    expect(d.modules.map((m) => m.id)).toEqual(['mod-1'])
    expect(d.placements).toHaveLength(1)
    expect(d.placements[0].overrides).toEqual({ columns: 2 })
  })
  it('copia independiente con nombre libre y referencia a la original', () => {
    const c = copyModule(ultimas(), 'mod-2', NOW, ['Últimas noticias', 'Últimas noticias (copia)'])
    expect([c.id, c.name, c.copiedFrom]).toEqual(['mod-2', 'Últimas noticias (copia 2)', 'mod-1'])
  })
})

describe('resolución (tipo → módulo → colocación → lugar)', () => {
  it('hereda del módulo y los ajustes solo cambian su colocación', () => {
    const m = ultimas()
    const base = resolveModuleConfig(m)
    const ajustada = resolveModuleConfig(m, { itemCount: 4, showImage: false, title: 'Lo último' })
    expect([base.selection.limit, base.showImage, base.title]).toEqual([6, true, 'Últimas noticias'])
    expect([ajustada.selection.limit, ajustada.showImage, ajustada.title, ajustada.moduleId]).toEqual([4, false, 'Lo último', 'mod-1'])
    expect(overriddenKeys(m, { itemCount: 6, showImage: false })).toEqual(['showImage'])
  })
  it('un ajuste nunca cambia el id, el tipo ni los filtros compartidos', () => {
    const r = resolveModuleConfig(ultimas(), { moduleId: 'otro', type: 'media', selection: { mode: 'manual' } } as never)
    expect([r.moduleId, r.selection.mode]).toEqual(['mod-1', 'automatico'])
  })
  it('el lugar limita las columnas (ancho de la región y pantalla)', () => {
    const m = { ...ultimas(), style: { ...ultimas().style, columns: 4 as const } }
    expect(resolveModuleConfig(m, {}, { kind: 'portada', breakpoint: 'desktop', span: 12 }).columns).toBe(4)
    expect(resolveModuleConfig(m, {}, { kind: 'portada', breakpoint: 'desktop', span: 4 }).columns).toBe(2)
    expect(resolveModuleConfig(m, {}, { kind: 'nota', breakpoint: 'tablet', span: 12 }).columns).toBe(2)
    expect(maxColumns({ kind: 'nota', breakpoint: 'mobile', span: 12 })).toBe(1)
  })
})

describe('sincronización de colocaciones', () => {
  it('ancla guardada → ubicada con su lugar; solo en borrador → pendiente', () => {
    const r = syncPlacements([pl('a'), pl('b')], { saved: [anchor('a', { order: 2 })], drafts: [anchor('b')], moduleIds: mods }, NOW)
    expect(r.placements.map((p) => [p.id, p.status, p.order])).toEqual([['a', 'ubicada', 2], ['b', 'pendiente', 0]])
  })
  it('sin ancla en ningún lado se elimina, salvo que esa fuente no se haya podido leer', () => {
    const gone = syncPlacements([pl('a', { target: { kind: 'portada', templateId: 't', regionId: 'r' }, status: 'ubicada' })], { saved: [], drafts: [], moduleIds: mods }, NOW)
    expect(gone.placements).toEqual([])
    const kept = syncPlacements([pl('a', { target: { kind: 'portada', templateId: 't', regionId: 'r' }, status: 'ubicada' })], { saved: [], drafts: [], moduleIds: mods, unknownKinds: new Set(['portada']) }, NOW)
    expect(kept.placements).toHaveLength(1)
  })
  it('un ancla duplicada crea su colocación con los ajustes del original', () => {
    const r = syncPlacements([pl('a', { overrides: { itemCount: 4 } })], { saved: [anchor('a'), anchor('b', { copyOf: 'a' })], drafts: [], moduleIds: mods }, NOW)
    expect(r.placements.find((p) => p.id === 'b')?.overrides).toEqual({ itemCount: 4 })
  })
  it('un ancla sin módulo elegido (o con uno inexistente) no crea colocación', () => {
    expect(syncPlacements([], { saved: [anchor('a', { moduleId: '' }), anchor('b', { moduleId: 'nada' })], drafts: [], moduleIds: mods }, NOW).placements).toEqual([])
  })
  it('es idempotente', () => {
    const first = syncPlacements([], { saved: [anchor('a')], drafts: [], moduleIds: mods }, NOW)
    const again = syncPlacements(first.placements, { saved: [anchor('a')], drafts: [], moduleIds: mods }, NOW)
    expect(again.changed).toBe(false)
  })
  it('lee las anclas de Portada y de las plantillas de notas', () => {
    const doc = { templates: [{ id: 't1', description: 'x', plantillaId: 'p', regions: { r1: ['o1', 'm1'] } }], objects: { o1: { type: 'listado' }, m1: { type: 'modulo', module: { moduleId: 'mod-1' } } } } as never
    expect(portadaAnchors(doc)).toEqual([{ id: 'm1', moduleId: 'mod-1', copyOf: undefined, target: { kind: 'portada', templateId: 't1', regionId: 'r1' }, order: 1 }])
    const nt = [{ id: 'nt', regions: [{ id: 'r', columns: [{ id: 'c', elements: [{ id: 'e1', type: 'titulo', config: {} }, { id: 'e2', type: 'modulo', config: { moduleId: 'mod-1' } }] }] }] }] as never
    expect(noteTemplateAnchors(nt)[0]).toMatchObject({ id: 'e2', order: 1, target: { kind: 'nota', templateId: 'nt', regionId: 'r', columnId: 'c' } })
  })
})

// --- Presentación en grilla (posiciones en 12 columnas) ---

const note = (id: string, date: string, status = 'publicada'): Note => ({ id, title: id, date, status } as unknown as Note)

describe('grilla del módulo', () => {
  it('arranca con una posición por noticia en la plantilla elegida', () => {
    const g = defaultGrid(6, 'tres')
    expect(g.slots.map((s) => s.layout.desktop)).toEqual([0, 1, 2, 3, 4, 5].map((i) => ({ x: (i % 3) * 4, y: Math.floor(i / 3) * 4, w: 4, h: 4 })))
    expect(validateGrid(g)).toBeNull()
  })
  it('cambiar la cantidad vuelve a aplicar la plantilla; agregar y quitar la vuelven personalizada', () => {
    const g = resizeSlots(defaultGrid(3, 'tres'), 5)
    expect([g.slots.length, g.config.preset]).toEqual([5, 'tres'])
    expect(g.slots[4].layout.desktop).toEqual({ x: 4, y: 4, w: 4, h: 4 })
    const added = addSlot(g)
    expect([added.slots.length, added.config.preset, validateGrid(added)]).toEqual([6, 'personalizado', null])
    expect(removeSlot(defaultGrid(1), 'pos-1').slots).toHaveLength(1)
    expect(resizeSlots(defaultGrid(6), 2).slots.map((s) => s.id)).toEqual(['pos-1', 'pos-2'])
  })
  it('aplicar una plantilla conserva las notas fijas', () => {
    const g = defaultGrid(3)
    g.slots[1].noteId = 'n-9'
    const p = applyGridPreset(g, 'principal-dos')
    expect(p.slots.map((s) => [s.layout.desktop.w, s.noteId])).toEqual([[6, undefined], [3, 'n-9'], [3, undefined]])
  })
  it('normaliza datos alterados: reubica celdas inválidas o superpuestas y no repite notas fijas', () => {
    const g = normalizeGrid({ slots: [{ id: 'a', layout: { desktop: { x: 0, y: 0, w: 6, h: 4 } }, noteId: 'n1' }, { id: 'b', layout: { desktop: { x: 2, y: 0, w: 6, h: 4 } }, noteId: 'n1' }, { id: 'c', layout: { desktop: { x: 11, y: 0, w: 5, h: 4 } } }, { id: 'a' }, { id: '<x>' }], config: { tablet: 'raro' }, design: { header: { type: 'html' } } })!
    expect(g.slots.map((s) => s.id).sort()).toEqual(['a', 'b', 'c'])
    expect(validateGrid(g)).toBeNull()
    expect(g.slots.filter((s) => s.noteId === 'n1')).toHaveLength(1)
    expect([g.config.tablet, g.design.header.type]).toEqual(['igual', 'titulo'])
    expect(normalizeGrid({ slots: [] })).toBeUndefined()
  })
  it('con la presentación grilla, la cantidad de noticias es la de posiciones', () => {
    const m = normalizeModule({ ...ultimas(), presentation: 'grid', grid: defaultGrid(4) }, NOW)!
    expect(m.news.selection.limit).toBe(4)
    const sinGrilla = normalizeModule({ ...ultimas(), presentation: 'grid' }, NOW)!
    expect(sinGrilla.grid?.slots).toHaveLength(6)
    expect(syncGridCount({ ...m, grid: defaultGrid(2) }).news.selection.limit).toBe(2)
    expect(validateModule({ ...m, grid: { ...m.grid!, slots: [] } }, []).grid).toBeTruthy()
  })
  it('llena primero las fijas y después las de la selección, en orden y sin repetir', () => {
    const notes = [note('n1', '2026-10-05'), note('n2', '2026-10-04'), note('n3', '2026-10-03'), note('n4', '2026-10-02', 'borrador')]
    const g = defaultGrid(3)
    g.slots[0].noteId = 'n3'
    const sel = { ...ultimas().news.selection, limit: 3 }
    const f = fillSlots(g.slots, notes, sel, { site: true, now: Date.parse('2026-10-10') })
    expect(f.items.map((r) => [r.item.id, r.note.id])).toEqual([['pos-1', 'n3'], ['pos-2', 'n1'], ['pos-3', 'n2']])
    g.slots[0].noteId = 'n4' // no publicada: en el sitio la posición la ocupa la selección
    expect(fillSlots(g.slots, notes, sel, { site: true, now: Date.parse('2026-10-10') }).items.map((r) => r.note.id)).toEqual(['n1', 'n2', 'n3'])
  })
  it('el lugar elige el tamaño: el más angosto entre la pantalla y la región', () => {
    expect(gridBreakpoint({ kind: 'portada', breakpoint: 'desktop', span: 12 })).toBe('desktop')
    expect(gridBreakpoint({ kind: 'portada', breakpoint: 'desktop', span: 6 })).toBe('tablet')
    expect(gridBreakpoint({ kind: 'portada', breakpoint: 'desktop', span: 4 })).toBe('mobile')
    expect(gridBreakpoint({ kind: 'nota', breakpoint: 'mobile', span: 12 })).toBe('mobile')
  })
  it('los ajustes del lugar: título y ocultar imágenes o bajadas; la distribución es del módulo', () => {
    const m = { ...ultimas(), presentation: 'grid' as const, grid: defaultGrid(3) }
    const r = resolveModuleConfig(m, { title: 'Lo último', showImage: false, itemCount: 9, columns: 2 }, { kind: 'portada', breakpoint: 'desktop', span: 6 })
    expect([r.title, r.grid?.design.header.title.text, r.selection.limit, r.grid?.breakpoint]).toEqual(['Lo último', 'Lo último', 3, 'tablet'])
    expect(r.grid?.slots.every((s) => !s.layout.show.image && s.layout.show.title)).toBe(true)
    expect(overriddenKeys(m, { itemCount: 9, columns: 2, showImage: false })).toEqual(['showImage'])
    expect(resolveModuleConfig(m, { showTitle: false }).grid?.design.header.title.visible).toBe(false)
  })
})

describe('contenido de las posiciones: imagen, video y HTML', () => {
  const mixed = () => {
    const g = defaultGrid(4)
    g.slots[1] = { ...g.slots[1], kind: 'imagen', image: { src: 'media:abc', alt: 'Afiche', caption: '', link: { kind: 'externo', pageId: '', categoryId: '', url: 'https://example.com', newTab: true } } }
    g.slots[2] = { ...g.slots[2], kind: 'video', video: { youtubeId: 'dQw4w9WgXcQ', start: 42, title: 'Entrevista', caption: '' } }
    g.slots[3] = { ...g.slots[3], kind: 'html', html: { title: 'Encuesta', code: '<script>x()</script>' } }
    return g
  }
  it('las noticias solo llenan las posiciones de tipo noticia', () => {
    const notes = [note('n1', '2026-10-05'), note('n2', '2026-10-04')]
    const f = fillSlots(mixed().slots, notes, { ...ultimas().news.selection, limit: 4 }, { site: true, now: Date.parse('2026-10-10') })
    expect(f.items.map((r) => [r.item.id, r.note.id])).toEqual([['pos-1', 'n1']])
  })
  it('valida cada tipo: imagen con texto alternativo y enlace seguro, video con id, HTML con código y descripción', () => {
    const g = mixed()
    expect(validateGrid(g)).toBeNull()
    expect(slotProblem({ ...g.slots[1], image: { ...g.slots[1].image!, alt: ' ' } })).toMatch(/alternativo/)
    expect(slotProblem({ ...g.slots[1], image: { ...g.slots[1].image!, link: { ...g.slots[1].image!.link, url: 'javascript:alert(1)' } } })).toMatch(/http/)
    expect(slotProblem({ ...g.slots[2], video: { ...g.slots[2].video!, youtubeId: '' } })).toMatch(/YouTube/)
    expect(slotProblem({ ...g.slots[3], html: { title: '', code: '<b>x</b>' } })).toMatch(/describí/)
    expect(validateGrid({ ...g, slots: [g.slots[0], { ...g.slots[3], html: { title: 'x', code: ' ' } }] })).toMatch(/Posición 2: falta el código/)
  })
  it('normaliza datos alterados: id de video, imagen insegura, destino de sección y tipo desconocido', () => {
    const g = mixed()
    const raw = JSON.parse(JSON.stringify(g))
    raw.slots[1].image.src = 'javascript:alert(1)'
    raw.slots[1].image.link = { kind: 'seccion', categoryId: 'cat-1' }
    raw.slots[2].video.youtubeId = '"><script>'
    raw.slots[3].html.code = 'x'.repeat(30_000)
    raw.slots[0].kind = 'exe'
    const n = normalizeGrid(raw)!
    expect([n.slots[0].kind, n.slots[1].image!.src, n.slots[1].image!.link.kind, n.slots[2].video!.youtubeId, n.slots[3].html!.code.length]).toEqual([undefined, '', 'ninguno', '', 20_000])
    expect(normalizeGrid({ slots: [{ id: 'a', kind: 'imagen', noteId: 'n1', layout: { desktop: { x: 0, y: 0, w: 4, h: 4 } } }] })!.slots[0].noteId).toBeUndefined()
  })
  it('mover, aplicar plantillas y duplicar conservan el contenido (la nota fija no se duplica)', () => {
    const g = mixed()
    expect(applyGridPreset(g, 'cuatro').slots.map((s) => s.kind)).toEqual([undefined, 'imagen', 'video', 'html'])
    const moved = withSlotCells(g, 'desktop', new Map([['pos-4', { x: 0, y: 0, w: 3, h: 4 }], ['pos-1', { x: 9, y: 0, w: 3, h: 4 }]]))
    expect(moved.slots[0]).toMatchObject({ id: 'pos-4', kind: 'html' })
    const withNote = { ...g, slots: [{ ...g.slots[0], noteId: 'n1' }, ...g.slots.slice(1)] }
    expect(addSlot(withNote, withNote.slots[0], true).slots.at(-1)!.noteId).toBeUndefined()
    expect(addSlot(g, g.slots[3], true).slots.at(-1)!.html).toEqual(g.slots[3].html)
    expect(addSlot(g, g.slots[3]).slots.at(-1)!.kind).toBeUndefined()
  })
  it('la firma del HTML cambia solo si cambia el código o qué posiciones lo tienen (permiso modulos.codigo)', () => {
    const g = mixed()
    const other = { ...g, slots: g.slots.map((s) => (s.kind === 'imagen' ? { ...s, image: { ...s.image!, caption: 'nuevo' } } : s)) }
    expect(htmlSignature(other)).toBe(htmlSignature(g))
    expect(htmlSignature({ ...g, slots: g.slots.map((s) => (s.kind === 'html' ? { ...s, html: { ...s.html!, code: 'otro' } } : s)) })).not.toBe(htmlSignature(g))
    expect(htmlSignature({ ...g, slots: g.slots.map((s) => (s.kind === 'html' ? { ...s, kind: undefined } : s)) })).not.toBe(htmlSignature(g))
  })
  it('Categorías ve las referencias de los módulos (filtros y enlaces de la grilla)', () => {
    const m = { ...ultimas(), presentation: 'grid' as const, grid: defaultGrid(2) }
    m.news.selection = { ...m.news.selection, include: { ...m.news.selection.include, sections: ['cat-9'] } }
    m.grid.design.header.link = { kind: 'seccion', pageId: '', categoryId: 'cat-7', url: '', newTab: false }
    const src = { notes: [], portada: { pages: [], objects: {} }, templates: [], modules: [m] }
    expect(taxonomyReferences('category', 'cat-9', src)).toEqual(['Módulo “Últimas noticias”: filtro de noticias'])
    expect(taxonomyReferences('category', 'cat-7', src)).toEqual(['Módulo “Últimas noticias”: enlace de la grilla'])
  })
})

describe('tamaño del título por posición', () => {
  it('se guarda solo en posiciones de noticia y con valores conocidos, y llega a la noticia ubicada', () => {
    const g = normalizeGrid({ slots: [
      { id: 'a', layout: { desktop: { x: 0, y: 0, w: 6, h: 4 } }, noteId: 'n1', titleSize: 'muy-grande' },
      { id: 'b', layout: { desktop: { x: 6, y: 0, w: 6, h: 4 } }, titleSize: 'gigante' },
      { id: 'c', layout: { desktop: { x: 0, y: 4, w: 6, h: 4 } }, kind: 'imagen', titleSize: 'grande' },
    ] })!
    expect(g.slots.map((s) => s.titleSize)).toEqual(['muy-grande', undefined, undefined])
    const f = fillSlots(g.slots, [note('n1', '2026-10-05'), note('n2', '2026-10-04')], { ...ultimas().news.selection, limit: 2 }, { site: true, now: Date.parse('2026-10-10') })
    expect(f.bySlot.get('a')?.item.titleSize).toBe('muy-grande')
  })
})
