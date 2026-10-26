// Selector de categoría (ADR 0012): en orden de árbol, con “Padre › Hija”. Para asignar se ofrecen
// las activas; la que ya tiene el valor se conserva aunque esté inactiva (marcada).
import type { SelectHTMLAttributes } from 'react'
import { Select } from '../../components/ui/Field'
import { categoryPath, categoryTree } from './model'
import { useTaxonomy } from './taxonomyStoreContext'

type Props = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'> & {
  value: string
  onChange: (id: string) => void
  /** Texto de la opción vacía (si no se pasa, no hay opción vacía). */
  emptyLabel?: string
  /** true: también las inactivas (filtros). false: solo activas + el valor actual (asignar). */
  includeInactive?: boolean
  /** Solo estas categorías (secciones asignadas a la sesión, ADR 0017) + el valor actual. null = todas. */
  only?: ReadonlySet<string> | null
}

export function CategorySelect({ value, onChange, emptyLabel, includeInactive = false, only = null, ...rest }: Props) {
  const { categories, index } = useTaxonomy()
  const options = categoryTree(categories).filter(({ category }) => category.id === value || ((includeInactive || category.active) && (!only || only.has(category.id))))
  const missing = Boolean(value) && !index.categories.has(value)
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
      {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
      {missing && <option value={value}>(categoría eliminada)</option>}
      {options.map(({ category }) => (
        <option key={category.id} value={category.id}>
          {categoryPath(index, category.id)}
          {category.active ? '' : ' (inactiva)'}
        </option>
      ))}
    </Select>
  )
}
