// DATOS DE DEMOSTRACIÓN: las categorías (secciones) y los tags que usan las notas y la Portada de
// ejemplo, con ids fijos (como `nota-001`). Así lo de ejemplo apunta siempre a lo mismo, aunque un
// módulo esté guardado y otro no. Los datos propios del medio usan ids de la utilidad central.
import { TAXONOMY_SCHEMA_VERSION, toSlug } from './model'
import type { Category, Tag, TaxonomyData } from './types'

/** Secciones del sitio de demostración, en su orden editorial. */
export const DEMO_CATEGORY_NAMES = ['Ciudad', 'Economía', 'Ciencia', 'Cultura', 'Deportes'] as const

/** Tags que usan las notas de demostración (en orden de aparición). */
export const DEMO_TAG_NAMES = [
  'Valdemora', 'Parques', 'Lectura', 'Cooperativas', 'Agro', 'Arenales', 'Astronomía', 'Educación', 'Costa Bruma', 'Cine',
  'Festivales', 'Fútbol', 'Transporte', 'Pagos digitales', 'Biodiversidad', 'Música', 'Atletismo', 'Reciclaje', 'Libros', 'Ferias',
  'Exportaciones', 'Clima', 'Básquet', 'Natación', 'Turismo', 'Teatro', 'Arquitectura', 'Bicicletas', 'Ajedrez', 'Historieta',
] as const

const DEMO_DATE = '2026-10-01T12:00:00.000Z'
const pad = (n: number) => String(n).padStart(3, '0')

export const DEMO_CATEGORY_IDS: Record<string, string> = Object.fromEntries(DEMO_CATEGORY_NAMES.map((n, i) => [n, `cat-${pad(i + 1)}`]))
export const DEMO_TAG_IDS: Record<string, string> = Object.fromEntries(DEMO_TAG_NAMES.map((n, i) => [n, `tag-${pad(i + 1)}`]))

/** Id de una categoría de ejemplo por su nombre ('' si no es de ejemplo). */
export function demoCategoryId(name: string): string {
  return DEMO_CATEGORY_IDS[name] ?? ''
}

export function demoTagId(name: string): string {
  return DEMO_TAG_IDS[name] ?? ''
}

export function createDemoCategories(): Category[] {
  return DEMO_CATEGORY_NAMES.map((name, i) => ({
    id: DEMO_CATEGORY_IDS[name],
    name,
    slug: toSlug(name),
    description: '',
    image: '',
    imageAlt: '',
    parentId: null,
    active: true,
    sortOrder: i + 1,
    seoTitle: '',
    seoDescription: '',
    createdAt: DEMO_DATE,
    updatedAt: DEMO_DATE,
  }))
}

export function createDemoTags(): Tag[] {
  return DEMO_TAG_NAMES.map((name) => ({ id: DEMO_TAG_IDS[name], name, slug: toSlug(name), description: '', image: '', imageAlt: '', active: true, createdAt: DEMO_DATE, updatedAt: DEMO_DATE }))
}

export function createDemoTaxonomy(): TaxonomyData {
  return { schemaVersion: TAXONOMY_SCHEMA_VERSION, categories: createDemoCategories(), tags: createDemoTags(), review: [] }
}
