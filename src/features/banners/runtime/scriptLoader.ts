// Carga de scripts globales de proveedores: cada URL se pide una sola vez aunque varios banners la
// necesiten, y todos esperan la misma promesa. Solo se usa en el sitio público (nunca en el panel).

const loading = new Map<string, Promise<void>>()

export function loadScriptOnce(src: string): Promise<void> {
  const existing = loading.get(src)
  if (existing) return existing
  const promise = new Promise<void>((resolve, reject) => {
    const el = document.createElement('script')
    el.src = src
    el.async = true
    el.onload = () => resolve()
    el.onerror = () => {
      loading.delete(src) // permite reintentar más tarde
      reject(new Error(`No se pudo cargar el script del proveedor (${new URL(src).host}).`))
    }
    document.head.appendChild(el)
  })
  loading.set(src, promise)
  return promise
}

/** Ids de contenedores en uso: evita colisiones si una posición aparece dos veces en la página. */
const claimed = new Set<string>()

export function claimSlotId(base: string): string {
  let id = base
  for (let i = 2; claimed.has(id); i++) id = `${base}-${i}`
  claimed.add(id)
  return id
}

export function releaseSlotId(id: string): void {
  claimed.delete(id)
}
