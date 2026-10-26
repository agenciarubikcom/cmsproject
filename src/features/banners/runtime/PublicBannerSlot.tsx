// Banner para el SITIO PÚBLICO (preparado; el sitio todavía no existe). Es el único lugar donde se
// ejecuta código publicitario: reserva el espacio antes de cargar, monta la creatividad con el
// adaptador del proveedor solo si hay consentimiento, limpia al desmontar y, si falla, deja un
// espacio vacío sin afectar al resto de la página. Sin refresco automático.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { safeExternalUrl } from '../../portada/blockDesign'
import { reserveStyle, type BannerRenderState } from '../render'
import type { BannerDevice } from '../types'
import { reportBannerError, type MountedSlot } from './adapters'
import { AD_ADAPTERS } from './registry'
import { claimSlotId, releaseSlotId } from './scriptLoader'
import { MediaImg } from '../../../components/ui/MediaImg'

const JUSTIFY = { izquierda: 'flex-start', centro: 'center', derecha: 'flex-end' } as const

/** `true` mientras la pantalla cumple la media query (sin ella, siempre). En el servidor, solo sin ella. */
function useMediaMatch(media: string | undefined): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (!media) return () => undefined
      const mq = window.matchMedia(media)
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    },
    () => !media || window.matchMedia(media).matches,
    () => !media,
  )
}

/**
 * `media`: con el tamaño de pantalla por CSS (sitio público), cada dispositivo tiene su espacio y el
 * código corre solo en el que corresponde a la pantalla (y se vuelve a evaluar si cambia el ancho).
 */
export function PublicBannerSlot({ state, device, consent, media }: { state: Extract<BannerRenderState, { kind: 'visible' }>; device: BannerDevice; consent: boolean; media?: string }) {
  const { position, variant, reserve } = state
  const ref = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const active = useMediaMatch(media)

  useEffect(() => {
    if (!active || variant.contentType !== 'codigo' || !ref.current) return
    const adapter = AD_ADAPTERS[variant.code.provider]
    if (adapter.requiresConsent && !consent) return
    const domId = claimSlotId(`ad-${position.key}-${device}`)
    let mounted: MountedSlot | null = null
    let cancelled = false
    adapter
      .mount({ domId, positionId: position.id, sizes: variant.sizes, fluid: variant.fluid, reserve, code: variant.code.code, adUnitPath: variant.code.adUnitPath }, ref.current)
      .then((m) => (cancelled ? m.destroy() : (mounted = m)))
      .catch((err: unknown) => {
        reportBannerError({ positionId: position.id, provider: variant.code.provider, message: err instanceof Error ? err.message : 'Error del proveedor' })
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
      mounted?.destroy()
      releaseSlotId(domId)
    }
  }, [active, consent, device, position.id, position.key, reserve, variant])

  // Con un espacio por dispositivo, la imagen diferida: los navegadores no descargan las que están ocultas.
  const href = variant.contentType === 'imagen' && variant.image.url.trim() ? safeExternalUrl(variant.image.url) : null
  const img = variant.contentType === 'imagen' && variant.image.src ? <MediaImg src={variant.image.src} alt={variant.image.alt} className="block size-full object-contain" loading={media ? 'lazy' : undefined} onError={() => setFailed(true)} /> : null
  return (
    <div className="flex w-full" style={{ justifyContent: JUSTIFY[state.align] }} aria-label="Publicidad" role="region">
      <div ref={ref} className="overflow-hidden" style={reserveStyle(state)} data-failed={failed || undefined}>
        {!failed && img && (href ? <a href={href} target={variant.image.newTab ? '_blank' : undefined} rel={`sponsored${variant.image.newTab ? ' noopener noreferrer' : ''}`}>{img}</a> : img)}
      </div>
    </div>
  )
}
