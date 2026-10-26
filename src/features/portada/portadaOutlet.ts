import { useOutletContext } from 'react-router-dom'

/** Lo que PortadaPage comparte con sus pantallas hijas. */
export interface PortadaOutletContext {
  /** Abre el diálogo “Guardar cambios” de Portada. */
  openSave: () => void
}

export function usePortadaOutlet(): PortadaOutletContext | undefined {
  return useOutletContext<PortadaOutletContext | undefined>()
}
