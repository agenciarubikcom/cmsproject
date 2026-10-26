// Opciones de los filtros del motor de selección (ADR 0012 y 0017): categorías en orden de árbol
// (“Padre › Hija”), tags por nombre y autores (usuarios). También la función que pone nombre a los
// ids guardados en un filtro (para los resúmenes).
import { useMemo } from 'react'
import { filterLabeler, selectionOptions, type FilterLabel, type SelectionOptions } from '../contenidos/selection'
import { useUsuarios } from '../usuarios/usuariosStoreContext'
import { categoryPath, categoryTree } from './model'
import { useTaxonomy } from './taxonomyStoreContext'

export function useSelectionOptions(): { options: SelectionOptions; labelOf: FilterLabel } {
  const { categories, tags, index } = useTaxonomy()
  const { users } = useUsuarios()
  return useMemo(() => {
    const cats = categoryTree(categories).map(({ category }) => ({ id: category.id, label: categoryPath(index, category.id), active: category.active }))
    const authors = users.map((u) => ({ id: u.id, name: u.name, active: u.status !== 'bloqueado' }))
    const options = selectionOptions(authors, { categories: cats, tags })
    return { options, labelOf: filterLabeler(options) }
  }, [users, categories, tags, index])
}
