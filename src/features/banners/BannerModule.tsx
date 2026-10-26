// Módulo Banner de Portada (objeto de tipo 'banner') dibujado en el panel: resuelve su posición del
// catálogo y muestra el espacio reservado. No ejecuta código publicitario.
import { EyeOff } from 'lucide-react'
import type { PortadaObject } from '../portada/types'
import { BannerBoundary } from './BannerBoundary'
import { ResponsiveSiteBanner, SiteBanner } from './SiteBanner'
import { perViewport } from '../general/site/responsive'
import { useBanners } from './bannersStoreContext'
import { getPlacement } from './placement'
import { bannerRenderState } from './render'
import type { BannerDevice } from './types'

interface BannerModuleProps {
  object: PortadaObject
  /** 'auto': sitio público con el tamaño de pantalla por CSS (`ResponsiveSiteBanner`). */
  device: BannerDevice | 'auto'
  /**
   * editor: Modo Contenido (versión compacta; si no se muestra, dice por qué).
   * preview: vista previa del sitio (si no se muestra, no ocupa lugar, como en el sitio público).
   */
  mode: 'editor' | 'preview'
}

export function BannerModule({ object, device, mode }: BannerModuleProps) {
  const { positions } = useBanners()
  const placement = getPlacement(object)
  const position = positions.find((p) => p.id === placement.positionId)
  if (device === 'auto') return <ResponsiveSiteBanner states={perViewport((bp) => bannerRenderState(position, placement, bp))} marginTop={placement.marginTop} marginBottom={placement.marginBottom} testId={`preview-banner-${object.id}`} />
  const state = bannerRenderState(position, placement, device)
  if (state.kind === 'oculto') {
    if (mode === 'preview') return null
    return (
      <p className="flex items-center gap-1.5 rounded-md bg-hover px-2 py-1.5 text-xs text-ink-secondary" data-testid={`banner-hidden-${object.id}`}>
        <EyeOff className="size-3.5 shrink-0" aria-hidden /> {state.reason}
        {position ? ` · ${position.name}` : ''}
      </p>
    )
  }
  return (
    <BannerBoundary positionId={state.position.id} provider={state.variant.code.provider}>
      <SiteBanner
        state={state}
        device={device}
        compact={mode === 'editor'}
        marginTop={mode === 'preview' ? placement.marginTop : 0}
        marginBottom={mode === 'preview' ? placement.marginBottom : 0}
        testId={mode === 'preview' ? `preview-banner-${object.id}` : `banner-module-${object.id}`}
      />
    </BannerBoundary>
  )
}
