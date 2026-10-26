// Nombre legible del lugar de una colocación (template y región de Portada, o plantilla de notas).
import type { NoteTemplate } from '../notetemplates/types'
import { templateRegions } from '../portada/regionLayout'
import type { PortadaDoc } from '../portada/types'
import type { ModulePlacement } from './types'

export function placementLabel(p: ModulePlacement, portada: Pick<PortadaDoc, 'templates' | 'pages'>, noteTemplates: NoteTemplate[]): { where: string; detail: string; to: string | null } {
  const t = p.target
  if (!t) return { where: 'Sin ubicar', detail: 'Se agregó en un editor y todavía no se guardó.', to: null }
  if (t.kind === 'portada') {
    const tpl = portada.templates.find((x) => x.id === t.templateId)
    const region = tpl ? templateRegions(tpl).find((r) => r.id === t.regionId) : undefined
    const using = portada.pages.filter((pg) => pg.templateId === t.templateId)
    const pages = using.map((pg) => pg.name)
    return {
      where: `Portada · template “${tpl?.description || t.templateId}”`,
      detail: `${region?.name ?? 'Región'}, posición ${p.order + 1}${pages.length ? ` · lo usan: ${pages.join(', ')}` : ' · ninguna página usa este template'}`,
      to: using[0] ? `/portada/template?pagina=${encodeURIComponent(using[0].slug)}` : '/portada/template',
    }
  }
  const nt = noteTemplates.find((x) => x.id === t.templateId)
  const region = nt?.regions.find((r) => r.id === t.regionId)
  // Las plantillas de sección (ADR 0020) son de la misma colección; se editan en Diseño de secciones.
  const section = nt?.pageType === 'seccion'
  return { where: `${section ? 'Diseño de secciones' : 'Diseño de notas'} · “${nt?.name ?? t.templateId}”`, detail: `${region?.name ?? 'Región'}, posición ${p.order + 1}`, to: `${section ? '/disenos-secciones' : '/disenos-notas'}/${encodeURIComponent(t.templateId)}` }
}
