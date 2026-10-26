// Menús del sitio (ADR 0022): listas de enlaces con nombre que la cabecera del sitio dibuja según el
// tipo de página. Cada elemento apunta a una categoría (por id, ADR 0012), a una página de Portada
// (por id), a una ruta interna del sitio o a una URL externa. Nunca se guarda HTML.

/** Destino de un elemento del menú. */
export type MenuTarget =
  /** Sección del sitio. Con `withChildren`, sus subcategorías activas se muestran como submenú. */
  | { kind: 'categoria'; categoryId: string; withChildren: boolean }
  /** Página armada en Portada (Home, especiales…). */
  | { kind: 'pagina'; pageId: string }
  /** Ruta interna del sitio que no es una página de Portada (p. ej. /contacto). */
  | { kind: 'ruta'; path: string }
  /** Dirección http(s) de otro sitio. */
  | { kind: 'externo'; url: string; newTab: boolean }
  /** Buscador del sitio (ADR 0032): lleva a /buscar. Como ícono (lupa) o como caja para escribir. */
  | { kind: 'buscador'; display: 'icono' | 'caja'; placeholder: string }

export type MenuTargetKind = MenuTarget['kind']

export interface MenuItem {
  id: string
  /** Texto del enlace. Vacío en categorías y páginas = el nombre de la categoría o de la página. */
  label: string
  target: MenuTarget
  /** Submenú (un solo nivel: los elementos de un submenú no tienen hijos). */
  children: MenuItem[]
}

export interface SiteMenu {
  id: string
  name: string
  items: MenuItem[]
  createdAt: string
  updatedAt: string
}

/** Tipos de página del sitio que pueden tener su propio menú. */
export type MenuPageType = 'home' | 'pagina' | 'seccion' | 'nota'

/** Menú de cada tipo de página: id del menú, o '' para no mostrar navegación. */
export type MenuAssignments = Record<MenuPageType, string>

export interface MenusData {
  schemaVersion: number
  menus: SiteMenu[]
  assignments: MenuAssignments
}

/** Elemento listo para dibujar: texto y destino ya resueltos y validados. */
export interface MenuLinkView {
  id: string
  label: string
  href: string
  external: boolean
  newTab: boolean
  children: MenuLinkView[]
  /** Solo el buscador: cómo se muestra (el texto, `label`, es su nombre accesible). */
  search?: { display: 'icono' | 'caja'; placeholder: string }
}
