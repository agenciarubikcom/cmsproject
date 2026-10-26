import { useCallback, useState, type MouseEvent } from 'react'

export interface MenuPosition {
  x: number
  y: number
}

/**
 * Estado de un menú contextual: abrir en el puntero (clic derecho / botón ⋯) o debajo de un
 * elemento, y cerrar. Se usa junto con <ContextMenu>.
 */
export function useContextMenu() {
  const [position, setPosition] = useState<MenuPosition | null>(null)

  const openAtPointer = useCallback((e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setPosition({ x: e.clientX, y: e.clientY })
  }, [])

  /** Abre el menú debajo del elemento; `alignRight` lo alinea a su borde derecho (ancho estimado del menú). */
  const openBelow = useCallback((el: Element, alignRight = false) => {
    const r = el.getBoundingClientRect()
    setPosition({ x: alignRight ? r.right - 240 : r.left, y: r.bottom + 4 })
  }, [])

  const close = useCallback(() => setPosition(null), [])

  return { position, openAtPointer, openBelow, close }
}
