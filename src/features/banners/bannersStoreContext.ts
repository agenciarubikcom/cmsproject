import { createContext, useContext } from 'react'
import type { BannerPosition } from './types'

export interface BannersStore {
  positions: BannerPosition[]
  /** Crea o reemplaza una posición y la guarda (actualiza la fecha de modificación). */
  savePosition: (p: BannerPosition) => Promise<boolean>
  /** Copia con id e identificador nuevos, desactivada para no publicarla por error. */
  duplicatePosition: (id: string) => Promise<BannerPosition | null>
  setEnabled: (id: string, enabled: boolean) => Promise<boolean>
  deletePosition: (id: string) => Promise<boolean>
  restoreDemo: () => Promise<void>
}

export const BannersContext = createContext<BannersStore | null>(null)

export function useBanners(): BannersStore {
  const ctx = useContext(BannersContext)
  if (!ctx) throw new Error('useBanners debe usarse dentro de BannersStoreProvider')
  return ctx
}
