import { createContext, useContext } from 'react'
import type { SettingsErrors } from './validation'
import type { SiteSettings } from './types'

export type SettingsStatus = 'clean' | 'dirty' | 'saving' | 'error'

export interface SettingsStore {
  /** Configuración guardada: la que usa el resto de la aplicación. */
  saved: SiteSettings
  /** Borrador que se edita en General (se aplica al guardar). */
  draft: SiteSettings
  update: (fn: (draft: SiteSettings) => SiteSettings) => void
  status: SettingsStatus
  savedAt: string | null
  lastError: string | null
  errors: SettingsErrors
  dirty: boolean
  save: () => Promise<boolean>
  /** Vuelve el borrador a lo guardado. */
  discard: () => void
  /** Carga los valores predeterminados en el borrador (hay que guardar para aplicarlos). */
  restoreDefaults: () => void
}

export const SettingsContext = createContext<SettingsStore | null>(null)

export function useSettings(): SettingsStore {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings debe usarse dentro de SettingsStoreProvider')
  return ctx
}
