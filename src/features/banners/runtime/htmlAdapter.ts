// Proveedor 'html': el snippet corre dentro de un iframe sandbox con documento propio (srcdoc).
// Sin allow-same-origin, el iframe tiene un origen opaco: no puede leer el DOM, las cookies ni el
// almacenamiento del sitio o del CMS, ni navegar la página que lo contiene.
import type { AdAdapter } from './adapters'

/**
 * Documento del iframe. Única transformación del snippet: se envuelve, sin cambios, en un documento
 * HTML mínimo (sin márgenes, enlaces en pestaña nueva y sin referer).
 */
export function buildSrcdoc(code: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><base target="_blank"><style>html,body{margin:0;padding:0;overflow:hidden;background:transparent}</style></head><body>${code}</body></html>`
}

export interface FrameOptions {
  width: number
  height: number
  /** Sitio público: los clics en el anuncio pueden abrir una pestaña nueva. La prueba del panel no. */
  allowPopups: boolean
  title: string
}

export function createSandboxedFrame(code: string, opts: FrameOptions): HTMLIFrameElement {
  const frame = document.createElement('iframe')
  frame.setAttribute('sandbox', opts.allowPopups ? 'allow-scripts allow-popups allow-popups-to-escape-sandbox' : 'allow-scripts')
  frame.setAttribute('referrerpolicy', 'no-referrer')
  frame.setAttribute('loading', 'lazy')
  frame.title = opts.title
  frame.width = String(opts.width || '100%')
  frame.height = String(opts.height)
  frame.style.border = '0'
  frame.style.display = 'block'
  frame.style.maxWidth = '100%'
  frame.srcdoc = buildSrcdoc(code)
  return frame
}

export const htmlAdapter: AdAdapter = {
  id: 'html',
  isolation: 'iframe',
  requiresConsent: true,
  async mount(slot, container) {
    const frame = createSandboxedFrame(slot.code, { width: slot.reserve.width, height: slot.reserve.height, allowPopups: true, title: 'Publicidad' })
    container.replaceChildren(frame)
    return { destroy: () => frame.remove() }
  },
}
