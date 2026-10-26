import { useState, type DragEvent } from 'react'
import { DRAG_MIME, useDrag } from './dndContext'
import type { DragPayload } from './types'

function readPayload(e: DragEvent, fallback: DragPayload | null): DragPayload | null {
  try {
    const raw = e.dataTransfer.getData(DRAG_MIME)
    if (raw) return JSON.parse(raw) as DragPayload
  } catch {
    /* algunos navegadores no exponen datos durante dragover */
  }
  return fallback
}

interface UseDropListOptions {
  /** Devuelve true si este contenedor acepta el payload (decide si se muestra el indicador). */
  accepts: (payload: DragPayload) => boolean
  onDrop: (payload: DragPayload, index: number) => void
}

/**
 * Contenedor que acepta soltar elementos (aplicar `handlers` al contenedor). Los hijos
 * arrastrables deben tener el atributo data-dnd-item. El índice de inserción se calcula con la
 * mitad vertical de cada hijo en las listas, y por filas y mitad horizontal en las cuadrículas.
 */
export function useDropList({ accepts, onDrop }: UseDropListOptions) {
  const { payload, current, end } = useDrag()
  const [rawIndex, setIndex] = useState<number | null>(null)
  // Sin arrastre activo no se muestra indicador (se deriva, no hace falta un efecto).
  const index = payload ? rawIndex : null

  const computeIndex = (e: DragEvent): number => {
    const el = e.currentTarget as HTMLElement
    const box = el.getBoundingClientRect()
    const items = Array.from(el.querySelectorAll<HTMLElement>(':scope > [data-dnd-item]'))
    for (let i = 0; i < items.length; i++) {
      const r = items[i].getBoundingClientRect()
      // Elementos a lo ancho (listas): decide la mitad vertical. Elementos en fila (carruseles,
      // tarjetas en columnas): una fila de más arriba va antes; en la misma fila, la mitad horizontal.
      if (r.width > box.width * 0.6) {
        if (e.clientY < r.top + r.height / 2) return i
      } else if (e.clientY < r.top || (e.clientY <= r.bottom && e.clientX < r.left + r.width / 2)) {
        return i
      }
    }
    return items.length
  }

  const handlers = {
    onDragOver: (e: DragEvent) => {
      const p = current()
      if (!p || !accepts(p)) return
      e.preventDefault()
      e.stopPropagation()
      e.dataTransfer.dropEffect = 'move'
      const next = computeIndex(e)
      if (next !== index) setIndex(next)
    },
    onDragLeave: (e: DragEvent) => {
      if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) setIndex(null)
    },
    onDrop: (e: DragEvent) => {
      const p = readPayload(e, current())
      if (!p || !accepts(p)) return
      e.preventDefault()
      e.stopPropagation()
      const at = computeIndex(e)
      setIndex(null)
      end()
      onDrop(p, at)
    },
  }

  const active = payload !== null && accepts(payload)
  return { index, handlers, active }
}
