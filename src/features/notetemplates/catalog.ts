// Catálogo de elementos de una nota (ADR 0010). Cada tipo dice qué muestra, qué configuración tiene
// por defecto y qué estilos admite. Solo hay tipos con datos o módulos reales detrás: no hay video,
// galería, encuesta ni línea de tiempo porque el CMS todavía no tiene esos contenidos.
import { CONTEXT_VALUE, defaultSelection, type SelectionConfig } from '../contenidos/selection'
import type { ElementConfig, ElementStyle, ElementType, NewsPreset, TemplatePageKind } from './types'

export type StyleKey = keyof ElementStyle

export interface ElementTypeInfo {
  label: string
  description: string
  group: 'editorial' | 'modulos' | 'estructura'
  /** Configuración inicial de una instancia nueva. */
  defaults: () => ElementConfig
  /** Estilos que tiene sentido ajustar en este tipo. */
  styles: StyleKey[]
  /** Si una plantilla debería tener como mucho uno (se advierte, no se impide). */
  single?: boolean
  /** En qué plantillas se puede usar (sin valor: solo en las de nota). */
  pages?: TemplatePageKind[]
}

const BOTH: TemplatePageKind[] = ['articulo', 'seccion']
const SECTION: TemplatePageKind[] = ['seccion']

const TEXT_STYLES: StyleKey[] = ['text', 'bg', 'fontSize', 'fontWeight', 'lineHeight', 'align', 'marginTop', 'marginBottom', 'padding', 'borderColor', 'borderWidth', 'radius']
const BOX_STYLES: StyleKey[] = ['bg', 'text', 'marginTop', 'marginBottom', 'padding', 'borderColor', 'borderWidth', 'radius']

export const NEWS_PRESETS: Record<NewsPreset, { label: string; title: string; selection: () => SelectionConfig }> = {
  relacionadas: {
    label: 'Noticias relacionadas',
    title: 'Noticias relacionadas',
    selection: () => ({ ...defaultSelection('automatico', 3), include: { authors: [], sections: [], tags: [CONTEXT_VALUE] } }),
  },
  seccion: {
    label: 'Más de la sección',
    title: 'Más de la sección',
    selection: () => ({ ...defaultSelection('automatico', 4), include: { authors: [], sections: [CONTEXT_VALUE], tags: [] } }),
  },
  autor: {
    label: 'Más del autor',
    title: 'Más del autor',
    selection: () => ({ ...defaultSelection('automatico', 3), include: { authors: [CONTEXT_VALUE], sections: [], tags: [] } }),
  },
}

export const ELEMENT_TYPES: Record<ElementType, ElementTypeInfo> = {
  'cabecera-sitio': { label: 'Cabecera del sitio', description: 'Logo y navegación, de General.', group: 'estructura', defaults: () => ({ showSection: false }), styles: ['marginTop', 'marginBottom'], single: true, pages: BOTH },
  volanta: { label: 'Volanta', description: 'Antetítulo de la nota.', group: 'editorial', defaults: () => ({}), styles: TEXT_STYLES, single: true },
  titulo: { label: 'Título', description: 'Título de la nota (h1).', group: 'editorial', defaults: () => ({}), styles: TEXT_STYLES, single: true },
  bajada: { label: 'Bajada', description: 'Resumen de la nota.', group: 'editorial', defaults: () => ({}), styles: TEXT_STYLES, single: true },
  metadatos: {
    label: 'Autor y fechas',
    description: 'Autor, publicación, actualización y tiempo de lectura.',
    group: 'editorial',
    defaults: () => ({ showAuthor: true, showAuthorName: true, showAuthorPhoto: false, showDate: true, showUpdated: false, showReading: true, ruled: true }),
    styles: TEXT_STYLES,
  },
  seccion: { label: 'Sección', description: 'Sección o categoría de la nota.', group: 'editorial', defaults: () => ({}), styles: TEXT_STYLES },
  tags: { label: 'Tags', description: 'Etiquetas de la nota.', group: 'editorial', defaults: () => ({ hashPrefix: false }), styles: ['align', 'marginTop', 'marginBottom', 'padding', 'bg', 'borderColor', 'borderWidth', 'radius'] },
  redes: {
    label: 'Redes sociales',
    description: 'Iconos para compartir la nota.',
    group: 'editorial',
    defaults: () => ({ showWhatsapp: true, showFacebook: true, showX: true, showTelegram: true, showCopy: true }),
    styles: ['align', 'text', 'marginTop', 'marginBottom', 'padding'],
  },
  imagen: {
    label: 'Imagen principal',
    description: 'Con epígrafe y crédito.',
    group: 'editorial',
    defaults: () => ({ showCaption: true, showCredit: true, imageWidth: 'columna', imageRatio: '16/9' }),
    styles: ['marginTop', 'marginBottom', 'radius', 'text', 'align'],
    single: true,
  },
  cuerpo: { label: 'Cuerpo', description: 'Texto de la nota con sus bloques insertados.', group: 'editorial', defaults: () => ({}), styles: ['align', 'text', 'bg', 'fontSize', 'lineHeight', 'marginTop', 'marginBottom', 'padding', 'borderColor', 'borderWidth', 'radius'], single: true },
  noticias: {
    label: 'Lista de noticias',
    description: 'Relacionadas, de la sección o del autor (motor de selección).',
    group: 'modulos',
    defaults: () => ({ preset: 'relacionadas', title: NEWS_PRESETS.relacionadas.title, selection: NEWS_PRESETS.relacionadas.selection() }),
    styles: BOX_STYLES,
  },
  banner: { label: 'Banner', description: 'Una posición del módulo Banners.', group: 'modulos', defaults: () => ({ positionId: '' }), styles: ['align', 'marginTop', 'marginBottom', 'padding', 'bg'], pages: BOTH },
  modulo: { label: 'Módulo reutilizable', description: 'Un módulo del generador (se edita una vez y se usa en muchos lugares).', group: 'modulos', defaults: () => ({ moduleId: '' }), styles: ['marginTop', 'marginBottom', 'padding', 'bg'], pages: BOTH },
  separador: { label: 'Separador', description: 'Línea horizontal.', group: 'estructura', defaults: () => ({}), styles: ['borderColor', 'borderWidth', 'marginTop', 'marginBottom'], pages: BOTH },
  espacio: { label: 'Espacio', description: 'Separación vertical.', group: 'estructura', defaults: () => ({ height: 24 }), styles: [], pages: BOTH },
  'pie-sitio': { label: 'Pie del sitio', description: 'Pie con enlaces y redes, de General.', group: 'estructura', defaults: () => ({}), styles: ['marginTop', 'marginBottom'], single: true, pages: BOTH },
  'seccion-encabezado': {
    label: 'Encabezado de la sección',
    description: 'Nombre, descripción, imagen y subsecciones de la categoría.',
    group: 'editorial',
    defaults: () => ({ showDescription: true, showImage: false, showSubsections: true, showPath: false }),
    styles: TEXT_STYLES,
    single: true,
    pages: SECTION,
  },
  'seccion-listado': {
    label: 'Noticias de la sección',
    description: 'Las últimas publicadas de la categoría, con “Ver más”.',
    group: 'editorial',
    defaults: () => ({ title: '', listStyle: 'lista', cardColumns: 3, pageSize: 10, skip: 0, includeSubsections: true, showThumb: true, showSummary: true, showDate: true, showAuthor: false, loadMore: true }),
    styles: BOX_STYLES,
    pages: SECTION,
  },
}

/** ¿Se puede usar este tipo en una plantilla de esta clase? */
export const allowedIn = (type: ElementType, kind: TemplatePageKind) => (ELEMENT_TYPES[type].pages ?? ['articulo']).includes(kind)

export const ELEMENT_GROUPS: Array<{ id: ElementTypeInfo['group']; label: string; sectionLabel?: string }> = [
  { id: 'editorial', label: 'Contenido de la nota', sectionLabel: 'Contenido de la sección' },
  { id: 'modulos', label: 'Módulos' },
  { id: 'estructura', label: 'Estructura' },
]

/** Entradas del catálogo de una clase de plantilla. */
export const catalogFor = (kind: TemplatePageKind) => CATALOG.filter((e) => allowedIn(e.type, kind))

/** Entradas del catálogo (las listas de noticias aparecen con sus tres variantes). */
export interface CatalogEntry {
  key: string
  type: ElementType
  label: string
  description: string
  group: ElementTypeInfo['group']
  preset?: NewsPreset
}

export const CATALOG: CatalogEntry[] = (Object.keys(ELEMENT_TYPES) as ElementType[]).flatMap((type): CatalogEntry[] => {
  const info = ELEMENT_TYPES[type]
  if (type !== 'noticias') return [{ key: type, type, label: info.label, description: info.description, group: info.group }]
  return (Object.keys(NEWS_PRESETS) as NewsPreset[]).map((preset) => ({ key: `noticias:${preset}`, type, preset, label: NEWS_PRESETS[preset].label, description: 'Usa el motor de selección (se puede ajustar).', group: info.group }))
})

/** Anchos de columnas disponibles para una región (suman 12). */
export const COLUMN_PRESETS: Array<{ id: string; label: string; spans: number[] }> = [
  { id: '12', label: 'Una columna', spans: [12] },
  { id: '8-4', label: 'Principal + lateral (2/3 · 1/3)', spans: [8, 4] },
  { id: '9-3', label: 'Principal + lateral angosta (3/4 · 1/4)', spans: [9, 3] },
  { id: '4-8', label: 'Lateral + principal (1/3 · 2/3)', spans: [4, 8] },
  { id: '6-6', label: 'Dos iguales', spans: [6, 6] },
  { id: '4-4-4', label: 'Tres iguales', spans: [4, 4, 4] },
]

export const BREAKPOINTS: Array<{ id: 'desktop' | 'tablet' | 'mobile'; label: string; width: number }> = [
  { id: 'desktop', label: 'Escritorio', width: 1200 },
  { id: 'tablet', label: 'Tablet', width: 768 },
  { id: 'mobile', label: 'Móvil', width: 390 },
]
