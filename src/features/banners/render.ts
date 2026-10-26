// Qué muestra un módulo Banner en un dispositivo (funciones puras, compartidas por el panel y el sitio).
import type { CSSProperties } from 'react'
import type { BannerPlacement } from '../portada/types'
import { effectiveVariant, reserveOf } from './model'
import { placementAlign } from './placement'
import type { BannerAlign, BannerDevice, BannerPosition, BannerSize, BannerVariant } from './types'

export type BannerRenderState =
  | { kind: 'visible'; position: BannerPosition; variant: BannerVariant; inherited: boolean; align: BannerAlign; reserve: BannerSize }
  | { kind: 'oculto'; reason: string }

export function bannerRenderState(position: BannerPosition | undefined, placement: BannerPlacement | null, device: BannerDevice): BannerRenderState {
  if (placement && !placement.positionId) return { kind: 'oculto', reason: 'Sin posición asignada' }
  if (!position) return { kind: 'oculto', reason: 'La posición ya no existe' }
  if (placement && !placement.enabled) return { kind: 'oculto', reason: 'Módulo desactivado' }
  if (!position.enabled) return { kind: 'oculto', reason: 'Posición desactivada' }
  const eff = effectiveVariant(position, device)
  if (!eff) return { kind: 'oculto', reason: 'Oculto en este dispositivo' }
  return { kind: 'visible', position, variant: eff.variant, inherited: eff.inherited, align: placement ? placementAlign(placement, position) : position.align, reserve: reserveOf(eff.variant) }
}

/** Caja con el espacio reservado: ancho fijo (o todo el ancho si es flexible) y proporción fija. */
export function reserveStyle(state: Extract<BannerRenderState, { kind: 'visible' }>): CSSProperties {
  const { reserve, variant } = state
  const cap = variant.maxWidth > 0 ? `min(100%, ${variant.maxWidth}px)` : '100%'
  return variant.fluid
    ? { width: reserve.width > 0 ? reserve.width : '100%', maxWidth: cap, minHeight: reserve.height }
    : // Proporción fija: si la región es más angosta, el espacio se achica sin deformarse.
      { width: reserve.width, maxWidth: cap, aspectRatio: `${reserve.width} / ${reserve.height}` }
}

