// Errores del navegador al registro (ADR 0037): el sitio y el panel mandan sus errores no atrapados a la
// API (`/api/public/client-error`) con `sendBeacon`, sin esperar respuesta. Como mucho 5 por página y sin
// repetir el mismo; los de scripts de otros sitios (publicidad, extensiones) no traen datos y no se mandan.

const MAX_PER_PAGE = 5

export function installErrorReporter(source: 'sitio' | 'panel', endpoint: string): () => void {
  if (typeof window === 'undefined' || typeof navigator.sendBeacon !== 'function') return () => undefined
  const sent = new Set<string>()
  const send = (message: string, detail: string) => {
    // «Script error.»: un script de otro origen; ResizeObserver: aviso inofensivo del navegador.
    if (!message || message === 'Script error.' || message.includes('ResizeObserver loop')) return
    if (sent.size >= MAX_PER_PAGE || sent.has(message)) return
    sent.add(message)
    const body = JSON.stringify({ source, message: message.slice(0, 300), detail: detail.slice(0, 2000), path: window.location.pathname })
    try {
      navigator.sendBeacon(endpoint, body)
    } catch {
      /* sin red: no hay a dónde mandarlo */
    }
  }
  const onError = (e: ErrorEvent) => send(e.message, e.error instanceof Error ? (e.error.stack ?? '') : `${e.filename}:${e.lineno}`)
  const onRejection = (e: PromiseRejectionEvent) => {
    const r: unknown = e.reason
    send(r instanceof Error ? r.message : String(r), r instanceof Error ? (r.stack ?? '') : '')
  }
  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onRejection)
  return () => {
    window.removeEventListener('error', onError)
    window.removeEventListener('unhandledrejection', onRejection)
  }
}
