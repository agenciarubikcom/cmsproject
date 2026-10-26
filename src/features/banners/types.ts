// Modelo del módulo Banners. Ver docs/decisions/0008.
//
// - Posición publicitaria (BannerPosition): configuración reutilizable de un espacio, con su
//   identificador estable, sus variantes por dispositivo y su creatividad.
// - Variante (BannerVariant): qué se muestra en escritorio, tablet o móvil (propia, heredada u oculta).
// - Creatividad: imagen con enlace (BannerImageConfig) o código del proveedor (BannerCodeConfig).
// - Colocación (BannerPlacement): el módulo Banner de Portada (objeto de tipo 'banner') que referencia
//   una posición y agrega alineación, márgenes y activación propias. Se define en portada/types.ts.

export type BannerDevice = 'desktop' | 'tablet' | 'mobile'
export type BannerContentType = 'imagen' | 'codigo'
export type BannerAlign = 'izquierda' | 'centro' | 'derecha'

/** Tamaño de una creatividad en píxeles (BannerFormat). */
export interface BannerSize {
  width: number
  height: number
}

export interface BannerImageConfig {
  /** Data URI (archivo subido) o URL https. */
  src: string
  alt: string
  /** URL de destino http(s); vacía = sin enlace. */
  url: string
  newTab: boolean
}

/**
 * Proveedor del código:
 * - html: HTML/JavaScript arbitrario (publicidad directa u otros ad servers). En el sitio público se
 *   ejecuta dentro de un iframe aislado.
 * - gpt: Google Ad Manager (GPT). No usa snippet: el adaptador carga la librería una sola vez y
 *   define el espacio con la ruta de la unidad y los tamaños admitidos.
 */
export type BannerProvider = 'html' | 'gpt'

export interface BannerCodeConfig {
  provider: BannerProvider
  /** Snippet tal como lo pegó el usuario (no se modifica). Solo para provider 'html'. */
  code: string
  /** Ruta de la unidad publicitaria de GPT, p. ej. /1234567/home_superior. Solo para provider 'gpt'. */
  adUnitPath: string
}

/**
 * Variante por dispositivo. Escritorio siempre es 'propia'; tablet y móvil pueden heredar la de
 * escritorio, tener una propia o no mostrar nada.
 */
export interface BannerVariant {
  mode: 'propia' | 'heredar' | 'oculta'
  contentType: BannerContentType
  /** Tamaños admitidos (el primero es el principal). */
  sizes: BannerSize[]
  /** Tamaño flexible: el proveedor adapta la creatividad al ancho disponible. */
  fluid: boolean
  /** Espacio reservado antes de cargar (evita saltos de diseño). */
  reserve: BannerSize
  /** Ancho máximo del espacio (0 = sin límite). */
  maxWidth: number
  image: BannerImageConfig
  code: BannerCodeConfig
}

export interface BannerPosition {
  /** Id interno estable (no cambia aunque cambie el nombre o el identificador). */
  id: string
  /** Identificador único legible (minúsculas, números y guiones). Se usa para los id del DOM. */
  key: string
  name: string
  enabled: boolean
  /** Campaña o anunciante, para identificarla internamente. */
  campaign: string
  notes: string
  /** Alineación predeterminada dentro del contenedor. */
  align: BannerAlign
  variants: Record<BannerDevice, BannerVariant>
  createdAt: string
  updatedAt: string
}

export interface BannersData {
  schemaVersion: number
  positions: BannerPosition[]
}
