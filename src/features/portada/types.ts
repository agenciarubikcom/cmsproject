// Modelo de dominio del módulo Portada (prototipo).
// Ver docs/assumptions.md para saber qué partes están respaldadas por
// documentación pública y cuáles son propuesta propia.

import type { PromoTitleSize } from '../contenidos/promo'
import type { FilterSet, SelectionOrder } from '../contenidos/selection'
import type { Note } from '../contenidos/types'

// Las noticias son del módulo Contenidos; Portada solo guarda referencias (PortadaItem.noteId).
export type { Note, NoteStatus } from '../contenidos/types'

/** Desde el esquema 7 no hay 'widget': los widgets son módulos reutilizables (ADR 0021). */
export type ObjectType = 'destacado' | 'listado' | 'ultimas' | 'carrusel' | 'grilla' | 'banner' | 'modulo'
/** Modo de selección del objeto: manual, automática (filtros) o mixta (fijadas + automáticas). Ver ADR 0009. */
export type ObjectSource = 'manual' | 'automatica' | 'mixta'
export type ObjectOrder = 'manual' | 'recientes' | 'antiguas'
export type ObjectStyle = 'normal' | 'compacto' | 'imagen-grande' | 'solo-texto'

/** Objeto: bloque editorial que define qué se muestra y cómo. Pertenece a un template. */
export interface PortadaObject {
  id: string
  name: string
  type: ObjectType
  source: ObjectSource
  /**
   * Campo anterior al motor de selección (ADR 0009), que se sigue leyendo en objetos viejos:
   * '' = todas, SECTION_OF_PAGE (catalog.ts) = la de la página, o el **id** de una categoría (desde el esquema 6, ADR 0012).
   */
  section: string
  /** Desplazamiento (offset): 0 = la nota más reciente. Solo fuente automática. */
  offset: number
  /** Cantidad máxima de notas. */
  count: number
  order: ObjectOrder
  style: ObjectStyle
  showCopete: boolean
  showImage: boolean
  showAuthor: boolean
  showDate: boolean
  /** Solo para type === 'banner': posición publicitaria que muestra y cómo se coloca (ADR 0008). */
  banner?: BannerPlacement
  /**
   * Solo para type === 'modulo' (ADR 0019): ancla de una colocación de un módulo reutilizable. La
   * colocación (mismo id que el objeto) guarda la definición y los ajustes; acá queda la definición
   * elegida como pista y, al duplicar, de qué objeto se copió.
   */
  module?: { moduleId: string; copyOf?: string }
  /**
   * Filtros del motor de selección (ADR 0009). Si falta (objetos anteriores), se usan `section` y
   * `order`. El modo es `source`, la cantidad `count` y el desplazamiento `offset`.
   */
  selection?: ObjectSelection
}

/** Filtros y orden de un objeto que muestra noticias. */
export interface ObjectSelection {
  include: FilterSet
  exclude: FilterSet
  tagsMatch: 'any' | 'all'
  order: SelectionOrder
  /** Mixta: mostrar las fijadas aunque cumplan una exclusión (excepción editorial). */
  pinnedIgnoreExclusions: boolean
  /** Completar con las últimas publicadas si los filtros no alcanzan (opcional; los objetos anteriores no lo tienen). */
  fillWithLatest?: boolean
}

/**
 * Configuración particular de una página para un objeto de su template: reemplaza el modo, la
 * cantidad, el desplazamiento y los filtros SOLO en esa página. El template compartido no cambia.
 */
export interface SelectionOverride {
  source: ObjectSource
  count: number
  offset: number
  selection: ObjectSelection
}

/**
 * Módulo Banner colocado en una región: referencia una posición del módulo Banners y agrega lo
 * propio de esta ubicación. La creatividad y los tamaños son de la posición (no se duplican).
 */
export interface BannerPlacement {
  /** Id interno de la posición (BannerPosition.id); '' = sin asignar. */
  positionId: string
  /** 'posicion' = la alineación de la posición. */
  align: 'posicion' | 'izquierda' | 'centro' | 'derecha'
  marginTop: number
  marginBottom: number
  /** Desactivar este módulo sin borrar su configuración. */
  enabled: boolean
}

/** Configuración de regiones predefinida por desarrollo ("Plantilla" en el Editor de Templates). */
export interface RegionDef {
  id: string
  name: string
  /** Ancho en columnas sobre 12. */
  span: number
}

/**
 * Región ubicada en la grilla de 12 columnas del template: columna (x), fila de la estructura (y),
 * ancho (span) y alto en filas (h). El alto real depende del contenido; h indica cuántas filas de
 * la estructura ocupa (por ejemplo, una región lateral junto a dos regiones apiladas).
 */
export interface RegionLayout extends RegionDef {
  x: number
  y: number
  h: number
}

export interface Plantilla {
  id: string
  name: string
  regions: RegionDef[]
}

/** Tipo de página para el que sirve un template (ADR 0009). Solo orienta: no cambia el render. */
export type TemplatePageType = 'portada' | 'seccion' | 'tag' | 'autor' | 'articulo' | 'landing'

export interface Template {
  id: string
  description: string
  /** Tipo de página. Si falta (templates anteriores), se toma como 'portada'. */
  pageType?: TemplatePageType
  /** Plantilla de regiones de la que partió ('personalizada' si la estructura se editó a mano). */
  plantillaId: string
  /** Estructura de regiones del template (desde el esquema 5). Si falta, se usa la de la plantilla. */
  regionLayout?: RegionLayout[]
  /** Cabecera del sitio (General): se ve salvo que este template la deshabilite (desde el esquema 9). */
  showHeader?: boolean
  /** Pie del sitio (General): se ve salvo que este template lo deshabilite (desde el esquema 9). */
  showFooter?: boolean
  /** regionId -> ids de objetos en orden */
  regions: Record<string, string[]>
}

// ---------------------------------------------------------------------------
// Layout en grilla de 12 columnas (objetos de tipo 'grilla'). Ver docs/decisions/0004.
// ---------------------------------------------------------------------------

/** Tamaños de pantalla con layout propio. */
export type Breakpoint = 'desktop' | 'tablet' | 'mobile'

/** Celda de la grilla: columna (0–11), fila, ancho en columnas (1–12) y alto en filas. */
export interface GridCell {
  x: number
  y: number
  w: number
  h: number
}

/** Variante visual de la tarjeta. */
export type TileVariant = 'imagen-arriba' | 'superpuesta' | 'imagen-izquierda' | 'solo-texto'
/** Proporción de la imagen dentro de la tarjeta ('libre' = ocupa el alto disponible). */
export type TileAspect = 'libre' | '16:9' | '4:3' | '1:1'

/** Presentación de una noticia dentro de un bloque en grilla. No modifica la noticia original. */
export interface TileLayout {
  desktop: GridCell
  /** Solo se usan si el bloque está en modo “personalizado” para ese tamaño. */
  tablet?: GridCell
  mobile?: GridCell
  variant: TileVariant
  aspect: TileAspect
  show: { image: boolean; title: boolean; copete: boolean; section: boolean }
}

/**
 * Cómo se arma el layout en tablet y móvil:
 * - igual: misma distribución que en escritorio;
 * - apilado: una noticia por fila, a todo el ancho;
 * - personalizado: celdas propias de ese tamaño (TileLayout.tablet / .mobile).
 */
export type ResponsiveMode = 'igual' | 'apilado' | 'personalizado'

export type LayoutPresetId = 'una' | 'dos' | 'tres' | 'cuatro' | 'principal-dos' | 'principal-tres'

/** Configuración de un bloque en grilla en una página (Page.blockLayouts[objectId]). */
export interface BlockLayoutConfig {
  /** Plantilla de distribución elegida; 'personalizado' cuando se modificó a mano. */
  preset: LayoutPresetId | 'personalizado'
  /** Plantilla a la que vuelve “Restaurar layout inicial”. */
  initialPreset: LayoutPresetId
  tablet: ResponsiveMode
  mobile: ResponsiveMode
}

// ---------------------------------------------------------------------------
// Diseño, encabezado y sponsor de los bloques en grilla (Page.blockDesigns). Ver docs/decisions/0007.
// Se guardan aparte del layout: cambiarlos nunca mueve ni redimensiona las noticias.
// ---------------------------------------------------------------------------

/** Destino de un enlace del bloque. Los campos de los otros tipos se conservan al cambiar de tipo. */
export interface BlockLink {
  kind: 'ninguno' | 'pagina' | 'seccion' | 'externo'
  /** Página del portal (kind 'pagina'). */
  pageId: string
  /** Categoría de destino (kind 'seccion'): id del módulo Categorías (ADR 0012). */
  categoryId: string
  /** URL http(s) (kind 'externo'). */
  url: string
  /** Abrir en una pestaña nueva (con rel="noopener noreferrer"). */
  newTab: boolean
}

/** Imagen de logotipo: data URI o URL https, con tamaño máximo (la proporción se conserva). */
export interface BlockImage {
  src: string
  alt: string
  maxWidth: number
  maxHeight: number
}

/** 'claro' = texto claro (blanco) y 'oscuro' = texto oscuro (negro), sin importar el fondo. */
export type TextColorMode = 'auto' | 'claro' | 'oscuro' | 'manual'

export interface BlockAppearance {
  /** Color de fondo HEX; '' = transparente (se usan los colores del tema del sitio). */
  backgroundColor: string
  textColorMode: TextColorMode
  /** Solo con textColorMode 'manual'. */
  textColor: string
  /** 'auto' = mismo color que el texto (subrayado al pasar el puntero). */
  linkColorMode: 'auto' | 'manual'
  linkColor: string
  /** Color del borde exterior; '' = sin borde. */
  borderColor: string
  borderRadius: number
  padding: number
  /** Espacio respecto del bloque anterior y del siguiente. */
  marginTop: number
  marginBottom: number
  /**
   * Con color de fondo, el fondo llega a los bordes de la pantalla y el contenido sigue en el contenedor
   * (ADR 0034). Solo en el sitio y si el bloque ocupa todo el ancho de la página. Opcional: `true` al leer.
   */
  fullBleed: boolean
}

export type HeaderType = 'titulo' | 'logo' | 'titulo-logo' | 'ninguno'
export type HAlign = 'izquierda' | 'centro' | 'derecha'

export interface BlockHeader {
  type: HeaderType
  title: {
    /** '' = nombre del objeto. */
    text: string
    visible: boolean
    size: 'sm' | 'md' | 'lg' | 'xl'
    weight: 400 | 500 | 600 | 700 | 800 | 900
    uppercase: boolean
    colorMode: 'auto' | 'manual'
    color: string
  }
  logo: BlockImage
  /** Con título y logo: cuál va primero. */
  logoPosition: 'antes' | 'despues'
  link: BlockLink
  /** A qué se aplica el enlace del encabezado. */
  linkTarget: 'titulo' | 'logo' | 'ambos'
  alignment: HAlign
  verticalAlign: 'arriba' | 'centro' | 'abajo'
  /** Con título y logo: juntos o en los extremos. */
  distribution: 'juntos' | 'extremos'
  minHeight: number
  paddingY: number
  gap: number
  separator: boolean
  backgroundMode: 'heredado' | 'transparente' | 'personalizado'
  backgroundColor: string
  /** En móvil, título y logo uno debajo del otro. */
  stackOnMobile: boolean
}

export type SponsorPosition = 'derecha' | 'izquierda' | 'debajo' | 'oculto'

/** Un sponsor del grupo: su logo y su destino. */
export interface SponsorItem {
  id: string
  /** Se puede ocultar sin borrarlo. */
  visible: boolean
  /** Nombre interno (no se muestra en el sitio; identifica los clics). */
  name: string
  logo: BlockImage
  link: BlockLink
}

/**
 * Sponsors de un bloque: un grupo con texto, ubicación y visibilidad comunes y uno o más sponsors
 * (hasta MAX_SPONSORS), cada uno con su logo y su enlace. Los datos de un único sponsor guardados
 * antes se convierten al leerlos en un grupo con ese sponsor.
 */
export interface BlockSponsor {
  enabled: boolean
  /** Texto opcional del grupo, p. ej. “Patrocinado por”. */
  label: string
  items: SponsorItem[]
  position: SponsorPosition
  /** Alineación cuando el sponsor va en su propia fila. */
  alignment: HAlign
  devices: Record<Breakpoint, boolean>
}

export interface BlockDesign {
  appearance: BlockAppearance
  header: BlockHeader
  sponsor: BlockSponsor
}

/** Ubicación de una nota en un objeto de una página, con sus campos propios de portada. */
export interface PortadaItem {
  /** Id del elemento (obligatorio en los bloques en grilla: una noticia puede repetirse al duplicar). */
  id?: string
  /** Presentación en un bloque en grilla. */
  layout?: TileLayout
  noteId: string
  /** "Título Portada": si está vacío se usa el título original. */
  tituloPortada?: string
  /** "Copete Portada": si está vacío se usa el copete original. */
  copetePortada?: string
  /** Tamaño del título solo en este lugar; si no hay, el de la promo de la nota y, si no, el del bloque. */
  titleSize?: PromoTitleSize
  hideCopete?: boolean
  hideAdjunto?: boolean
}

export type ContainerKind = 'page'

/**
 * Base común de los contenedores editoriales: tienen un template (estructura) y notas asignadas
 * por objeto (contenido). La estructura vive en Template; las notas, aquí. Nunca se mezclan.
 */
interface ContainerBase {
  id: string
  name: string
  slug: string
  /** Template (estructura visual reutilizable) que define regiones y objetos. */
  templateId: string
  /** objectId -> notas asignadas manualmente a ese objeto en este contenedor, en orden. */
  assignments: Record<string, PortadaItem[]>
  /** objectId -> configuración del layout de los bloques en grilla de este contenedor. */
  blockLayouts?: Record<string, BlockLayoutConfig>
  /** objectId -> diseño, encabezado y sponsor de los bloques en grilla (opcional; se normaliza al leer). */
  blockDesigns?: Record<string, BlockDesign>
  /** objectId -> configuración de selección particular de esta página (ADR 0009). */
  selectionOverrides?: Record<string, SelectionOverride>
}

/** Página del portal: Home o una página de sección. */
export interface PortalPage extends ContainerBase {
  kind: 'page'
  /** Categoría de la página (id, ADR 0012) para los filtros “de la sección de la página”. Home no tiene. */
  categoryId?: string
  /** Menú de la página (Menús, ADR 0022): id de un menú o `ninguno`. Vacío: el de su categoría o el de su tipo. */
  menuId?: string
}

/**
 * Cualquier contenedor editable en Portada. Hasta el esquema 6 también había widgets (`kind: 'widget'`);
 * desde el 7 son módulos reutilizables (ADR 0021) y solo quedan páginas.
 */
export type Page = PortalPage

/** Alias con los nombres del dominio editorial. */
export type Region = RegionDef
export type { Noticia } from '../contenidos/types'

export interface PortadaData {
  schemaVersion: number
  /**
   * Noticias del módulo Contenidos, en memoria y de solo lectura para Portada.
   * No se guardan en el documento de Portada (ver PortadaDoc).
   */
  notes: Note[]
  /** Categorías (copia de solo lectura del módulo Categorías, para validar y armar enlaces). No se guardan acá. */
  categories: CategoryRef[]
  templates: Template[]
  objects: Record<string, PortadaObject>
  pages: Page[]
}

/** Lo que Portada necesita de una categoría. */
export interface CategoryRef {
  id: string
  name: string
  slug: string
  active: boolean
}

/** Documento de Portada tal como se guarda: sin las noticias, que tienen su propio repositorio. */
export type PortadaDoc = Omit<PortadaData, 'notes' | 'categories'>

export type DragPayload =
  | { kind: 'object'; objectId: string; templateId: string; fromRegionId: string }
  | { kind: 'note'; noteId: string; fromObjectId?: string }
