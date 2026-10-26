import { createContext, useContext, type DragEvent } from 'react'
import type { DragPayload } from './types'

export const DRAG_MIME = 'application/x-portada'

export interface DragContextValue {
  /** Payload para renderizar (se actualiza un tick después de iniciar el arrastre). */
  payload: DragPayload | null
  /** Payload vigente, disponible de inmediato en los eventos dragover/drop. */
  current: () => DragPayload | null
  start: (e: DragEvent, payload: DragPayload) => void
  end: () => void
}

export const DragContext = createContext<DragContextValue | null>(null)

export function useDrag(): DragContextValue {
  const ctx = useContext(DragContext)
  if (!ctx) throw new Error('useDrag debe usarse dentro de DragProvider')
  return ctx
}
