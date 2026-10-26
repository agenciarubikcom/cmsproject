// Punto de integración para medir los clics en sponsors (sin analítica todavía).
// Cada clic emite un evento del navegador con los datos del sponsor. Una etapa posterior puede
// escucharlo y enviarlo a un servicio de medición sin tocar los componentes:
//   window.addEventListener(SPONSOR_CLICK_EVENT, (e) => enviar((e as CustomEvent<SponsorClick>).detail))

export const SPONSOR_CLICK_EVENT = 'cms:sponsor-click'

export interface SponsorClick {
  /** Nombre interno del sponsor. */
  sponsor: string
  /** Id del sponsor dentro del bloque y su posición en el grupo (1 = primero). */
  sponsorId: string
  position: number
  pageId: string
  objectId: string
  href: string
  /** Dónde ocurrió el clic: vista previa del CMS o sitio público. */
  context: 'preview' | 'site'
}

export function trackSponsorClick(detail: SponsorClick): void {
  try {
    window.dispatchEvent(new CustomEvent<SponsorClick>(SPONSOR_CLICK_EVENT, { detail }))
  } catch {
    /* la medición nunca debe romper la navegación */
  }
}
