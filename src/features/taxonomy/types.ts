// Categorías y tags como entidades editoriales (ADR 0012). Las notas, Portada y los filtros del motor
// de selección los referencian por id; el nombre se resuelve al mostrar.

export interface Category {
  /** Id estable (utilidad central `uid`; las de ejemplo, `cat-001`…). */
  id: string
  name: string
  /** Único dentro del medio. Se genera del nombre y se puede editar. */
  slug: string
  /** Texto plano (sin HTML). */
  description: string
  /** Imagen opcional: URL https o archivo validado (data URI), como el resto del proyecto. */
  image: string
  imageAlt: string
  /** Categoría padre (null = de primer nivel). Nunca forma ciclos. */
  parentId: string | null
  /** Inactiva: no se ofrece para asignar; las notas que la tienen la conservan. */
  active: boolean
  /** Orden editorial entre hermanas (menor primero). */
  sortOrder: number
  seoTitle: string
  seoDescription: string
  /**
   * Plantilla de la página de la sección (Diseño de secciones, ADR 0020). Vacía: hereda la de la
   * categoría superior o, si ninguna eligió, la predeterminada de secciones.
   */
  templateId?: string
  /**
   * Menú de las páginas de esta sección (Menús, ADR 0022): id de un menú o `ninguno`. Vacío: hereda el
   * de la categoría superior o, si ninguna eligió, el de las secciones.
   */
  menuId?: string
  createdAt: string
  updatedAt: string
}

export interface Tag {
  id: string
  name: string
  slug: string
  description: string
  image: string
  imageAlt: string
  active: boolean
  createdAt: string
  updatedAt: string
}

export type TaxonomyKind = 'category' | 'tag'

/**
 * Posible duplicado que hay que revisar a mano (p. ej. dos nombres distintos con la misma dirección,
 * como “Educación” y “educacion”). La migración nunca los fusiona sola.
 */
export interface TaxonomyReview {
  id: string
  kind: TaxonomyKind
  ids: string[]
  reason: string
  createdAt: string
}

export interface TaxonomyData {
  schemaVersion: number
  categories: Category[]
  tags: Tag[]
  review: TaxonomyReview[]
}

/** Búsqueda rápida por id (la arma el store; la usan Contenidos y las pantallas). */
export interface TaxonomyIndex {
  categories: ReadonlyMap<string, Category>
  tags: ReadonlyMap<string, Tag>
}
