// Estructura de regiones de un template en una grilla de 12 columnas. Funciones puras: las usan
// el reducer (validación), el editor de estructura y todas las vistas que dibujan regiones.
// Ver docs/decisions/0005.
import { collides, isValidCell } from './blockLayout'
import { GRID_COLUMNS, OBJECT_TYPES, PLANTILLAS } from './catalog'
import type { GridCell, PortadaObject, RegionLayout, Template } from './types'

/** Alto máximo de una región, en filas de la estructura. */
export const REGION_MAX_ROWS = 6
/** Ancho mínimo de una región vacía. */
export const REGION_MIN_SPAN = 2
/** plantillaId de un template cuya estructura se editó a mano. */
export const CUSTOM_PLANTILLA = 'personalizada'

/** Regiones de una plantilla de una sola fila (las de catalog.ts), ubicadas de izquierda a derecha. */
function rowOf(regions: Array<{ id: string; name: string; span: number }>, y = 0): RegionLayout[] {
  let x = 0
  return regions.map((r) => {
    const out = { ...r, x, y, h: 1 }
    x += r.span
    return out
  })
}

export interface RegionPreset {
  id: string
  name: string
  regions: RegionLayout[]
}

/**
 * Plantillas de estructura: las cuatro originales y otras de varias filas (propuesta propia).
 * Se reutilizan los ids “principal” y “secundaria” para que, al cambiar de plantilla, los objetos
 * se queden en su región siempre que sea posible.
 */
export const REGION_PRESETS: RegionPreset[] = [
  ...PLANTILLAS.map((p) => ({ id: p.id, name: p.name, regions: rowOf(p.regions) })),
  {
    id: 'cabecera-dos-columnas',
    name: 'Cabecera + dos columnas (12 / 8 + 4)',
    regions: [
      { id: 'cabecera', name: 'Cabecera', span: 12, x: 0, y: 0, h: 1 },
      { id: 'principal', name: 'Región principal', span: 8, x: 0, y: 1, h: 1 },
      { id: 'secundaria', name: 'Región secundaria', span: 4, x: 8, y: 1, h: 1 },
    ],
  },
  {
    id: 'lateral-alto',
    name: 'Dos regiones apiladas + lateral alto (8 / 8 + 4)',
    regions: [
      { id: 'principal', name: 'Región principal', span: 8, x: 0, y: 0, h: 1 },
      { id: 'inferior', name: 'Región inferior', span: 8, x: 0, y: 1, h: 1 },
      { id: 'secundaria', name: 'Lateral', span: 4, x: 8, y: 0, h: 2 },
    ],
  },
  {
    id: 'tres-iguales',
    name: 'Tres columnas iguales (4 + 4 + 4)',
    regions: rowOf([
      { id: 'principal', name: 'Región principal', span: 4 },
      { id: 'secundaria', name: 'Región secundaria', span: 4 },
      { id: 'terciaria', name: 'Región terciaria', span: 4 },
    ]),
  },
]

export function getRegionPreset(id: string): RegionPreset | undefined {
  return REGION_PRESETS.find((p) => p.id === id)
}

/** Estructura de una plantilla (si no existe, la primera). */
export function plantillaLayout(plantillaId: string): RegionLayout[] {
  return structuredClone((getRegionPreset(plantillaId) ?? REGION_PRESETS[0]).regions)
}

/** Regiones del template en orden de lectura (fila y después columna). */
export function templateRegions(template: Template): RegionLayout[] {
  return sortRegions(template.regionLayout ?? plantillaLayout(template.plantillaId))
}

export function sortRegions(regions: RegionLayout[]): RegionLayout[] {
  return [...regions].sort((a, b) => a.y - b.y || a.x - b.x)
}

export function regionCell(r: RegionLayout): GridCell {
  return { x: r.x, y: r.y, w: r.span, h: r.h }
}

/** Nombre visible de la estructura: el de la plantilla o “Personalizada”. */
export function structureLabel(template: Template): string {
  return getRegionPreset(template.plantillaId)?.name ?? 'Estructura personalizada'
}

/** Ancho mínimo de una región: el de sus objetos (p. ej., un carrusel necesita 6 columnas). */
export function regionMinSpan(objectIds: string[], objects: Record<string, PortadaObject>): number {
  return objectIds.reduce((m, id) => Math.max(m, objects[id] ? OBJECT_TYPES[objects[id].type].minSpan : 0), REGION_MIN_SPAN)
}

/**
 * Reparte los objetos en la estructura nueva: cada región conserva los suyos y los de las regiones
 * que desaparecen pasan a la primera región (en orden de lectura) donde entren. Devuelve null si
 * algún objeto no entra en ninguna.
 */
export function remapObjects(template: Template, regions: RegionLayout[], objects: Record<string, PortadaObject>): Record<string, string[]> | null {
  const ordered = sortRegions(regions)
  const next: Record<string, string[]> = Object.fromEntries(ordered.map((r) => [r.id, [...(template.regions[r.id] ?? [])]]))
  const orphans = Object.entries(template.regions)
    .filter(([id]) => !(id in next))
    .flatMap(([, ids]) => ids)
  for (const id of orphans) {
    const min = objects[id] ? OBJECT_TYPES[objects[id].type].minSpan : 0
    const target = ordered.find((r) => r.span >= min)
    if (!target) return null
    next[target.id].push(id)
  }
  return next
}

/** Devuelve un mensaje si la estructura no es válida para el template, o null. */
export function validateRegionLayout(regions: RegionLayout[], assignment: Record<string, string[]>, objects: Record<string, PortadaObject>): string | null {
  if (regions.length === 0) return 'El template necesita al menos una región.'
  const ids = regions.map((r) => r.id)
  if (new Set(ids).size !== ids.length) return 'Hay regiones con el mismo id.'
  for (const r of regions) {
    if (!r.name.trim()) return 'Todas las regiones necesitan un nombre.'
    if (!isValidCell(regionCell(r)) || r.h > REGION_MAX_ROWS) return `“${r.name}” queda fuera de las 12 columnas o tiene un tamaño no válido.`
    const min = regionMinSpan(assignment[r.id] ?? [], objects)
    if (r.span < min) {
      const blocking = (assignment[r.id] ?? []).filter((id) => objects[id] && OBJECT_TYPES[objects[id].type].minSpan > r.span).map((id) => `“${objects[id].name}”`)
      return `“${r.name}” necesita al menos ${min} columnas${blocking.length > 0 ? ` por ${blocking.join(', ')}` : ''}.`
    }
  }
  for (let i = 0; i < regions.length; i++) {
    for (let j = i + 1; j < regions.length; j++) {
      if (collides(regionCell(regions[i]), regionCell(regions[j]))) return `“${regions[i].name}” y “${regions[j].name}” se superponen.`
    }
  }
  return null
}

/** Primera posición libre para una región nueva de w × h. */
export function freeRegionSpot(regions: RegionLayout[], w: number, h = 1): GridCell {
  const cells = regions.map(regionCell)
  const width = Math.min(GRID_COLUMNS, w)
  for (let y = 0; ; y++) {
    for (let x = 0; x + width <= GRID_COLUMNS; x++) {
      const c = { x, y, w: width, h }
      if (!cells.some((o) => collides(o, c))) return c
    }
  }
}

/** Ubicación de la región en una grilla CSS de 12 columnas (vista previa y widgets). */
export function regionStyle(r: Pick<RegionLayout, 'x' | 'y' | 'span' | 'h'>): { gridColumn: string; gridRow: string } {
  return { gridColumn: `${r.x + 1} / span ${r.span}`, gridRow: `${r.y + 1} / span ${r.h}` }
}
