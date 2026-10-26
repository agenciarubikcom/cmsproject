// Adaptadores de proveedores publicitarios (sitio público). Un adaptador sabe montar una creatividad
// de código en un contenedor ya reservado y limpiarla al desmontar. Agregar un ad server nuevo es
// sumar un adaptador, sin tocar Portada ni el catálogo. Ver docs/decisions/0008.
import type { BannerProvider, BannerSize } from '../types'

export interface SlotRequest {
  /** Id único del contenedor en el DOM (claimSlotId). */
  domId: string
  positionId: string
  sizes: BannerSize[]
  fluid: boolean
  reserve: BannerSize
  /** Snippet (html) o ruta de la unidad (gpt). */
  code: string
  adUnitPath: string
}

export interface MountedSlot {
  destroy: () => void
}

export interface AdAdapter {
  id: BannerProvider
  /**
   * Nivel de aislamiento:
   * - iframe: la creatividad corre en un iframe sandbox sin acceso a la página;
   * - pagina: el proveedor necesita el contexto de la página (más riesgo, solo proveedores confiables).
   */
  isolation: 'iframe' | 'pagina'
  /** Requiere consentimiento de cookies antes de cargar. */
  requiresConsent: boolean
  mount: (slot: SlotRequest, container: HTMLElement) => Promise<MountedSlot>
}

export interface BannerErrorDetail {
  positionId: string
  provider: BannerProvider
  message: string
}

export const BANNER_ERROR_EVENT = 'cms:banner-error'

/** Registra un error de un banner sin incluir el código ni datos sensibles. */
export function reportBannerError(detail: BannerErrorDetail): void {
  try {
    window.dispatchEvent(new CustomEvent<BannerErrorDetail>(BANNER_ERROR_EVENT, { detail }))
  } catch {
    /* nunca debe romper la página */
  }
  console.warn(`[banners] ${detail.positionId} (${detail.provider}): ${detail.message}`)
}
