// Módulos reutilizables (ADR 0019): una DEFINICIÓN se crea una vez en el generador y se COLOCA en
// templates de Portada y en plantillas de notas. Las colocaciones son una colección aparte (elegida
// así a propósito): guardan a qué definición apuntan, dónde están y sus ajustes propios (overrides).
// En el template queda solo un ancla (objeto o elemento de tipo 'modulo') con el mismo id que la
// colocación, para ubicarla entre los demás objetos. Nada de esto ejecuta HTML ni código.
import type { PromoTitleSize } from '../contenidos/promo'
import type { SelectionConfig } from '../contenidos/selection'
import type { BlockDesign, BlockLayoutConfig, BlockLink, Breakpoint, TileLayout } from '../portada/types'

/** Tipos previstos. En esta etapa solo `custom` funciona (ver MODULE_TYPES). */
export type ModuleType = 'custom' | 'editorial' | 'media' | 'commercial'

/** Presentaciones previstas. Funcionan `cards` y `grid` (ver PRESENTATIONS). */
export type ModulePresentation = 'cards' | 'list' | 'featured-list' | 'grid'

/** Capacidades seguras con las que se arma un módulo `custom` (registradas en código, nunca HTML). */
export type ModuleCapability = 'noticias'

export type CardColumns = 2 | 3 | 4
export type CardRatio = '16/9' | '4/3' | '1/1'

/** Qué muestra cada tarjeta y el encabezado del módulo. */
export interface ModuleDisplay {
  /** Título visible del módulo; '' = el nombre de la definición. */
  title: string
  showTitle: boolean
  showImage: boolean
  showCopete: boolean
  showAuthor: boolean
  showDate: boolean
}

/** Estilos predeterminados: solo opciones con efecto real, dibujadas con los tokens del sitio. */
export interface ModuleStyle {
  columns: CardColumns
  imageRatio: CardRatio
  /** Tarjetas con borde (`--site-border`) o planas. */
  framed: boolean
}

/** Configuración funcional de la capacidad “noticias” (usa el motor de selección, ADR 0009). */
export interface ModuleNewsConfig {
  /** Modo, filtros, orden y límite (= cantidad de elementos). */
  selection: SelectionConfig
  /** Noticias fijadas (modos manual y mixto), en orden. */
  pinned: string[]
}

/**
 * Una posición de la grilla del módulo (presentación `grid`). Las noticias de la selección llenan las
 * posiciones libres en orden de lectura; `noteId` deja fija una nota en esa posición.
 * La presentación de la tarjeta es la misma de los bloques en grilla de Portada (ADR 0004).
 */
export interface ModuleSlot {
  id: string
  layout: TileLayout
  /** Qué muestra la posición. Sin valor = 'noticia' (datos anteriores). */
  kind?: SlotKind
  /** Solo 'noticia': nota fija en esta posición. */
  noteId?: string
  /** Solo 'noticia': tamaño del título en esta posición (si no, el de la promo de la nota). */
  titleSize?: PromoTitleSize
  /** Se conservan aunque se cambie de tipo (así se puede volver atrás sin perderlos). */
  image?: SlotImage
  video?: SlotVideo
  html?: SlotHtml
}

/** Tipos de contenido de una posición. */
export type SlotKind = 'noticia' | 'imagen' | 'video' | 'html'

/** Imagen de la biblioteca (`media:<id>`), con texto alternativo, epígrafe y enlace opcional. */
export interface SlotImage {
  src: string
  alt: string
  caption: string
  /** Sin destino de sección: solo página de Portada o URL externa (ver ADR 0019). */
  link: BlockLink
}

/** Video de YouTube sin nota: se guarda solo el id validado (`parseYouTube`) y el segundo de inicio. */
export interface SlotVideo {
  youtubeId: string
  start?: number
  /** Título accesible del reproductor. */
  title: string
  caption: string
}

/**
 * Código HTML (ADR 0019): se guarda como texto y **nunca se ejecuta en el panel**. En el sitio corre
 * en un iframe sandbox sin `allow-same-origin` (como los banners de código, ADR 0008). Cargarlo o
 * cambiarlo requiere el permiso `modulos.codigo`.
 */
export interface SlotHtml {
  /** Descripción para el editor y título accesible del iframe. */
  title: string
  code: string
}

/**
 * Grilla del módulo: posiciones en 12 columnas (escritorio, y tablet y móvil según `config`), más el
 * diseño, encabezado y sponsor de las grillas de Portada (ADR 0007). Es del módulo: todos los lugares
 * muestran la misma distribución.
 */
export interface ModuleGrid {
  /** En orden de lectura de escritorio. Su cantidad es la cantidad de noticias del módulo. */
  slots: ModuleSlot[]
  config: BlockLayoutConfig
  design: BlockDesign
}

export interface ModuleDefinition {
  id: string
  name: string
  description: string
  type: ModuleType
  presentation: ModulePresentation
  capabilities: ModuleCapability[]
  news: ModuleNewsConfig
  display: ModuleDisplay
  style: ModuleStyle
  /** Solo con la presentación `grid` (se conserva si se vuelve a tarjetas). */
  grid?: ModuleGrid
  /**
   * Reutilización. 'shared': todas las colocaciones heredan esta definición (con sus overrides).
   * Una copia independiente es otra definición (con `copiedFrom`), nunca una copia implícita.
   */
  reuse: 'shared'
  copiedFrom?: string
  active: boolean
  createdAt: string
  updatedAt: string
}

/** Ajustes que una colocación puede cambiar. Nunca el id, el tipo ni la selección compartida. */
export interface PlacementOverrides {
  itemCount?: number
  columns?: CardColumns
  title?: string
  showTitle?: boolean
  showImage?: boolean
  showCopete?: boolean
  showAuthor?: boolean
  showDate?: boolean
}

export type PlacementTarget =
  /** Template de Portada (lo comparten todas las páginas que lo usan). */
  | { kind: 'portada'; templateId: string; regionId: string }
  /** Plantilla de notas (Diseño de notas). */
  | { kind: 'nota'; templateId: string; regionId: string; columnId: string }

export interface ModulePlacement {
  /** Igual al id del ancla en el template (objeto de Portada o elemento de la plantilla). */
  id: string
  moduleId: string
  /** Dónde está, según lo último guardado del template. null = todavía sin guardar. */
  target: PlacementTarget | null
  /** Posición dentro de su región o columna (0 = primero). */
  order: number
  /** 'pendiente': el ancla existe solo en un borrador sin guardar. 'ubicada': está en lo guardado. */
  status: 'pendiente' | 'ubicada'
  overrides: PlacementOverrides
  createdAt: string
  updatedAt: string
}

export interface ModulesData {
  schemaVersion: number
  modules: ModuleDefinition[]
  placements: ModulePlacement[]
}

/** Configuración final de una colocación (función pura `resolveModuleConfig`). */
export interface ResolvedModule {
  moduleId: string
  name: string
  title: string
  showTitle: boolean
  presentation: ModulePresentation
  columns: CardColumns
  imageRatio: CardRatio
  framed: boolean
  showImage: boolean
  showCopete: boolean
  showAuthor: boolean
  showDate: boolean
  /** Selección con el límite = cantidad efectiva. */
  selection: SelectionConfig
  pinned: string[]
  active: boolean
  /** Presentación `grid`: posiciones (con los ajustes del lugar), diseño y el tamaño con que se dibuja. */
  grid?: {
    slots: ModuleSlot[]
    config: BlockLayoutConfig
    design: BlockDesign
    /** Tamaño forzado por el lugar (el más angosto entre la pantalla y el ancho de la región). */
    breakpoint?: Breakpoint
  }
}

/** Contexto donde se dibuja: limita columnas según el ancho disponible. */
export interface RenderContext {
  kind: 'portada' | 'nota' | 'generador'
  breakpoint: 'desktop' | 'tablet' | 'mobile'
  /** Ancho de la región o columna en columnas de 12 (12 = todo el ancho). */
  span: number
}
