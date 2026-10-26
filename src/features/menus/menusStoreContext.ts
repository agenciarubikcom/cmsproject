import { createContext, useContext } from 'react'
import type { MenuContext, MenuSubject } from './model'
import type { MenuLinkView, MenuPageType, MenusData, SiteMenu } from './types'

export interface MenusStore {
  data: MenusData
  /** Categorías y páginas para resolver y validar los destinos. */
  context: MenuContext
  /** false mientras el menú principal sale del de General y todavía no se guardó nada. */
  saved: boolean
  /** Menú listo para la cabecera del sitio en una página (página > categoría > tipo). */
  siteMenu: (subject: MenuSubject) => MenuLinkView[]
  /** Crea o reemplaza un menú (valida antes quien llama). */
  saveMenu: (menu: SiteMenu) => Promise<boolean>
  createMenu: (name: string) => Promise<SiteMenu | null>
  duplicateMenu: (id: string) => Promise<SiteMenu | null>
  /** No borra un menú que usa algún tipo de página, categoría o página de Portada. */
  deleteMenu: (id: string) => Promise<boolean>
  setAssignment: (type: MenuPageType, menuId: string) => Promise<boolean>
}

export const MenusContext = createContext<MenusStore | null>(null)

export function useMenus(): MenusStore {
  const ctx = useContext(MenusContext)
  if (!ctx) throw new Error('useMenus debe usarse dentro de MenusStoreProvider')
  return ctx
}

/** Menú listo para la cabecera del sitio en una página. Sin menú: lista vacía. */
export function useSiteMenu(subject: MenuSubject): MenuLinkView[] {
  return useMenus().siteMenu(subject)
}
