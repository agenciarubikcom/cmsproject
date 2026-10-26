// Reglas de los menús del sitio (ADR 0022). Funciones puras, sin React: normalizar lo guardado,
// validar, resolver cada elemento a un enlace seguro y elegir el menú de cada tipo de página.
import { uid } from '../../lib/ids'
import { safeExternalUrl } from '../portada/blockDesign'
import type { Page } from '../portada/types'
import { childrenOf } from '../taxonomy/model'
import type { Category } from '../taxonomy/types'
import type { MenuAssignments, MenuItem, MenuLinkView, MenuPageType, MenusData, MenuTarget, MenuTargetKind, SiteMenu } from './types'

export const MENUS_SCHEMA_VERSION = 1

export const MENU_LIMITS = { menus: 20, name: 60, label: 60, items: 12, children: 12, path: 200, placeholder: 60 } as const

export const MENU_PAGE_TYPES: Record<MenuPageType, { label: string; description: string }> = {
  home: { label: 'Home', description: 'La portada principal del sitio.' },
  pagina: { label: 'Otras páginas de Portada', description: 'Especiales y páginas armadas en Portada que no son de una sección.' },
  seccion: { label: 'Secciones', description: 'Páginas de una categoría, de Portada o de Diseño de secciones.' },
  nota: { label: 'Notas', description: 'La página de cada noticia.' },
}

export const MENU_PAGE_TYPE_ORDER: MenuPageType[] = ['home', 'pagina', 'seccion', 'nota']

export const MENU_TARGETS: Record<MenuTargetKind, { label: string; hint: string }> = {
  categoria: { label: 'Categoría', hint: 'Lleva a la página de la sección. Puede sumar sus subcategorías como submenú.' },
  pagina: { label: 'Página de Portada', hint: 'Home o una página armada en Portada.' },
  ruta: { label: 'Enlace interno', hint: 'Una dirección de este sitio que empieza con “/”, por ejemplo /contacto.' },
  externo: { label: 'Enlace externo', hint: 'Una dirección http o https de otro sitio.' },
  buscador: { label: 'Buscador', hint: 'Lleva a la búsqueda del sitio (/buscar), como ícono o como caja para escribir. Uno por menú, en el primer nivel.' },
}

/** Lo que hace falta para resolver y validar los destinos. */
export interface MenuContext {
  categories: Category[]
  pages: Pick<Page, 'id' | 'name' | 'slug' | 'kind' | 'categoryId' | 'menuId'>[]
}

/** Valor de `menuId` (página o categoría) para no mostrar navegación. Vacío = heredar. */
export const NO_MENU = 'ninguno'

// Ruta del sitio: empieza con una sola barra y usa solo caracteres de URL (sin espacios ni esquemas).
const SITE_PATH = /^\/(?!\/)[A-Za-z0-9\-._~/?#=&%+]*$/
const ID = /^[A-Za-z0-9_-]{1,80}$/

export function emptyTarget(kind: MenuTargetKind): MenuTarget {
  if (kind === 'categoria') return { kind, categoryId: '', withChildren: false }
  if (kind === 'pagina') return { kind, pageId: '' }
  if (kind === 'ruta') return { kind, path: '/' }
  if (kind === 'buscador') return { kind, display: 'icono', placeholder: '' }
  return { kind, url: '', newTab: true }
}

export function newMenuItem(kind: MenuTargetKind = 'categoria'): MenuItem {
  return { id: uid('mnu-item'), label: '', target: emptyTarget(kind), children: [] }
}

export function newMenu(name: string, now: string): SiteMenu {
  return { id: uid('menu'), name: name.slice(0, MENU_LIMITS.name), items: [], createdAt: now, updatedAt: now }
}

export function emptyAssignments(menuId = ''): MenuAssignments {
  return { home: menuId, pagina: menuId, seccion: menuId, nota: menuId }
}

// ---------------------------------------------------------------------------
// Normalización (lo guardado o importado puede venir alterado)
// ---------------------------------------------------------------------------

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

function normalizeTarget(raw: unknown): MenuTarget | null {
  const r = obj(raw)
  switch (r.kind) {
    case 'categoria':
      return { kind: 'categoria', categoryId: str(r.categoryId, 80), withChildren: r.withChildren === true }
    case 'pagina':
      return { kind: 'pagina', pageId: str(r.pageId, 80) }
    case 'ruta':
      return { kind: 'ruta', path: str(r.path, MENU_LIMITS.path) }
    case 'externo':
      return { kind: 'externo', url: str(r.url, 2048), newTab: r.newTab !== false }
    case 'buscador':
      return { kind: 'buscador', display: r.display === 'caja' ? 'caja' : 'icono', placeholder: str(r.placeholder, MENU_LIMITS.placeholder) }
    default:
      return null
  }
}

function normalizeItem(raw: unknown, depth: number, ids: Set<string>): MenuItem | null {
  const r = obj(raw)
  const target = normalizeTarget(r.target)
  if (!target) return null
  let id = typeof r.id === 'string' && ID.test(r.id) ? r.id : uid('mnu-item')
  if (ids.has(id)) id = uid('mnu-item')
  ids.add(id)
  const children =
    depth === 0 && Array.isArray(r.children)
      ? r.children
          .slice(0, MENU_LIMITS.children)
          .map((c) => normalizeItem(c, 1, ids))
          .filter((c): c is MenuItem => c !== null)
      : []
  return { id, label: str(r.label, MENU_LIMITS.label), target, children }
}

export function normalizeMenu(raw: unknown, now: string): SiteMenu | null {
  const r = obj(raw)
  if (typeof r.id !== 'string' || !ID.test(r.id)) return null
  const ids = new Set<string>()
  const items = (Array.isArray(r.items) ? r.items : [])
    .slice(0, MENU_LIMITS.items)
    .map((i) => normalizeItem(i, 0, ids))
    .filter((i): i is MenuItem => i !== null)
  return {
    id: r.id,
    name: str(r.name, MENU_LIMITS.name).trim() || 'Menú sin nombre',
    items,
    createdAt: str(r.createdAt, 40) || now,
    updatedAt: str(r.updatedAt, 40) || now,
  }
}

/** Datos guardados → datos usables (menús repetidos o rotos se descartan; asignaciones a menús que no existen, sin menú). */
export function normalizeMenusData(raw: unknown, now: string): MenusData {
  const r = obj(raw)
  const seen = new Set<string>()
  const menus = (Array.isArray(r.menus) ? r.menus : [])
    .slice(0, MENU_LIMITS.menus)
    .map((m) => normalizeMenu(m, now))
    .filter((m): m is SiteMenu => m !== null && !seen.has(m.id) && Boolean(seen.add(m.id)))
  const a = obj(r.assignments)
  const assignments = emptyAssignments()
  for (const t of MENU_PAGE_TYPE_ORDER) assignments[t] = typeof a[t] === 'string' && menus.some((m) => m.id === a[t]) ? (a[t] as string) : ''
  return { schemaVersion: MENUS_SCHEMA_VERSION, menus, assignments }
}

// ---------------------------------------------------------------------------
// Destinos: nombre, enlace y validación
// ---------------------------------------------------------------------------

const pageHref = (page: Pick<Page, 'slug'>) => (page.slug === 'home' ? '/' : `/${page.slug}`)
const categoryHref = (c: Pick<Category, 'slug'>) => `/seccion/${c.slug}`

/** Nombre que se muestra si el elemento no tiene texto propio. */
export function defaultLabel(target: MenuTarget, ctx: MenuContext): string {
  if (target.kind === 'categoria') return ctx.categories.find((c) => c.id === target.categoryId)?.name ?? ''
  if (target.kind === 'pagina') return ctx.pages.find((p) => p.id === target.pageId && p.kind === 'page')?.name ?? ''
  if (target.kind === 'buscador') return 'Buscar'
  return ''
}

export function itemLabel(item: MenuItem, ctx: MenuContext): string {
  return item.label.trim() || defaultLabel(item.target, ctx)
}

/** Motivo por el que el destino no sirve, o null. */
export function targetError(target: MenuTarget, ctx: MenuContext): string | null {
  switch (target.kind) {
    case 'categoria': {
      const c = ctx.categories.find((x) => x.id === target.categoryId)
      if (!target.categoryId) return 'Elegí la categoría.'
      if (!c) return 'La categoría ya no existe: elegí otra.'
      return c.active ? null : 'La categoría está inactiva: no se mostraría.'
    }
    case 'pagina':
      if (!target.pageId) return 'Elegí la página.'
      return ctx.pages.some((p) => p.id === target.pageId && p.kind === 'page') ? null : 'La página ya no existe: elegí otra.'
    case 'ruta':
      return SITE_PATH.test(target.path) ? null : 'Escribí una dirección de este sitio que empiece con “/” (por ejemplo, /contacto), sin espacios.'
    case 'externo':
      if (!target.url.trim()) return 'Escribí la dirección.'
      return safeExternalUrl(target.url.trim()) ? null : 'La dirección no es válida. Usá una dirección http o https completa.'
    case 'buscador':
      return null
  }
}

/** Errores de un menú: por id de elemento, más `name` si falta el nombre. */
export function validateMenu(menu: SiteMenu, ctx: MenuContext): Record<string, string> {
  const e: Record<string, string> = {}
  if (!menu.name.trim()) e.name = 'Poné un nombre al menú.'
  if (menu.items.length > MENU_LIMITS.items) e.name = `Hasta ${MENU_LIMITS.items} elementos de primer nivel.`
  const check = (item: MenuItem) => {
    const err = targetError(item.target, ctx) ?? (itemLabel(item, ctx) ? null : 'Escribí el texto del enlace.')
    if (err) e[item.id] = err
  }
  for (const item of menu.items) {
    check(item)
    if (item.children.length > MENU_LIMITS.children) e[item.id] = `Hasta ${MENU_LIMITS.children} elementos en un submenú.`
    item.children.forEach(check)
    for (const c of item.children) if (c.target.kind === 'buscador') e[c.id] = 'El buscador va en el primer nivel del menú, no en un submenú.'
    if (item.target.kind === 'buscador' && item.children.length) e[item.id] = 'El buscador no lleva submenú: quitá sus elementos.'
  }
  // Un solo buscador por menú.
  menu.items.filter((i) => i.target.kind === 'buscador').slice(1).forEach((i) => (e[i.id] = 'Ya hay un buscador en este menú.'))
  return e
}

function hrefOf(target: MenuTarget, ctx: MenuContext): { href: string; external: boolean; newTab: boolean } | null {
  if (targetError(target, ctx)) return null
  switch (target.kind) {
    case 'categoria':
      return { href: categoryHref(ctx.categories.find((c) => c.id === target.categoryId)!), external: false, newTab: false }
    case 'pagina':
      return { href: pageHref(ctx.pages.find((p) => p.id === target.pageId)!), external: false, newTab: false }
    case 'ruta':
      return { href: target.path, external: false, newTab: false }
    case 'externo':
      return { href: safeExternalUrl(target.url.trim())!, external: true, newTab: target.newTab }
    case 'buscador':
      return { href: '/buscar', external: false, newTab: false }
  }
}

function resolveItem(item: MenuItem, ctx: MenuContext, depth: number): MenuLinkView | null {
  const link = hrefOf(item.target, ctx)
  const label = itemLabel(item, ctx)
  if (!link || !label) return null
  // El buscador: solo en el primer nivel y sin submenú.
  if (item.target.kind === 'buscador') return depth === 0 ? { id: item.id, label, ...link, children: [], search: { display: item.target.display, placeholder: item.target.placeholder } } : null
  const own = depth === 0 ? item.children.map((c) => resolveItem(c, ctx, 1)).filter((c): c is MenuLinkView => c !== null) : []
  // Subcategorías activas de la categoría, después de los subelementos propios y sin repetir destinos.
  const auto =
    depth === 0 && item.target.kind === 'categoria' && item.target.withChildren
      ? childrenOf(ctx.categories, item.target.categoryId)
          .filter((c) => c.active)
          .map((c): MenuLinkView => ({ id: `${item.id}-${c.id}`, label: c.name, href: categoryHref(c), external: false, newTab: false, children: [] }))
          .filter((c) => !own.some((o) => o.href === c.href))
      : []
  return { id: item.id, label, ...link, children: [...own, ...auto] }
}

/** El menú listo para dibujar. Los elementos sin destino válido no se muestran (nunca un enlace roto o peligroso). */
export function resolveMenu(menu: SiteMenu | undefined, ctx: MenuContext): MenuLinkView[] {
  return menu ? menu.items.map((i) => resolveItem(i, ctx, 0)).filter((i): i is MenuLinkView => i !== null) : []
}

// ---------------------------------------------------------------------------
// Tipos de página
// ---------------------------------------------------------------------------

/** Tipo de una página de Portada: Home, de una sección (si tiene categoría) u otra. */
export function pageTypeOf(page: Pick<Page, 'slug' | 'categoryId'>): MenuPageType {
  if (page.slug === 'home') return 'home'
  return page.categoryId ? 'seccion' : 'pagina'
}

export function menuFor(data: MenusData, type: MenuPageType): SiteMenu | undefined {
  return data.menus.find((m) => m.id === data.assignments[type])
}

/** Qué página se dibuja: su tipo y, si las hay, la página de Portada y la categoría. */
export interface MenuSubject {
  pageType: MenuPageType
  page?: Pick<Page, 'menuId' | 'categoryId'>
  /** Categoría de la página (si no se pasa, la de `page`). */
  categoryId?: string
}

export type MenuChoice =
  | { source: 'pagina'; menu: SiteMenu | undefined }
  | { source: 'categoria'; menu: SiteMenu | undefined; from: Category }
  | { source: 'tipo'; menu: SiteMenu | undefined }

/**
 * Menú de una página. Prioridad: el de la página de Portada > el de su categoría (propio o heredado
 * de la superior más cercana que eligió uno) > el del tipo de página. `NO_MENU` = sin navegación; un
 * menú que ya no existe se ignora (se hereda).
 */
export function chooseMenu(data: MenusData, subject: MenuSubject, categories: Category[]): MenuChoice {
  const pick = (id: string | undefined): { menu: SiteMenu | undefined } | null => {
    if (!id) return null
    if (id === NO_MENU) return { menu: undefined }
    const menu = data.menus.find((m) => m.id === id)
    return menu ? { menu } : null
  }
  const own = pick(subject.page?.menuId)
  if (own) return { source: 'pagina', ...own }
  const byId = new Map(categories.map((c) => [c.id, c]))
  const seen = new Set<string>()
  let c = byId.get(subject.categoryId ?? subject.page?.categoryId ?? '')
  while (c && !seen.has(c.id)) {
    seen.add(c.id)
    const chosen = pick(c.menuId)
    if (chosen) return { source: 'categoria', ...chosen, from: c }
    c = c.parentId ? byId.get(c.parentId) : undefined
  }
  return { source: 'tipo', menu: menuFor(data, subject.pageType) }
}

/** Texto de lo que se hereda (para la opción vacía de los selectores). */
export function choiceLabel(choice: MenuChoice, subject: MenuSubject): string {
  const name = choice.menu ? `“${choice.menu.name}”` : 'sin menú'
  if (choice.source === 'categoria') return `Heredar: ${name} (de ${choice.from.name})`
  return `Heredar: ${name} (el de ${MENU_PAGE_TYPES[subject.pageType].label})`
}

/** Categorías y páginas de Portada que eligieron un menú (para no dejar borrarlo sin cambiarlas). */
export function menuOverrides(menuId: string, ctx: MenuContext): string[] {
  return [
    ...ctx.categories.filter((c) => c.menuId === menuId).map((c) => `la categoría “${c.name}”`),
    ...ctx.pages.filter((p) => p.kind === 'page' && p.menuId === menuId).map((p) => `la página “${p.name}”`),
  ]
}

/** Tipos de página que usan un menú. */
export function menuUsage(data: MenusData, menuId: string): MenuPageType[] {
  return MENU_PAGE_TYPE_ORDER.filter((t) => data.assignments[t] === menuId)
}

/** Menús que enlazan a una categoría (para no dejar borrarla sin cambiarlos, ADR 0012). */
export function menusUsingCategory(menus: SiteMenu[], categoryId: string): SiteMenu[] {
  const uses = (i: MenuItem): boolean => (i.target.kind === 'categoria' && i.target.categoryId === categoryId) || i.children.some(uses)
  return menus.filter((m) => m.items.some(uses))
}

// ---------------------------------------------------------------------------
// Primer uso: el menú que estaba en General pasa a ser el menú principal
// ---------------------------------------------------------------------------

/** Convierte un enlace de texto libre (General › Cabecera) en un elemento con destino. */
export function legacyTarget(url: string, ctx: MenuContext): MenuTarget {
  const u = url.trim()
  if (/^https?:\/\//i.test(u)) return { kind: 'externo', url: u, newTab: true }
  const path = u.startsWith('/') ? u : `/${u}`
  const slug = path.replace(/^\/(seccion\/)?/, '').replace(/\/$/, '')
  if (path === '/') {
    const home = ctx.pages.find((p) => p.slug === 'home' && p.kind === 'page')
    if (home) return { kind: 'pagina', pageId: home.id }
  }
  const category = slug && ctx.categories.find((c) => c.slug === slug)
  if (category) return { kind: 'categoria', categoryId: category.id, withChildren: false }
  const page = slug && ctx.pages.find((p) => p.slug === slug && p.kind === 'page')
  if (page) return { kind: 'pagina', pageId: page.id }
  return { kind: 'ruta', path }
}

export function menusFromLegacy(links: { id?: string; label: string; url: string }[], ctx: MenuContext, now: string): MenusData {
  const menu = newMenu('Menú principal', now)
  menu.id = 'menu-principal'
  // Ids estables (el menú se recalcula hasta que se guarda por primera vez).
  menu.items = links.slice(0, MENU_LIMITS.items).map((l, i) => {
    const target = legacyTarget(l.url, ctx)
    // Si el texto coincide con el nombre de la categoría o página, queda vacío para seguir sus cambios de nombre.
    const label = l.label.trim() === defaultLabel(target, ctx) ? '' : l.label.trim().slice(0, MENU_LIMITS.label)
    return { id: `mnu-item-${i + 1}`, label, target, children: [] }
  })
  return { schemaVersion: MENUS_SCHEMA_VERSION, menus: [menu], assignments: emptyAssignments(menu.id) }
}
