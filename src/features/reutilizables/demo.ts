// Módulo de ejemplo (ADR 0021): el que reemplazó al widget de ejemplo “Especial Deportes”. Se arma con
// la misma conversión que se aplica a los widgets guardados, así el ejemplo y la migración coinciden.
import { demoCategoryId } from '../taxonomy/demo'
import { plantillaLayout } from '../portada/regionLayout'
import type { PortadaObject } from '../portada/types'
import type { ModuleDefinition } from './types'
import { convertWidgets } from './widgets'

const base = { source: 'manual', section: '', offset: 0, count: 4, order: 'manual', style: 'normal', showCopete: true, showImage: true, showAuthor: false, showDate: false } as const

/** El widget “Especial Deportes” tal como estaba en la Portada de ejemplo (esquema 6). */
function legacyDemoWidget(now: string): Record<string, unknown> {
  const objects: Record<string, PortadaObject> = {
    'obj-wdg-principal': { ...base, id: 'obj-wdg-principal', name: 'Nota principal del especial', type: 'destacado', count: 1, style: 'imagen-grande' },
    'obj-wdg-mas': { ...base, id: 'obj-wdg-mas', name: 'Más deportes', type: 'listado', source: 'automatica', section: demoCategoryId('Deportes'), count: 3, order: 'recientes', style: 'compacto', showCopete: false, showImage: false, showDate: true },
  }
  return {
    schemaVersion: 6,
    savedAt: now,
    templates: [{ id: 'tpl-widget-deportes', description: 'Widget · Dos columnas iguales', plantillaId: 'dos-iguales', regionLayout: plantillaLayout('dos-iguales'), regions: { izquierda: ['obj-wdg-principal'], derecha: ['obj-wdg-mas'] } }],
    objects,
    pages: [
      { id: 'wdg-deportes', kind: 'widget', name: 'Especial Deportes', slug: 'widget-especial-deportes', templateId: 'tpl-widget-deportes', color: 'verde', assignments: { 'obj-wdg-principal': [{ noteId: 'nota-010', tituloPortada: 'Maratón de Valdemora: inscripciones récord' }] } },
    ],
  }
}

export function createDemoModules(now = new Date().toISOString()): ModuleDefinition[] {
  return convertWidgets(legacyDemoWidget(now), now).modules
}
