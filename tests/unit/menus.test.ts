// Menús del sitio (ADR 0022): reglas puras del modelo.
import { describe, expect, it } from 'vitest'
import { chooseMenu, choiceLabel, emptyAssignments, legacyTarget, menuOverrides, NO_MENU, menuFor, menusFromLegacy, menusUsingCategory, menuUsage, normalizeMenusData, pageTypeOf, resolveMenu, targetError, validateMenu, type MenuContext } from '../../src/features/menus/model'
import type { MenuItem, SiteMenu } from '../../src/features/menus/types'
import type { Category } from '../../src/features/taxonomy/types'
import { taxonomyReferences } from '../../src/features/taxonomy/usage'
import { normalizeCategory } from '../../src/features/taxonomy/model'
import { portadaReducer } from '../../src/features/portada/reducer'
import { createDemoData } from '../../src/features/portada/mockData'
import type { PortadaData } from '../../src/features/portada/types'

const cat = (id: string, name: string, slug: string, parentId: string | null = null, active = true, sortOrder = 0) =>
  ({ id, name, slug, parentId, active, sortOrder, description: '', image: '', imageAlt: '' }) as unknown as Category

const ctx: MenuContext = {
  categories: [cat('c-dep', 'Deportes', 'deportes'), cat('c-fut', 'Fútbol', 'futbol', 'c-dep', true, 1), cat('c-bas', 'Básquet', 'basquet', 'c-dep', true, 2), cat('c-old', 'Vieja', 'vieja', 'c-dep', false), cat('c-eco', 'Economía', 'economia')],
  pages: [
    { id: 'p-home', name: 'Home', slug: 'home', kind: 'page' },
    { id: 'p-esp', name: 'Especial elecciones', slug: 'elecciones', kind: 'page' },
  ],
}

const item = (id: string, target: MenuItem['target'], label = '', children: MenuItem[] = []): MenuItem => ({ id, label, target, children })
const menu = (items: MenuItem[], id = 'm1'): SiteMenu => ({ id, name: 'Principal', items, createdAt: '2026-10-01', updatedAt: '2026-10-01' })

describe('destinos de los elementos', () => {
  it('resuelve categorías, páginas, rutas y externos con el nombre por defecto', () => {
    const view = resolveMenu(
      menu([
        item('a', { kind: 'pagina', pageId: 'p-home' }, 'Inicio'),
        item('b', { kind: 'categoria', categoryId: 'c-eco', withChildren: false }),
        item('c', { kind: 'ruta', path: '/contacto' }, 'Contacto'),
        item('d', { kind: 'externo', url: 'https://tienda.example.com', newTab: true }, 'Tienda'),
        item('e', { kind: 'pagina', pageId: 'p-esp' }),
      ]),
      ctx,
    )
    expect(view.map((v) => [v.label, v.href, v.external, v.newTab])).toEqual([
      ['Inicio', '/', false, false],
      ['Economía', '/seccion/economia', false, false],
      ['Contacto', '/contacto', false, false],
      ['Tienda', 'https://tienda.example.com/', true, true],
      ['Especial elecciones', '/elecciones', false, false],
    ])
  })

  it('nunca dibuja un enlace roto o peligroso', () => {
    const view = resolveMenu(
      menu([
        item('a', { kind: 'externo', url: 'javascript:alert(1)', newTab: false }, 'Malo'),
        item('b', { kind: 'ruta', path: '//otro.example.com' }, 'Protocolo relativo'),
        item('c', { kind: 'categoria', categoryId: 'no-existe', withChildren: false }),
        item('d', { kind: 'categoria', categoryId: 'c-old', withChildren: false }),
        item('e', { kind: 'ruta', path: '/ok' }, 'Ok'),
      ]),
      ctx,
    )
    expect(view.map((v) => v.label)).toEqual(['Ok'])
    expect(targetError({ kind: 'ruta', path: '/con espacio' }, ctx)).toMatch(/sin espacios/)
    expect(targetError({ kind: 'externo', url: 'ftp://x.example.com', newTab: false }, ctx)).toMatch(/http/)
    expect(targetError({ kind: 'categoria', categoryId: 'c-old', withChildren: false }, ctx)).toMatch(/inactiva/)
  })

  it('suma las subcategorías activas en orden, después de los subelementos propios y sin repetir', () => {
    const [dep] = resolveMenu(menu([item('a', { kind: 'categoria', categoryId: 'c-dep', withChildren: true }, '', [item('x', { kind: 'categoria', categoryId: 'c-bas', withChildren: false }, 'Básquet hoy'), item('y', { kind: 'ruta', path: '/resultados' }, 'Resultados')])]), ctx)
    expect(dep.children.map((c) => [c.label, c.href])).toEqual([
      ['Básquet hoy', '/seccion/basquet'],
      ['Resultados', '/resultados'],
      ['Fútbol', '/seccion/futbol'],
    ])
  })

  it('valida nombre, destinos y textos', () => {
    const e = validateMenu({ ...menu([item('a', { kind: 'ruta', path: '/x' }), item('b', { kind: 'categoria', categoryId: '', withChildren: false })]), name: ' ' }, ctx)
    expect(Object.keys(e).sort()).toEqual(['a', 'b', 'name'])
    expect(e.a).toMatch(/texto/)
    expect(validateMenu(menu([item('a', { kind: 'categoria', categoryId: 'c-eco', withChildren: false })]), ctx)).toEqual({})
  })
})

describe('menú por tipo de página', () => {
  it('reconoce Home, secciones y otras páginas', () => {
    expect(pageTypeOf({ slug: 'home' })).toBe('home')
    expect(pageTypeOf({ slug: 'deportes', categoryId: 'c-dep' })).toBe('seccion')
    expect(pageTypeOf({ slug: 'elecciones' })).toBe('pagina')
  })

  it('cada tipo usa su menú; sin menú, nada', () => {
    const data = { schemaVersion: 1, menus: [menu([], 'm1'), menu([], 'm2')], assignments: { ...emptyAssignments('m1'), nota: 'm2', pagina: '' } }
    expect(menuFor(data, 'home')?.id).toBe('m1')
    expect(menuFor(data, 'nota')?.id).toBe('m2')
    expect(menuFor(data, 'pagina')).toBeUndefined()
    expect(menuUsage(data, 'm1')).toEqual(['home', 'seccion'])
  })
})

describe('datos guardados', () => {
  it('descarta lo que no sirve y nunca asigna un menú inexistente', () => {
    const d = normalizeMenusData(
      {
        menus: [
          { id: 'm1', name: 'Uno', items: [{ id: 'a', target: { kind: 'ruta', path: '/a' }, children: [{ id: 'b', target: { kind: 'ruta', path: '/b' }, children: [{ id: 'c', target: { kind: 'ruta', path: '/c' } }] }] }, { id: 'z', target: { kind: 'html', code: '<b>' } }] },
          { id: 'm1', name: 'Repetido' },
          { id: '<x>', name: 'Id inválido' },
        ],
        assignments: { home: 'm1', nota: 'no-existe' },
      },
      '2026-10-25',
    )
    expect(d.menus.map((m) => m.name)).toEqual(['Uno'])
    expect(d.menus[0].items).toHaveLength(1)
    // Un solo nivel de submenú.
    expect(d.menus[0].items[0].children[0].children).toEqual([])
    expect(d.assignments).toEqual({ home: 'm1', pagina: '', seccion: '', nota: '' })
  })
})

describe('primer uso: el menú de General', () => {
  it('convierte los enlaces de texto en destinos y lo usa en todos los tipos de página', () => {
    expect(legacyTarget('/', ctx)).toEqual({ kind: 'pagina', pageId: 'p-home' })
    expect(legacyTarget('/deportes', ctx)).toEqual({ kind: 'categoria', categoryId: 'c-dep', withChildren: false })
    expect(legacyTarget('/seccion/economia', ctx)).toEqual({ kind: 'categoria', categoryId: 'c-eco', withChildren: false })
    expect(legacyTarget('/elecciones', ctx)).toEqual({ kind: 'pagina', pageId: 'p-esp' })
    expect(legacyTarget('/contacto', ctx)).toEqual({ kind: 'ruta', path: '/contacto' })
    expect(legacyTarget('https://x.example.com', ctx)).toEqual({ kind: 'externo', url: 'https://x.example.com', newTab: true })
    const d = menusFromLegacy([{ label: 'Deportes', url: '/deportes' }, { label: 'Portada', url: '/' }], ctx, '2026-10-25')
    expect(d.assignments).toEqual(emptyAssignments('menu-principal'))
    // El texto igual al nombre queda vacío (sigue los cambios de nombre); el distinto se conserva.
    expect(d.menus[0].items.map((i) => i.label)).toEqual(['', 'Portada'])
    expect(menusFromLegacy([{ label: 'A', url: '/a' }], ctx, 'x')).toEqual(menusFromLegacy([{ label: 'A', url: '/a' }], ctx, 'x'))
  })
})

describe('referencias a categorías', () => {
  it('un menú que enlaza a la categoría (también en un submenú) impide borrarla sin cambiarlo', () => {
    const m = menu([item('a', { kind: 'ruta', path: '/x' }, 'X', [item('b', { kind: 'categoria', categoryId: 'c-fut', withChildren: false })])])
    expect(menusUsingCategory([m], 'c-fut')).toHaveLength(1)
    expect(taxonomyReferences('category', 'c-fut', { notes: [], portada: { pages: [], objects: {} }, templates: [], menus: [m] })).toEqual(['Menú “Principal”'])
    expect(taxonomyReferences('category', 'c-eco', { notes: [], portada: { pages: [], objects: {} }, templates: [], menus: [m] })).toEqual([])
  })
})

describe('menú de una sección o de una página', () => {
  const data = { schemaVersion: 1, menus: [menu([], 'm-gen'), menu([], 'm-cul'), menu([], 'm-esp')], assignments: emptyAssignments('m-gen') }
  const cats = [cat('c-cul', 'Cultura', 'cultura'), cat('c-cine', 'Cine', 'cine', 'c-cul'), cat('c-teatro', 'Teatro', 'teatro', 'c-cul')].map((c) => (c.id === 'c-cul' ? { ...c, menuId: 'm-cul' } : c.id === 'c-teatro' ? { ...c, menuId: NO_MENU } : c))

  it('prioridad: página > categoría (propia o heredada) > tipo de página', () => {
    expect(chooseMenu(data, { pageType: 'seccion', categoryId: 'c-cul' }, cats)).toMatchObject({ source: 'categoria', menu: { id: 'm-cul' } })
    // Cine no eligió: hereda el de Cultura.
    const cine = chooseMenu(data, { pageType: 'seccion', categoryId: 'c-cine' }, cats)
    expect(cine).toMatchObject({ source: 'categoria', menu: { id: 'm-cul' } })
    expect(choiceLabel(cine, { pageType: 'seccion' })).toBe('Heredar: “Principal” (de Cultura)')
    // Teatro eligió “Sin menú”.
    expect(chooseMenu(data, { pageType: 'seccion', categoryId: 'c-teatro' }, cats).menu).toBeUndefined()
    // La página de Portada de Cultura con menú propio gana; sin menú propio, el de su categoría.
    expect(chooseMenu(data, { pageType: 'seccion', page: { categoryId: 'c-cul', menuId: 'm-esp' } }, cats)).toMatchObject({ source: 'pagina', menu: { id: 'm-esp' } })
    expect(chooseMenu(data, { pageType: 'seccion', page: { categoryId: 'c-cine' } }, cats).menu?.id).toBe('m-cul')
    // Sin nada: el del tipo de página. Las notas no toman el de su sección.
    expect(chooseMenu(data, { pageType: 'nota' }, cats)).toMatchObject({ source: 'tipo', menu: { id: 'm-gen' } })
  })

  it('un menú que ya no existe se ignora y se hereda', () => {
    expect(chooseMenu(data, { pageType: 'pagina', page: { menuId: 'borrado' } }, cats)).toMatchObject({ source: 'tipo', menu: { id: 'm-gen' } })
    expect(chooseMenu(data, { pageType: 'seccion', categoryId: 'c-x' }, [{ ...cat('c-x', 'X', 'x'), menuId: 'borrado' }])).toMatchObject({ source: 'tipo' })
  })

  it('sabe qué categorías y páginas eligieron un menú (para no borrarlo)', () => {
    const ctx2: MenuContext = { categories: cats, pages: [{ id: 'p1', name: 'Especial', slug: 'especial', kind: 'page', menuId: 'm-cul' }] }
    expect(menuOverrides('m-cul', ctx2)).toEqual(['la categoría “Cultura”', 'la página “Especial”'])
    expect(menuOverrides('m-gen', ctx2)).toEqual([])
  })

  it('se guarda en la categoría y en la página', () => {
    expect(normalizeCategory({ id: 'c1', name: 'Cultura', menuId: 'm-cul' }, 'x')?.menuId).toBe('m-cul')
    expect(normalizeCategory({ id: 'c1', name: 'Cultura', menuId: '<x>' }, 'x')?.menuId).toBeUndefined()
    const d0 = createDemoData() as PortadaData
    const page = d0.pages[0]
    const d1 = portadaReducer(d0, { type: 'setPageMenu', pageId: page.id, menuId: 'm-esp' })
    expect(d1.pages[0].menuId).toBe('m-esp')
    expect('menuId' in portadaReducer(d1, { type: 'setPageMenu', pageId: page.id, menuId: '' }).pages[0]).toBe(false)
  })
})
