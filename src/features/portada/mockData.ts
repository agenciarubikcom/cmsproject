// DATOS DE DEMOSTRACIÓN. Todas las notas, lugares y personas son ficticios.
import { demoCategoryId } from '../taxonomy/demo'
import { SECTION_OF_PAGE } from './catalog'
import { applyPreset } from './blockLayout'
import { plantillaLayout } from './regionLayout'
import type { BlockLayoutConfig, Page, PortadaDoc, PortadaItem, PortadaObject } from './types'

/**
 * v3: las noticias pasan al módulo Contenidos (ver migrations.ts).
 * v4: bloques en grilla de 12 columnas (PortadaItem.id/layout y Page.blockLayouts).
 * v5: estructura de regiones editable por template (Template.regionLayout).
 * v6: secciones y tags por id de Categorías y Tags (ADR 0012).
 * v7: los widgets pasan a ser módulos reutilizables (ADR 0021).
 * v8: el título del encabezado de los bloques en grilla nace oculto.
 * v9: la cabecera y el pie del sitio se ven salvo que el template los deshabilite.
 */
export const SCHEMA_VERSION = 9

/** Bloque en grilla de demostración de la Home (también lo agrega la migración v3 → v4). */
export const DEMO_GRID_OBJECT_ID = 'obj-grilla-home'
/** Módulo de ejemplo que reemplazó al widget “Especial Deportes” (ADR 0021). */
export const DEMO_WIDGET_MODULE_ID = 'mod-wdg-deportes'

export function demoGridBlock(): { object: PortadaObject; items: PortadaItem[]; config: BlockLayoutConfig } {
  return {
    object: obj({ id: DEMO_GRID_OBJECT_ID, name: 'Bloque en grilla', type: 'grilla', count: 8 }),
    items: applyPreset([{ noteId: 'nota-008' }, { noteId: 'nota-015' }, { noteId: 'nota-018' }], 'principal-dos'),
    config: { preset: 'principal-dos', initialPreset: 'principal-dos', tablet: 'igual', mobile: 'apilado' },
  }
}

function obj(partial: Partial<PortadaObject> & Pick<PortadaObject, 'id' | 'name' | 'type'>): PortadaObject {
  return {
    source: 'manual',
    section: '',
    offset: 0,
    count: 4,
    order: 'manual',
    style: 'normal',
    showCopete: true,
    showImage: true,
    showAuthor: false,
    showDate: false,
    ...partial,
  }
}

function sectionPage(id: string, name: string, slug: string, aperturaNoteId: string): Page {
  return {
    id,
    kind: 'page',
    name,
    slug,
    categoryId: demoCategoryId(name),
    templateId: 'tpl-seccion',
    assignments: { 'obj-sec-apertura': [{ noteId: aperturaNoteId }] },
  }
}

/** Portada de demostración. Las notas que referencia (nota-001…) están en contenidos/mockData.ts. */
export function createDemoData(): PortadaDoc {
  const grid = demoGridBlock()
  const objects: Record<string, PortadaObject> = {}
  const add = (o: PortadaObject) => {
    objects[o.id] = o
    return o.id
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    objects,
    templates: [
      {
        id: 'tpl-home',
        description: 'Home · Dos columnas',
        plantillaId: 'dos-columnas',
        regionLayout: plantillaLayout('dos-columnas'),
        showHeader: true,
        showFooter: true,
        regions: {
          principal: [
            add(obj({ id: 'obj-apertura', name: 'Apertura', type: 'destacado', count: 1, style: 'imagen-grande', showAuthor: true })),
            add(obj({ id: 'obj-destacadas', name: 'Notas destacadas', type: 'listado', count: 4 })),
            // Era el widget “Especial Deportes”; desde el esquema 7 es un módulo reutilizable (ADR 0021).
            add(obj({ id: 'obj-widget-deportes', name: 'Especial Deportes', type: 'modulo', module: { moduleId: DEMO_WIDGET_MODULE_ID }, count: 0 })),
            add(obj({ id: 'obj-carrusel-cultura', name: 'Carrusel Cultura', type: 'carrusel', source: 'automatica', section: demoCategoryId('Cultura'), count: 4, order: 'recientes', showCopete: false })),
            add(grid.object),
          ],
          secundaria: [
            add(obj({ id: 'obj-ultimas', name: 'Últimas noticias', type: 'ultimas', source: 'automatica', count: 5, order: 'recientes', showImage: false, showCopete: false, showDate: true, style: 'compacto' })),
            add(obj({ id: 'obj-columna', name: 'Columna derecha', type: 'listado', count: 3, style: 'compacto', showCopete: false })),
          ],
        },
      },
      {
        id: 'tpl-seccion',
        description: 'Sección · Tres columnas',
        plantillaId: 'tres-columnas',
        regionLayout: plantillaLayout('tres-columnas'),
        showHeader: true,
        showFooter: true,
        regions: {
          principal: [
            add(obj({ id: 'obj-sec-apertura', name: 'Apertura de sección', type: 'destacado', count: 1, style: 'imagen-grande' })),
            add(obj({ id: 'obj-sec-listado', name: 'Más de la sección', type: 'listado', source: 'automatica', section: SECTION_OF_PAGE, offset: 1, count: 3, order: 'recientes' })),
          ],
          secundaria: [add(obj({ id: 'obj-sec-agenda', name: 'Agenda', type: 'listado', count: 3, style: 'compacto', showCopete: false }))],
          terciaria: [
            add(obj({ id: 'obj-sec-ultimas', name: 'Últimas del sitio', type: 'ultimas', source: 'automatica', count: 5, order: 'recientes', showImage: false, showCopete: false, style: 'compacto' })),
          ],
        },
      },
    ],
    pages: [
      {
        id: 'pag-home',
        kind: 'page',
        name: 'Home',
        slug: 'home',
        templateId: 'tpl-home',
        assignments: {
          'obj-apertura': [{ noteId: 'nota-001', tituloPortada: 'Valdemora estrena un parque para leer junto al río' }],
          'obj-destacadas': [{ noteId: 'nota-002' }, { noteId: 'nota-003' }, { noteId: 'nota-013' }],
          'obj-columna': [{ noteId: 'nota-006' }, { noteId: 'nota-008' }],
          [DEMO_GRID_OBJECT_ID]: grid.items,
        },
        blockLayouts: { [DEMO_GRID_OBJECT_ID]: grid.config },
      },
      sectionPage('pag-ciudad', 'Ciudad', 'ciudad', 'nota-006'),
      sectionPage('pag-economia', 'Economía', 'economia', 'nota-013'),
      sectionPage('pag-ciencia', 'Ciencia', 'ciencia', 'nota-003'),
      {
        ...sectionPage('pag-cultura', 'Cultura', 'cultura', 'nota-004'),
        assignments: {
          'obj-sec-apertura': [{ noteId: 'nota-004' }],
          'obj-sec-agenda': [{ noteId: 'nota-009' }, { noteId: 'nota-012' }],
        },
      },
      sectionPage('pag-deportes', 'Deportes', 'deportes', 'nota-005'),
    ],
  }
}
