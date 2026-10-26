// Módulos Banner colocados en Portada (objetos de tipo 'banner'): valores predeterminados,
// normalización y uso de cada posición. Funciones puras.
import type { BannerPlacement, PortadaDoc, PortadaObject } from '../portada/types'
import { LIMITS } from './model'
import type { BannerAlign, BannerPosition } from './types'

export function defaultPlacement(): BannerPlacement {
  return { positionId: '', align: 'posicion', marginTop: 0, marginBottom: 0, enabled: true }
}

/** Colocación normalizada (objetos guardados antes o incompletos reciben valores predeterminados). */
export function getPlacement(object: PortadaObject): BannerPlacement {
  const r = (object.banner ?? {}) as Partial<BannerPlacement>
  const d = defaultPlacement()
  const margin = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(LIMITS.margin[1], Math.max(LIMITS.margin[0], v))) : 0)
  return {
    positionId: typeof r.positionId === 'string' ? r.positionId : d.positionId,
    align: (['posicion', 'izquierda', 'centro', 'derecha'] as const).includes(r.align as BannerPlacement['align']) ? (r.align as BannerPlacement['align']) : d.align,
    marginTop: margin(r.marginTop),
    marginBottom: margin(r.marginBottom),
    enabled: typeof r.enabled === 'boolean' ? r.enabled : true,
  }
}

export function placementAlign(placement: BannerPlacement, position: BannerPosition | undefined): BannerAlign {
  return placement.align === 'posicion' ? (position?.align ?? 'centro') : placement.align
}

export interface BannerUsage {
  objectId: string
  objectName: string
  templateId: string
  /** Páginas y widgets que usan el template donde está el módulo. */
  pages: Array<{ id: string; name: string; slug: string; kind: 'page' | 'widget' }>
}

/** Dónde se usa una posición: módulos Banner que la referencian y páginas que los muestran. */
export function positionUsage(doc: Pick<PortadaDoc, 'objects' | 'templates' | 'pages'>, positionId: string): BannerUsage[] {
  const out: BannerUsage[] = []
  for (const object of Object.values(doc.objects)) {
    if (object.type !== 'banner' || object.banner?.positionId !== positionId) continue
    const template = doc.templates.find((t) => Object.values(t.regions).some((ids) => ids.includes(object.id)))
    if (!template) continue
    out.push({
      objectId: object.id,
      objectName: object.name,
      templateId: template.id,
      pages: doc.pages.filter((p) => p.templateId === template.id).map((p) => ({ id: p.id, name: p.name, slug: p.slug, kind: p.kind })),
    })
  }
  return out
}

/** Nombres de las páginas (sin repetir) que muestran una posición. */
export function usagePageNames(usage: BannerUsage[]): string[] {
  return [...new Set(usage.flatMap((u) => u.pages.map((p) => (p.kind === 'widget' ? `Widget ${p.name}` : p.name))))]
}
