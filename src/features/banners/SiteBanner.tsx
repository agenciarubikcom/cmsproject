// Un banner visible, según dónde se dibuje (ADR 0025): en el panel, el marcador (`BannerSlot`, nunca
// ejecuta código); en el sitio público, `PublicBannerSlot`, el único camino que ejecuta código
// publicitario (aislado en un iframe sandbox o con el adaptador del proveedor, y solo con consentimiento).
import { mediaQuery, onlyClass, VIEWPORTS, type PerViewport } from '../general/site/responsive'
import { useSiteSurface } from '../general/site/surface'
import { useSettings } from '../general/settingsStoreContext'
import { BannerSlot } from './BannerSlot'
import type { BannerRenderState } from './render'
import { PublicBannerSlot } from './runtime/PublicBannerSlot'
import type { BannerDevice } from './types'

export function SiteBanner({
  state,
  device,
  marginTop = 0,
  marginBottom = 0,
  compact = false,
  testId,
}: {
  state: Extract<BannerRenderState, { kind: 'visible' }>
  device: BannerDevice
  marginTop?: number
  marginBottom?: number
  compact?: boolean
  testId?: string
}) {
  const { isPublic, consent } = useSiteSurface()
  if (!isPublic) return <BannerSlot state={state} device={device} marginTop={marginTop} marginBottom={marginBottom} compact={compact} testId={testId} />
  return (
    <div style={{ marginTop, marginBottom }} data-testid={testId}>
      <PublicBannerSlot state={state} device={device} consent={consent} />
    </div>
  )
}

/**
 * Sitio público con el tamaño de pantalla por CSS (ADR 0026, etapa 3): el espacio de cada dispositivo,
 * visible solo en su tamaño (sin saltos al cargar), y el código publicitario corre solo en el que
 * corresponde a la pantalla. Los dispositivos donde la posición no se muestra no ocupan lugar.
 */
export function ResponsiveSiteBanner({ states, marginTop = 0, marginBottom = 0, testId }: { states: PerViewport<BannerRenderState>; marginTop?: number; marginBottom?: number; testId?: string }) {
  const { consent } = useSiteSurface()
  const { saved } = useSettings()
  return (
    <div data-testid={testId}>
      {VIEWPORTS.map((bp) => {
        const state = states[bp]
        if (state.kind !== 'visible') return null
        return (
          <div key={bp} className={onlyClass(bp)} style={{ marginTop, marginBottom }} data-device={bp}>
            <PublicBannerSlot state={state} device={bp} consent={consent} media={mediaQuery(bp, saved.layout.breakpoints)} />
          </div>
        )
      })}
    </div>
  )
}
