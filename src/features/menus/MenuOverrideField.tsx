// Menú propio de una categoría o de una página de Portada (ADR 0022). Vacío = heredar: el de la
// categoría superior más cercana que eligió uno o, si ninguna, el del tipo de página.
import { Link } from 'react-router-dom'
import { Select } from '../../components/ui/Field'
import { useMenus } from './menusStoreContext'
import { chooseMenu, choiceLabel, NO_MENU, type MenuSubject } from './model'
import type { Category } from '../taxonomy/types'

export function MenuOverrideSelect({
  value,
  onChange,
  subject,
  categories,
  ...rest
}: {
  value: string | undefined
  onChange: (menuId: string | undefined) => void
  /** La página, sin su propio menú (para mostrar lo que heredaría). */
  subject: MenuSubject
  /** Categorías a usar para heredar (en el formulario de una categoría, con los cambios sin guardar). */
  categories?: Category[]
  id?: string
  className?: string
  'aria-label'?: string
  'data-testid'?: string
}) {
  const { data, context } = useMenus()
  const inherited = chooseMenu(data, subject, categories ?? context.categories)
  const missing = Boolean(value) && value !== NO_MENU && !data.menus.some((m) => m.id === value)
  return (
    <Select value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)} {...rest}>
      <option value="">{choiceLabel(inherited, subject)}</option>
      {missing && <option value={value}>(menú eliminado: se hereda)</option>}
      {data.menus.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
      <option value={NO_MENU}>Sin menú</option>
    </Select>
  )
}

export function MenusLink() {
  return (
    <Link to="/menus" className="font-medium text-primary hover:underline">
      Menús
    </Link>
  )
}
