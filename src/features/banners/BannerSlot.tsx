// Banner en el panel (vista previa de Portada, Modo Contenido y editor de la posición).
// NUNCA ejecuta código publicitario: las creatividades de código se muestran como un marcador con el
// espacio reservado. Las imágenes sí se muestran (no son código).
import { Code2, ImageOff } from 'lucide-react'
import { useState } from 'react'
import { safeExternalUrl } from '../portada/blockDesign'
import { CONTENT_LABEL, DEVICE_LABEL, sizeLabel } from './model'
import { reserveStyle, type BannerRenderState } from './render'
import type { BannerDevice } from './types'
import { MediaImg } from '../../components/ui/MediaImg'

const JUSTIFY = { izquierda: 'flex-start', centro: 'center', derecha: 'flex-end' } as const

interface BannerSlotProps {
  state: Extract<BannerRenderState, { kind: 'visible' }>
  device: BannerDevice
  marginTop?: number
  marginBottom?: number
  /** Versión reducida (Modo Contenido): mismo espacio proporcional, menos texto. */
  compact?: boolean
  testId?: string
}

export function BannerSlot({ state, device, marginTop = 0, marginBottom = 0, compact = false, testId }: BannerSlotProps) {
  const { position, variant, reserve } = state
  const [broken, setBroken] = useState<string | null>(null)
  const size = variant.fluid && reserve.width === 0 ? `flexible × ${reserve.height}` : `${reserve.width}×${reserve.height}`
  const href = variant.contentType === 'imagen' && variant.image.url.trim() ? safeExternalUrl(variant.image.url) : null

  let body
  if (variant.contentType === 'imagen' && variant.image.src && broken !== variant.image.src) {
    const img = <MediaImg src={variant.image.src} alt={variant.image.alt} className="block size-full object-contain" draggable={false} onError={() => setBroken(variant.image.src)} data-testid="banner-image" />
    body = href ? (
      // En el panel el enlace no navega: muestra su destino.
      <a href={href} target={variant.image.newTab ? '_blank' : undefined} rel={`sponsored${variant.image.newTab ? ' noopener noreferrer' : ''}`} onClick={(e) => e.preventDefault()} title={`Destino: ${href}`} className="block size-full" data-testid="banner-link">
        {img}
      </a>
    ) : (
      img
    )
  } else {
    const failed = variant.contentType === 'imagen'
    body = (
      <div
        className={`flex size-full flex-col items-center justify-center gap-0.5 overflow-hidden font-sans leading-tight bg-[repeating-linear-gradient(135deg,var(--color-hover)_0_8px,var(--color-surface)_8px_16px)] p-1 text-center ring-1 ring-line ring-inset ${failed ? 'text-danger-ink' : 'text-ink-secondary'}`}
        data-testid="banner-placeholder"
      >
        {failed ? <ImageOff className="size-4 shrink-0" aria-hidden /> : <Code2 className="size-4 shrink-0" aria-hidden />}
        {!compact && <span className="line-clamp-1 text-xs font-semibold text-ink">{position.name}</span>}
        <span className="line-clamp-2 text-[11px]">
          {failed
            ? variant.image.src
              ? 'No se pudo cargar la imagen'
              : 'Imagen sin cargar'
            : `${CONTENT_LABEL.codigo}${variant.code.provider === 'gpt' ? ` · Ad Manager ${variant.code.adUnitPath}` : ' · HTML'}`}
        </span>
        <span className="text-[11px] tabular-nums">
          {size}
          {!compact && ` · ${DEVICE_LABEL[device]}${state.inherited ? ' (hereda de escritorio)' : ''}`}
        </span>
        {!compact && !failed && <span className="text-[10px]">No se ejecuta en el panel</span>}
      </div>
    )
  }

  return (
    <div
      className="flex w-full min-w-0"
      style={{ justifyContent: JUSTIFY[state.align], marginTop: marginTop || undefined, marginBottom: marginBottom || undefined }}
      data-testid={testId ?? `banner-${position.key}`}
      data-device={device}
      data-content-type={variant.contentType}
      data-align={state.align}
      aria-label={`Publicidad: ${position.name}`}
      role="region"
    >
      <div className="relative min-w-0 shrink overflow-hidden" style={reserveStyle(state)} data-testid="banner-space" data-reserve={size} title={`${position.name} · ${variant.sizes.map(sizeLabel).join(', ') || 'flexible'}`}>
        {body}
      </div>
    </div>
  )
}
