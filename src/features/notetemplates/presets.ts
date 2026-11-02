// Plantillas iniciales (ADR 0010). Todas se arman con elementos reales y se pueden editar,
// duplicar o desactivar. “Nota estándar” reproduce la vista previa que tenían las notas antes de
// este módulo, así las notas existentes no cambian de aspecto.
import { createElement, createRegion, normalizeTemplate } from './model'
import type { ElementConfig, ElementInstance, ElementStyle, ElementType, NewsPreset, NoteTemplate, NoteTemplatesData, PageStyles, RegionStyle, TemplateRegion } from './types'
import { NOTE_TEMPLATES_SCHEMA_VERSION } from './model'

export const DEFAULT_TEMPLATE_ID = 'nt-estandar'
/** Plantilla de las secciones que no eligen ni heredan otra (ADR 0020). */
export const DEFAULT_SECTION_TEMPLATE_ID = 'st-estandar'

type El = [ElementType, { preset?: NewsPreset; config?: ElementConfig; style?: ElementStyle }?]

function builder(prefix: string) {
  let n = 0
  /** Fila de la estructura (12 columnas) que ocupa la próxima región: una por fila, como antes de la grilla. */
  let row = 0
  const id = (p: string) => `${prefix}-${p}-${++n}`
  const el = ([type, o = {}]: El): ElementInstance => {
    const e = createElement(type, id('el'), o.preset)
    return { ...e, config: { ...e.config, ...o.config }, style: { ...o.style } }
  }
  const region = (name: string, cols: El[][], spans: number[] = [12], extra: Partial<Pick<TemplateRegion, 'tablet' | 'stackOrder'>> & { style?: RegionStyle } = {}): TemplateRegion => {
    const r = createRegion(name, spans, id, { y: row++ })
    return {
      ...r,
      ...extra,
      style: extra.style ?? {},
      columns: r.columns.map((c, k) => ({ ...c, elements: (cols[k] ?? []).map(el) })),
      grid: r.grid
        ? {
            ...r.grid,
            cells: r.grid.cells.map((cell, k) => ({ ...cell, elements: (cols[k] ?? []).map(el) })),
          }
        : r.grid,
    }
  }
  return { region }
}

function template(id: string, name: string, description: string, now: string, styles: PageStyles, regions: (b: ReturnType<typeof builder>) => TemplateRegion[], pageType: NoteTemplate['pageType'] = 'articulo'): NoteTemplate {
  return { id, name, description, pageType, active: true, showHeader: true, showFooter: true, regions: regions(builder(id)), styles, createdAt: now, updatedAt: now }
}

/** Plantillas de sección iniciales (ADR 0020): se arman con elementos reales y se pueden editar. */
export function createSectionPresets(now: string): NoteTemplate[] {
  return [
    template(
      DEFAULT_SECTION_TEMPLATE_ID,
      'Sección estándar',
      'Encabezado de la sección y sus últimas noticias en lista, con una columna lateral. Es la de las secciones que no eligen otra.',
      now,
      { contentMaxWidth: 1180 },
      ({ region }) => [
        region('Cabecera del sitio', [[['cabecera-sitio']]], [12], { style: { contentWidth: 'completo' } }),
        region('Encabezado', [[['seccion-encabezado']]]),
        region('Noticias y lateral', [[['seccion-listado']], [['banner', { config: { positionId: 'bnr-lateral' } }]]], [8, 4], { tablet: 'apiladas' }),
        region('Pie del sitio', [[['pie-sitio']]], [12], { style: { contentWidth: 'completo' } }),
      ],
      'seccion',
    ),
    template(
      'st-tarjetas',
      'Sección en tarjetas',
      'Encabezado con imagen y las noticias en tarjetas de tres columnas, a todo el ancho.',
      now,
      { contentMaxWidth: 1180 },
      ({ region }) => [
        region('Cabecera del sitio', [[['cabecera-sitio']]], [12], { style: { contentWidth: 'completo' } }),
        region('Encabezado', [[['seccion-encabezado', { config: { showImage: true, showDescription: true, showSubsections: true, showPath: true } }]]]),
        region('Noticias', [[['seccion-listado', { config: { listStyle: 'tarjetas', cardColumns: 3, pageSize: 9 } }]]]),
        region('Pie del sitio', [[['pie-sitio']]], [12], { style: { contentWidth: 'completo' } }),
      ],
      'seccion',
    ),
  ]
}

export function createPresetTemplates(now: string): NoteTemplate[] {
  return [
    template(DEFAULT_TEMPLATE_ID, 'Nota estándar', 'Una columna de lectura. Es la plantilla de las notas sin una asignada.', now, {}, ({ region }) => [
      region('Cabecera del sitio', [[['cabecera-sitio']]], [12], { style: { contentWidth: 'completo' } }),
      region('Titular', [[['volanta'], ['titulo'], ['bajada'], ['metadatos']]]),
      region('Imagen', [[['imagen']]]),
      region('Cuerpo', [[['cuerpo'], ['tags']]]),
    ]),
    template('nt-ancho-completo', 'Imagen a ancho completo', 'Titular centrado y una foto que ocupa todo el ancho de la página.', now, { titleAlign: 'center', contentMaxWidth: 1100 }, ({ region }) => [
      region('Cabecera del sitio', [[['cabecera-sitio']]], [12], { style: { contentWidth: 'completo' } }),
      region('Titular', [[['seccion', { style: { align: 'center' } }], ['titulo'], ['bajada', { style: { align: 'center' } }], ['metadatos', { style: { align: 'center' } }]]], [12], { style: { paddingY: 16 } }),
      region('Imagen', [[['imagen', { config: { imageRatio: '16/9' } }]]], [12], { style: { fullBleed: true, contentWidth: 'completo' } }),
      region('Cuerpo', [[['cuerpo', { style: { align: 'center' } }], ['tags', { style: { align: 'center' } }]]]),
      region('Cierre', [[['separador'], ['noticias', { preset: 'relacionadas' }]]]),
      region('Pie del sitio', [[['pie-sitio']]], [12], { style: { contentWidth: 'completo' } }),
    ]),
    template('nt-lateral', 'Nota con columna lateral', 'Cuerpo a dos tercios y una columna lateral con publicidad y más noticias.', now, { contentMaxWidth: 1180 }, ({ region }) => [
      region('Cabecera del sitio', [[['cabecera-sitio']]], [12], { style: { contentWidth: 'completo' } }),
      region('Titular', [[['volanta'], ['titulo'], ['bajada'], ['metadatos', { config: { showUpdated: true } }]]]),
      region(
        'Principal y lateral',
        [
          [['imagen'], ['cuerpo'], ['tags']],
          [['banner', { config: { positionId: 'bnr-lateral' } }], ['noticias', { preset: 'seccion' }], ['noticias', { preset: 'autor' }]],
        ],
        [8, 4],
        { tablet: 'apiladas' },
      ),
      region('Relacionadas', [[['noticias', { preset: 'relacionadas' }]]]),
      region('Pie del sitio', [[['pie-sitio']]], [12], { style: { contentWidth: 'completo' } }),
    ]),
    template(
      'nt-analisis',
      'Análisis o entrevista',
      'Titular sobre fondo de color, tipografía serif y firma destacada.',
      now,
      { headingFont: 'georgia', summaryFont: 'georgia', titleSize: 44 },
      ({ region }) => [
        region('Cabecera del sitio', [[['cabecera-sitio']]], [12], { style: { contentWidth: 'completo' } }),
        region('Titular', [[['seccion'], ['titulo'], ['bajada'], ['metadatos', { config: { ruled: false, showUpdated: true } }]]], [12], {
          style: { bg: '#f3eee4', text: '#1f1a14', textSecondary: '#5c5348', paddingY: 32, paddingX: 32, fullBleed: true },
        }),
        region('Cuerpo', [[['imagen', { config: { imageRatio: '3/2' } }], ['cuerpo'], ['separador'], ['noticias', { preset: 'autor' }]]]),
        region('Pie del sitio', [[['pie-sitio']]], [12], { style: { contentWidth: 'completo' } }),
      ],
    ),
  ]
}

export function createDemoNoteTemplates(now = new Date().toISOString()): NoteTemplatesData {
  // Pasan por la misma normalización que lo guardado: guardar y volver a leer no cambia nada.
  const templates = [...createPresetTemplates(now), ...createSectionPresets(now)].map((t) => normalizeTemplate(t, now) ?? t)
  return { schemaVersion: NOTE_TEMPLATES_SCHEMA_VERSION, templates, defaultId: DEFAULT_TEMPLATE_ID, defaultSectionId: DEFAULT_SECTION_TEMPLATE_ID }
}
