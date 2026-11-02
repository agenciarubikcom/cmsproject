// Plantillas de notas (ADR 0010). Definen CÓMO se ve una nota: regiones, columnas o grillas,
// elementos y estilos. Nunca guardan contenido editorial (títulos, textos, imágenes): eso es de la nota.
import type { SelectionConfig } from '../contenidos/selection'
import type { BlockDesign, BlockLayoutConfig, TileLayout } from '../portada/types'

export type Breakpoint = 'desktop' | 'tablet' | 'mobile'

/** Tipos de elemento disponibles. Solo los que tienen datos o módulos reales detrás. */
export type ElementType =
  | 'cabecera-sitio'
  | 'volanta'
  | 'titulo'
  | 'bajada'
  | 'metadatos'
  | 'seccion'
  | 'tags'
  /** Iconos para compartir la nota en redes sociales. */
  | 'redes'
  | 'imagen'
  | 'cuerpo'
  | 'noticias'
  | 'banner'
  /** Módulo reutilizable (ADR 0019): ancla de una colocación; la definición vive en el generador. */
  | 'modulo'
  | 'separador'
  | 'espacio'
  | 'pie-sitio'
  /** Plantillas de sección (ADR 0020): nombre, descripción, imagen y subsecciones de la categoría. */
  | 'seccion-encabezado'
  /** Plantillas de sección: últimas noticias de la categoría, con “Ver más”. */
  | 'seccion-listado'

/** Para qué se usa una plantilla: la página de una nota o la de una sección (categoría, ADR 0020). */
export type TemplatePageKind = 'articulo' | 'seccion'

/** Cómo se listan las noticias en `seccion-listado`. */
export type SectionListStyle = 'lista' | 'tarjetas'

export type Align = 'left' | 'center' | 'right'

/** Estilos de toda la página (nivel plantilla). Vacío = hereda de General. */
export interface PageStyles {
  /** Fondo del viewport (fuera del contenedor). */
  pageBg?: string
  /** Fondo del contenedor de la nota. */
  containerBg?: string
  text?: string
  textSecondary?: string
  link?: string
  border?: string
  accent?: string
  headingFont?: string
  bodyFont?: string
  summaryFont?: string
  metaFont?: string
  titleSize?: number
  titleWeight?: number
  titleLineHeight?: number
  summarySize?: number
  summaryLineHeight?: number
  bodySize?: number
  bodyLineHeight?: number
  metaSize?: number
  /** Ancho máximo de lectura del cuerpo (px). */
  readingWidth?: number
  /** Ancho máximo del contenedor (px). */
  contentMaxWidth?: number
  columnGap?: number
  outerMargin?: number
  /** Separación entre regiones (px). */
  regionGap?: number
  /** Separación entre elementos de una columna (px). */
  elementGap?: number
  titleAlign?: Align
}

/** Estilos de una región. Vacío = hereda de la plantilla. */
export interface RegionStyle {
  bg?: string
  /** Usa la imagen principal del artículo como fondo de la región. */
  bgImageFrom?: 'imagen-principal'
  text?: string
  textSecondary?: string
  paddingY?: number
  paddingX?: number
  elementGap?: number
  /** El fondo de la región ocupa todo el ancho de la página (el contenido sigue en el contenedor). */
  fullBleed?: boolean
  /** 'completo': el contenido también ocupa todo el ancho (p. ej. una foto de borde a borde). */
  contentWidth?: 'contenedor' | 'completo'
}

/** Estilos de un elemento. Vacío = hereda de la región y la plantilla. */
export interface ElementStyle {
  bg?: string
  text?: string
  fontSize?: number
  fontWeight?: number
  lineHeight?: number
  align?: Align
  marginTop?: number
  marginBottom?: number
  padding?: number
  borderColor?: string
  borderWidth?: number
  radius?: number
}

/** 'columna' = el ancho de su columna; 'lectura' = el ancho de lectura del cuerpo. */
export type ImageWidth = 'columna' | 'lectura'
export type ImageRatio = '16/9' | '4/3' | '3/2' | '1/1' | 'original'
export type NewsPreset = 'relacionadas' | 'seccion' | 'autor'

/** Configuración propia de cada tipo (solo se usan los campos del tipo; se normaliza al leer). */
export interface ElementConfig {
  /** metadatos: qué datos muestra. */
  showAuthor?: boolean
  /** metadatos: mostrar el nombre del autor. */
  showAuthorName?: boolean
  /** metadatos: mostrar la foto del autor. */
  showAuthorPhoto?: boolean
  showDate?: boolean
  showUpdated?: boolean
  showReading?: boolean
  /** metadatos: con líneas arriba y abajo. */
  ruled?: boolean
  /** imagen */
  showCaption?: boolean
  showCredit?: boolean
  imageWidth?: ImageWidth
  imageRatio?: ImageRatio
  /** noticias */
  title?: string
  preset?: NewsPreset
  selection?: SelectionConfig
  /** banner */
  positionId?: string
  /**
   * modulo: definición elegida (pista para crear la colocación; la colocación, con el mismo id que el
   * elemento, es la que manda). `copyOf`: id del elemento original al duplicar (copia sus ajustes).
   */
  moduleId?: string
  copyOf?: string
  /** espacio (px) */
  height?: number
  /** tags: compatibilidad con datos viejos; ya no se usa en el render. */
  hashPrefix?: boolean
  /** redes: qué redes se ofrecen para compartir la nota. */
  showWhatsapp?: boolean
  showFacebook?: boolean
  showX?: boolean
  showTelegram?: boolean
  /** redes: botón para copiar el enlace. */
  showCopy?: boolean
  /** cabecera-sitio: el nombre de la sección debajo del logo (apagado: solo logo y menú, como en General). */
  showSection?: boolean
  /** seccion-encabezado: qué muestra además del nombre. */
  showDescription?: boolean
  showImage?: boolean
  showSubsections?: boolean
  showPath?: boolean
  /** seccion-listado */
  listStyle?: SectionListStyle
  /** Tarjetas por fila (escritorio). */
  cardColumns?: 2 | 3 | 4
  /** Noticias por tanda (la primera y cada “Ver más”). */
  pageSize?: number
  /** Saltea las primeras N (p. ej. si arriba hay una destacada). */
  skip?: number
  /** Incluye las notas de las subsecciones. */
  includeSubsections?: boolean
  showThumb?: boolean
  showSummary?: boolean
  /** Botón “Ver más” al final. */
  loadMore?: boolean
}

export interface ElementInstance {
  /** Id estable y único en la plantilla. */
  id: string
  type: ElementType
  config: ElementConfig
  style: ElementStyle
  /** Tamaños de pantalla donde no se muestra. */
  hidden: Breakpoint[]
}

export interface TemplateColumn {
  id: string
  /** Ancho en columnas de 12 (la suma de una región es 12). */
  span: number
  elements: ElementInstance[]
}

export type RegionMode = 'columnas' | 'grilla'

export interface RegionCell {
  id: string
  layout: TileLayout
  elements: ElementInstance[]
}

export interface RegionGrid {
  cells: RegionCell[]
  config: BlockLayoutConfig
  design: BlockDesign
}

export type TemplateContainer = TemplateColumn | RegionCell

export interface TemplateRegion {
  id: string
  name: string
  /**
   * Posición y tamaño en la estructura de 12 columnas (mismo modelo que las regiones de Portada,
   * ADR 0005): `x` = columna inicial, `y` = fila, `span` = ancho en columnas y `h` = alto en filas.
   * En escritorio las regiones van lado a lado; por debajo de 1024 px se apilan en orden de lectura.
   */
  x: number
  y: number
  span: number
  h: number
  columns: TemplateColumn[]
  /** 'grilla': usa celdas posicionables como los módulos reutilizables. */
  mode?: RegionMode
  /** Solo en modo grilla. */
  grid?: RegionGrid
  style: RegionStyle
  hidden: Breakpoint[]
  /** En tablet: mantener las columnas o apilarlas. En móvil siempre se apilan. */
  tablet: 'columnas' | 'apiladas'
  /** Orden al apilar (móvil, y tablet si se apila). */
  stackOrder: 'normal' | 'invertido'
}

export interface NoteTemplate {
  id: string
  name: string
  description: string
  /** 'articulo': página de una nota. 'seccion': página de una categoría (ADR 0020). Las de portada viven en Portada. */
  pageType: TemplatePageKind
  active: boolean
  /** Cabecera del sitio (General): siempre visible salvo que el diseño la deshabilite. */
  showHeader: boolean
  /** Pie del sitio (General): siempre visible salvo que el diseño lo deshabilite. */
  showFooter: boolean
  regions: TemplateRegion[]
  styles: PageStyles
  createdAt: string
  updatedAt: string
}

export interface NoteTemplatesData {
  schemaVersion: number
  templates: NoteTemplate[]
  /** Plantilla de las notas sin plantilla asignada (o con una que ya no existe). */
  defaultId: string
  /** Plantilla de las secciones que no eligen una ni la heredan (ADR 0020). */
  defaultSectionId: string
  /** Plantilla (de sección) de las páginas de tags y de autores (ADR 0035). Vacía: la predeterminada de secciones. */
  tagTemplateId?: string
  authorTemplateId?: string
}
