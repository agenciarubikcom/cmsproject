import { useEffect, useRef } from 'react'
import { createSandboxedFrame } from '../banners/runtime/htmlAdapter'
import type { SlotHtml } from './types'

/**
 * HTML de una posición en el **sitio público** (ADR 0019): corre en un iframe sandbox con documento
 * propio y sin `allow-same-origin` (origen opaco: no lee el DOM, las cookies ni el almacenamiento del
 * sitio). Ocupa la celda de la grilla. El panel nunca lo usa: muestra `HtmlSlotView` (marcador) y la
 * prueba aislada del editor, que se activa a mano.
 */
export function PublicHtmlSlot({ html }: { html: SlotHtml }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const host = ref.current
    if (!host || !html.code.trim()) return
    const frame = createSandboxedFrame(html.code, { width: 0, height: 0, allowPopups: true, title: html.title || 'Contenido HTML' })
    frame.removeAttribute('width')
    frame.removeAttribute('height')
    frame.style.width = '100%'
    frame.style.height = '100%'
    host.replaceChildren(frame)
    return () => frame.remove()
  }, [html.code, html.title])
  return <div ref={ref} className="size-full overflow-hidden" data-slot-kind="html" />
}
