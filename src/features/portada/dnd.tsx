// Drag and drop nativo (HTML5) para objetos dentro de regiones y notas dentro de objetos.
// Ver docs/decisions/0001-drag-and-drop-nativo.md para el porqué de no usar Gridstack aquí.
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { DragContext, DRAG_MIME } from './dndContext'
import type { DragPayload } from './types'

export function DragProvider({ children }: { children: ReactNode }) {
  const [payload, setPayload] = useState<DragPayload | null>(null)
  const live = useRef<DragPayload | null>(null)

  const start = useCallback((e: DragEvent, p: DragPayload) => {
    e.stopPropagation()
    live.current = p
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData(DRAG_MIME, JSON.stringify(p))
    e.dataTransfer.setData('text/plain', p.kind === 'note' ? p.noteId : p.objectId)
    // Diferir el cambio de estado evita que el navegador cancele el arrastre al re-renderizar.
    window.setTimeout(() => setPayload(p), 0)
  }, [])

  const end = useCallback(() => {
    live.current = null
    setPayload(null)
  }, [])
  const current = useCallback(() => live.current, [])

  useEffect(() => {
    const clear = () => {
      live.current = null
      setPayload(null)
    }
    window.addEventListener('dragend', clear)
    window.addEventListener('drop', clear)
    return () => {
      window.removeEventListener('dragend', clear)
      window.removeEventListener('drop', clear)
    }
  }, [])

  const value = useMemo(() => ({ payload, current, start, end }), [payload, current, start, end])
  return <DragContext.Provider value={value}>{children}</DragContext.Provider>
}
