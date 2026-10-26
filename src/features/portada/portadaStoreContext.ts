import { createContext, useContext } from 'react'
import type { PortadaAction } from './reducer'
import type { ChangeSummary } from './changes'
import type { PortadaData, PortadaDoc } from './types'

export type SaveStatus = 'clean' | 'dirty' | 'saving' | 'error'

export interface PortadaStore {
  data: PortadaData
  /** Última versión guardada (para deshacer los cambios de una parte, como un bloque). */
  savedDoc: PortadaDoc
  dispatch: (action: PortadaAction) => void
  status: SaveStatus
  savedAt: string | null
  lastError: string | null
  /** Diferencias entre lo último guardado y el borrador. */
  changes: ChangeSummary
  /** Páginas y widgets afectados por cambios pendientes. */
  changedContainers: Set<string>
  /** Motivo por el que no se puede guardar, o null. */
  saveBlocker: string | null
  save: () => Promise<boolean>
  discard: () => void
  restoreDemo: () => Promise<void>
}

export const StoreContext = createContext<PortadaStore | null>(null)

export function usePortada(): PortadaStore {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('usePortada debe usarse dentro de PortadaStoreProvider')
  return ctx
}
