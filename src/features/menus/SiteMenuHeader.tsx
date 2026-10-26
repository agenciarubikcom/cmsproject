import type { ComponentProps } from 'react'
import { SiteHeader } from '../general/site/SiteChrome'
import { useSiteMenu } from './menusStoreContext'
import type { MenuSubject } from './model'

/**
 * Cabecera del sitio con el menú de la página (Menús, ADR 0022): el de la página de Portada, si eligió
 * uno; si no, el de su categoría (propio o heredado); si no, el del tipo de página.
 */
export function SiteMenuHeader({ pageType, page, categoryId, ...props }: Omit<ComponentProps<typeof SiteHeader>, 'menu'> & MenuSubject) {
  return <SiteHeader {...props} menu={useSiteMenu({ pageType, page, categoryId })} />
}
