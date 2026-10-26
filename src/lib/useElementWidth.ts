import { useEffect, useRef, useState } from 'react'

/** Ancho actual de un elemento (ResizeObserver). Sirve para elegir el breakpoint de una vista previa. */
export function useElementWidth<T extends HTMLElement>(initial = 1200) {
  const ref = useRef<T | null>(null)
  const [width, setWidth] = useState(initial)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((entries) => setWidth(Math.round(entries[0].contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return { ref, width }
}
