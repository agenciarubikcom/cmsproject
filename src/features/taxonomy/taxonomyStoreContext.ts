import { createContext, useContext } from 'react'
import type { TaxonomyErrors } from './model'
import type { Category, Tag, TaxonomyIndex, TaxonomyKind, TaxonomyReview } from './types'

export interface TaxonomyStore {
  categories: Category[]
  tags: Tag[]
  review: TaxonomyReview[]
  index: TaxonomyIndex
  /** Crea o reemplaza (valida igual que el formulario). Devuelve los errores si no se pudo. */
  saveCategory: (c: Category) => Promise<{ ok: true } | { ok: false; errors: TaxonomyErrors }>
  saveTag: (t: Tag) => Promise<{ ok: true } | { ok: false; errors: TaxonomyErrors }>
  /** Tag nuevo desde el editor de notas: mismas validaciones que el módulo Tags. */
  createTag: (name: string) => Promise<{ ok: true; tag: Tag } | { ok: false; error: string; existing?: Tag }>
  setActive: (kind: TaxonomyKind, id: string, active: boolean) => Promise<boolean>
  /** Mueve una categoría entre sus hermanas (orden editorial). */
  moveCategory: (id: string, delta: -1 | 1) => Promise<boolean>
  /**
   * Elimina. Las relaciones (notas, subcategorías, filtros) las resuelve antes la pantalla: acá solo
   * se pasa la categoría padre que reciben las hijas.
   */
  deleteCategory: (id: string) => Promise<boolean>
  deleteTag: (id: string) => Promise<boolean>
  /** Quita un aviso de posible duplicado (“son distintos” o ya resuelto). */
  dismissReview: (reviewId: string) => Promise<boolean>
  /**
   * Agrega las categorías (y, si se pide, los tags) de ejemplo que falten, porque los usan los datos
   * de ejemplo en uso. Portada de ejemplo solo usa categorías; las notas de ejemplo, ambas.
   */
  ensureDemo: (opts?: { tags?: boolean }) => Promise<void>
}

export const TaxonomyContext = createContext<TaxonomyStore | null>(null)

export function useTaxonomy(): TaxonomyStore {
  const ctx = useContext(TaxonomyContext)
  if (!ctx) throw new Error('useTaxonomy debe usarse dentro de TaxonomyStoreProvider')
  return ctx
}
