// Proveedor 'gpt' (Google Ad Manager). PREPARADO, todavía sin uso: el sitio público no existe.
// Carga gpt.js una sola vez, define el espacio con la ruta y los tamaños de la variante, lo muestra
// y lo destruye al desmontar. GPT corre en el contexto de la página (no en un iframe propio): es un
// proveedor confiable por decisión explícita. Sin refresco automático.
import type { AdAdapter } from './adapters'
import { loadScriptOnce } from './scriptLoader'

const GPT_SRC = 'https://securepubads.g.doubleclick.net/tag/js/gpt.js'

interface GptSlot {
  addService: (service: unknown) => GptSlot
}
interface Googletag {
  cmd: Array<() => void> | { push: (fn: () => void) => void }
  pubads: () => unknown
  defineSlot: (path: string, sizes: Array<[number, number]> | 'fluid', divId: string) => GptSlot | null
  enableServices: () => void
  display: (divId: string) => void
  destroySlots: (slots: GptSlot[]) => boolean
}

let servicesEnabled = false

export const gptAdapter: AdAdapter = {
  id: 'gpt',
  isolation: 'pagina',
  requiresConsent: true,
  async mount(slot, container) {
    const w = window as unknown as { googletag?: Googletag }
    w.googletag = w.googletag ?? ({ cmd: [] } as unknown as Googletag)
    await loadScriptOnce(GPT_SRC)
    const g = w.googletag
    const div = document.createElement('div')
    div.id = slot.domId
    container.replaceChildren(div)
    return new Promise((resolve, reject) => {
      g.cmd.push(() => {
        const sizes: Array<[number, number]> = slot.sizes.map((s) => [s.width, s.height])
        const defined = g.defineSlot(slot.adUnitPath, slot.fluid && sizes.length === 0 ? 'fluid' : sizes, slot.domId)
        if (!defined) {
          reject(new Error('Ad Manager no pudo definir el espacio (¿ruta repetida o inválida?).'))
          return
        }
        defined.addService(g.pubads())
        if (!servicesEnabled) {
          g.enableServices()
          servicesEnabled = true
        }
        g.display(slot.domId)
        resolve({ destroy: () => g.cmd.push(() => g.destroySlots([defined])) })
      })
    })
  },
}
