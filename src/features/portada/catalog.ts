import type { TemplatePageType, Breakpoint, LayoutPresetId, ObjectOrder, ResponsiveMode, TileAspect, TileVariant, ObjectSource, ObjectStyle, ObjectType, Plantilla } from './types'

/** Catálogo de tipos de objeto. Propuesta propia: los nombres reales del producto pueden diferir. */
export const OBJECT_TYPES: Record<ObjectType, { label: string; description: string; minSpan: number; defaultCount: number }> = {
  destacado: { label: 'Destacado', description: 'Una nota con imagen grande', minSpan: 3, defaultCount: 1 },
  listado: { label: 'Listado de notas', description: 'Lista de notas con imagen y copete', minSpan: 3, defaultCount: 4 },
  ultimas: { label: 'Últimas noticias', description: 'Lista compacta numerada', minSpan: 3, defaultCount: 5 },
  carrusel: { label: 'Carrusel', description: 'Fila horizontal de notas (requiere región ancha)', minSpan: 6, defaultCount: 6 },
  grilla: { label: 'Bloque en grilla', description: 'Noticias distribuidas en 12 columnas con editor visual (requiere región ancha)', minSpan: 6, defaultCount: 8 },
  banner: { label: 'Banner', description: 'Espacio publicitario de una posición del módulo Banners', minSpan: 2, defaultCount: 0 },
  modulo: { label: 'Módulo reutilizable', description: 'Un módulo del generador de módulos: se define una vez y se usa en muchos lugares', minSpan: 3, defaultCount: 0 },
}

/** Tipos de objeto que muestran notas (no los banners ni los módulos reutilizables). */
export const NOTE_OBJECT_TYPES: ObjectType[] = ['destacado', 'listado', 'ultimas', 'carrusel', 'grilla']

/** ¿El tipo muestra notas? (banners y módulos no: los módulos eligen las suyas). */
export function holdsNotes(type: ObjectType): boolean {
  return NOTE_OBJECT_TYPES.includes(type)
}

/** Valor especial de PortadaObject.section: usar la sección de la página donde se muestra. */
export const SECTION_OF_PAGE = '@pagina'


export const OBJECT_SOURCES: Record<ObjectSource, string> = {
  manual: 'Manual',
  automatica: 'Automática',
  mixta: 'Mixta',
}

/** Tipos de página de los templates (ADR 0009). */
export const TEMPLATE_PAGE_TYPES: Record<TemplatePageType, string> = {
  portada: 'Portada',
  seccion: 'Sección o categoría',
  tag: 'Tag',
  autor: 'Autor',
  articulo: 'Artículo o nota',
  landing: 'Landing page',
}

export const OBJECT_ORDERS: Record<ObjectOrder, string> = {
  manual: 'Manual (orden de la columna)',
  recientes: 'Más recientes primero',
  antiguas: 'Más antiguas primero',
}

export const OBJECT_STYLES: Record<ObjectStyle, string> = {
  normal: 'Normal',
  compacto: 'Compacto',
  'imagen-grande': 'Imagen grande',
  'solo-texto': 'Solo texto',
}

// Estados y secciones son de Contenidos; se reexportan para no cambiar los imports de Portada.
export { NOTE_STATUS } from '../contenidos/catalog'

/**
 * Plantillas: configuraciones de regiones predefinidas por desarrollo.
 * La documentación pública indica que las regiones son columnas de ancho fijo y alto variable
 * y que no se pueden crear ni eliminar desde el panel.
 */
export const PLANTILLAS: Plantilla[] = [
  {
    id: 'dos-columnas',
    name: 'Dos columnas (8 + 4)',
    regions: [
      { id: 'principal', name: 'Región principal', span: 8 },
      { id: 'secundaria', name: 'Región secundaria', span: 4 },
    ],
  },
  {
    id: 'tres-columnas',
    name: 'Tres columnas (6 + 3 + 3)',
    regions: [
      { id: 'principal', name: 'Región principal', span: 6 },
      { id: 'secundaria', name: 'Región secundaria', span: 3 },
      { id: 'terciaria', name: 'Región terciaria', span: 3 },
    ],
  },
  {
    id: 'dos-iguales',
    name: 'Dos columnas iguales (6 + 6)',
    regions: [
      { id: 'izquierda', name: 'Región izquierda', span: 6 },
      { id: 'derecha', name: 'Región derecha', span: 6 },
    ],
  },
  {
    id: 'una-columna',
    name: 'Una columna (12)',
    regions: [{ id: 'principal', name: 'Región principal', span: 12 }],
  },
]

export function getPlantilla(id: string): Plantilla {
  return PLANTILLAS.find((p) => p.id === id) ?? PLANTILLAS[0]
}

export function isTypeAllowedInRegion(type: ObjectType, span: number): boolean {
  return span >= OBJECT_TYPES[type].minSpan
}

// ---------------------------------------------------------------------------
// Bloques en grilla (propuesta propia; ver docs/decisions/0004)
// ---------------------------------------------------------------------------

export const GRID_COLUMNS = 12
/** Alto máximo de una tarjeta, en filas. */
export const GRID_MAX_ROWS = 8

export const BREAKPOINTS: Record<Breakpoint, { label: string; hint: string; canvasWidth: number | null }> = {
  desktop: { label: 'Escritorio', hint: 'desde 1024 px', canvasWidth: null },
  tablet: { label: 'Tablet', hint: '600–1023 px', canvasWidth: 720 },
  mobile: { label: 'Móvil', hint: 'menos de 600 px', canvasWidth: 380 },
}

export const RESPONSIVE_MODES: Record<ResponsiveMode, { label: string; help: string }> = {
  igual: { label: 'Igual que escritorio', help: 'Usa la misma distribución de 12 columnas.' },
  apilado: { label: 'Apilado', help: 'Una noticia por fila, a todo el ancho, en el orden de lectura.' },
  personalizado: { label: 'Personalizado', help: 'Distribución propia de este tamaño; no cambia la de escritorio.' },
}

export const TILE_VARIANTS: Record<TileVariant, string> = {
  'imagen-arriba': 'Imagen arriba',
  superpuesta: 'Texto sobre la imagen',
  'imagen-izquierda': 'Imagen a la izquierda',
  'solo-texto': 'Solo texto',
}

export const TILE_ASPECTS: Record<TileAspect, string> = {
  libre: 'Libre (ocupa el alto)',
  '16:9': '16:9',
  '4:3': '4:3',
  '1:1': '1:1 (cuadrada)',
}

/** Plantillas de distribución: anchos de cada posición en una fila. */
export const LAYOUT_PRESETS: Record<LayoutPresetId, { label: string; widths: number[]; height: number }> = {
  una: { label: 'Una a ancho completo', widths: [12], height: 5 },
  dos: { label: 'Dos iguales', widths: [6, 6], height: 4 },
  tres: { label: 'Tres iguales', widths: [4, 4, 4], height: 4 },
  cuatro: { label: 'Cuatro iguales', widths: [3, 3, 3, 3], height: 4 },
  'principal-dos': { label: 'Principal y dos secundarias', widths: [6, 3, 3], height: 4 },
  'principal-tres': { label: 'Principal y tres secundarias', widths: [6, 2, 2, 2], height: 4 },
}
