// Revisión de una plantilla antes de guardar (ADR 0010). Los avisos no impiden guardar; solo un
// error crítico (sin nombre) lo impide.
import type { BannerPosition } from '../banners/types'
import type { SiteSettings } from '../general/types'
import { ELEMENT_TYPES } from './catalog'
import { allElements, isGridRegion, regionContainers } from './model'
import { contrastIssues, resolvePage } from './styles'
import type { NoteTemplate } from './types'

export interface TemplateIssue {
  level: 'error' | 'warning'
  message: string
  /** Región o elemento al que se refiere (para seleccionarlo). */
  targetId?: string
}

export function validateTemplate(t: NoteTemplate, settings: SiteSettings, positions: BannerPosition[]): TemplateIssue[] {
  const out: TemplateIssue[] = []
  const warn = (message: string, targetId?: string) => out.push({ level: 'warning', message, targetId })
  if (!t.name.trim()) out.push({ level: 'error', message: 'La plantilla necesita un nombre.' })

  const elements = allElements(t)
  if (t.pageType === 'seccion') {
    if (!elements.some((e) => e.type === 'seccion-encabezado')) warn('No tiene Encabezado de la sección: la página se vería sin el nombre de la sección.')
    if (!elements.some((e) => e.type === 'seccion-listado')) warn('No tiene Noticias de la sección: la página no mostraría sus notas.')
  } else {
    if (!elements.some((e) => e.type === 'cuerpo')) warn('No tiene Cuerpo: las notas con esta plantilla se verían sin su texto.')
    if (!elements.some((e) => e.type === 'titulo')) warn('No tiene Título: las notas se verían sin titular.')
  }
  for (const type of Object.keys(ELEMENT_TYPES) as Array<keyof typeof ELEMENT_TYPES>) {
    const count = elements.filter((e) => e.type === type).length
    if (ELEMENT_TYPES[type].single && count > 1) warn(`${ELEMENT_TYPES[type].label} aparece ${count} veces.`)
  }

  const page = resolvePage(t.styles, settings)
  if (page.readingWidth.value > page.contentMaxWidth.value) warn(`El ancho de lectura (${page.readingWidth.value} px) es mayor que el del contenedor (${page.contentMaxWidth.value} px): se usará el del contenedor.`)

  for (const r of t.regions) {
    if (r.hidden.length === 3) warn(`La región “${r.name}” está oculta en todos los tamaños.`, r.id)
    const containers = regionContainers(r)
    if (containers.every((c) => c.elements.length === 0)) warn(`La región “${r.name}” está vacía.`, r.id)
    if (isGridRegion(r) && r.grid && r.grid.cells.length === 0) warn(`La región “${r.name}” está en modo grilla pero no tiene celdas.`, r.id)
    for (const c of containers)
      for (const e of c.elements) {
        const label = `${ELEMENT_TYPES[e.type].label} (en “${r.name}”)`
        if (e.hidden.length === 3) warn(`${label} está oculto en todos los tamaños.`, e.id)
        if (e.type === 'cuerpo' && 'span' in c && c.span < 6 && !isGridRegion(r) && r.columns.length > 1) warn(`${label} está en una columna angosta (${c.span} de 12): el texto se leerá apretado.`, e.id)
        if (e.type === 'modulo' && !e.config.moduleId) warn(`${label} no tiene módulo elegido.`, e.id)
        if (e.type === 'banner') {
          const p = positions.find((x) => x.id === e.config.positionId)
          if (!e.config.positionId) warn(`${label} no tiene posición publicitaria elegida.`, e.id)
          else if (!p) warn(`${label} usa una posición que ya no existe.`, e.id)
          else if (!p.enabled) warn(`${label} usa una posición desactivada: no se mostrará.`, e.id)
        }
      }
  }

  for (const c of contrastIssues(t, settings)) warn(`Contraste bajo (${c.ratio.toLocaleString('es')}:1, se recomienda 4,5:1): ${c.where}.`, c.targetId)
  return out
}
