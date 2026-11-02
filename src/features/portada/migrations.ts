// Migraciones del documento de Portada entre versiones de esquema.
// Cada migración recibe el documento de la versión N y devuelve el de la versión N+1,
// conservando lo que el usuario guardó.
import { plantillaLayout } from './regionLayout'
import { createDemoData, DEMO_GRID_OBJECT_ID, demoGridBlock, SCHEMA_VERSION } from './mockData'
import { selectionNamesToIds, type NameResolver } from '../taxonomy/resolver'
import { SECTION_OF_PAGE } from './catalog'
import type { Page, PortadaDoc, PortalPage } from './types'
import { convertWidgets } from '../reutilizables/widgets'

type AnyDoc = { schemaVersion?: number } & Record<string, unknown>

/**
 * v1 → v2: páginas con `kind` y `section`; se agregan las entidades de demostración nuevas que falten.
 * Las noticias se dejan como estaban: a partir de v3 las importa el módulo Contenidos.
 */
function v1ToV2(doc: AnyDoc): AnyDoc {
  // En v1 las páginas no tenían `kind` ni `section` y no existían widgets.
  type V1Page = Omit<Page, 'kind'> & { kind?: undefined }
  const d = doc as unknown as Omit<PortadaDoc, 'pages'> & { pages: V1Page[] }
  const demo = createDemoData()
  const pages: Page[] = d.pages.map((p) => ({
    ...p,
    kind: 'page',
    section: p.slug === 'cultura' ? 'Cultura' : undefined,
  }))
  const pageIds = new Set(pages.map((p) => p.id))
  const templateIds = new Set(d.templates.map((t) => t.id))
  // Solo se agregan templates nuevos (no se tocan los que el usuario ya editó).
  const newTemplates = demo.templates.filter((t) => !templateIds.has(t.id))
  const newObjectIds = new Set(newTemplates.flatMap((t) => Object.values(t.regions).flat()))
  const objects = { ...d.objects }
  for (const id of newObjectIds) objects[id] = demo.objects[id]
  const newPages = demo.pages.filter((p) => !pageIds.has(p.id) && (templateIds.has(p.templateId) || newTemplates.some((t) => t.id === p.templateId)))
  return {
    ...d,
    schemaVersion: 2,
    templates: [...d.templates, ...newTemplates],
    objects,
    pages: [...pages, ...newPages],
  } as unknown as AnyDoc
}

/**
 * v2 → v3: las noticias salen del documento de Portada. El módulo Contenidos las importa antes
 * de esta migración (contenidos/migrations.ts) y Portada pasa a guardar solo referencias.
 */
function v2ToV3(doc: AnyDoc): AnyDoc {
  const rest = { ...doc }
  delete rest.notes
  return { ...rest, schemaVersion: 3 }
}

/**
 * v3 → v4: bloques en grilla. Los campos nuevos son opcionales; para que la función se vea, se
 * agrega el bloque de demostración al final de la región principal de la Home, si existe y no lo tiene.
 */
function v3ToV4(doc: AnyDoc): AnyDoc {
  const d = structuredClone(doc) as unknown as PortadaDoc
  const template = d.templates.find((t) => t.id === 'tpl-home')
  const home = d.pages.find((p): p is PortalPage => p.id === 'pag-home' && p.kind === 'page')
  if (template?.regions.principal && home && !d.objects[DEMO_GRID_OBJECT_ID]) {
    const grid = demoGridBlock()
    d.objects[DEMO_GRID_OBJECT_ID] = grid.object
    template.regions.principal = [...template.regions.principal, DEMO_GRID_OBJECT_ID]
    home.assignments = { ...home.assignments, [DEMO_GRID_OBJECT_ID]: grid.items }
    home.blockLayouts = { ...home.blockLayouts, [DEMO_GRID_OBJECT_ID]: grid.config }
  }
  return { ...(d as unknown as AnyDoc), schemaVersion: 4 }
}

/** v4 → v5: cada template guarda su estructura de regiones (la de su plantilla), que ahora se puede editar. */
function v4ToV5(doc: AnyDoc): AnyDoc {
  const d = structuredClone(doc) as unknown as PortadaDoc
  for (const t of d.templates) t.regionLayout ??= plantillaLayout(t.plantillaId)
  return { ...(d as unknown as AnyDoc), schemaVersion: 5 }
}

/**
 * v5 → v6 (ADR 0012): las secciones y los tags pasan de nombre a id de Categorías y Tags.
 * - páginas: `section` (nombre) → `categoryId`;
 * - objetos: `section` guarda el id (o '' / “la de la página”) y sus filtros, ids;
 * - configuraciones particulares por página: filtros con ids;
 * - enlaces “sección” de los encabezados y sponsors de las grillas: `categoryId`.
 * Necesita el traductor de nombres (lo da la migración de arranque, que crea lo que falte).
 */
export function v5ToV6(doc: AnyDoc, r: NameResolver): AnyDoc {
  const d = structuredClone(doc) as unknown as Record<string, unknown> & { pages?: unknown[]; objects?: Record<string, unknown> }
  const linkToId = (link: unknown) => {
    const l = link && typeof link === 'object' ? (link as Record<string, unknown>) : null
    if (!l) return link
    const { section, ...rest } = l
    return { ...rest, categoryId: typeof rest.categoryId === 'string' ? rest.categoryId : typeof section === 'string' ? r.category(section) : '' }
  }
  for (const o of Object.values(d.objects ?? {})) {
    const obj = o as Record<string, unknown>
    if (typeof obj.section === 'string' && obj.section && obj.section !== SECTION_OF_PAGE) obj.section = r.category(obj.section)
    if (obj.selection) obj.selection = selectionNamesToIds(obj.selection, r)
  }
  d.pages = (d.pages ?? []).map((raw) => {
    const p = { ...(raw as Record<string, unknown>) }
    if ('section' in p) {
      const name = p.section
      delete p.section
      const id = typeof name === 'string' && name ? r.category(name) : ''
      if (id) p.categoryId = id
    }
    const overrides = p.selectionOverrides as Record<string, Record<string, unknown>> | undefined
    if (overrides && typeof overrides === 'object') {
      p.selectionOverrides = Object.fromEntries(Object.entries(overrides).map(([k, v]) => [k, v && typeof v === 'object' ? { ...v, selection: selectionNamesToIds(v.selection, r) } : v]))
    }
    const designs = p.blockDesigns as Record<string, Record<string, unknown>> | undefined
    if (designs && typeof designs === 'object') {
      p.blockDesigns = Object.fromEntries(
        Object.entries(designs).map(([k, v]) => {
          if (!v || typeof v !== 'object') return [k, v]
          const header = v.header as Record<string, unknown> | undefined
          const sponsor = v.sponsor as Record<string, unknown> | undefined
          return [
            k,
            {
              ...v,
              ...(header ? { header: { ...header, link: linkToId(header.link) } } : {}),
              ...(sponsor && Array.isArray(sponsor.items) ? { sponsor: { ...sponsor, items: sponsor.items.map((it) => (it && typeof it === 'object' ? { ...(it as object), link: linkToId((it as Record<string, unknown>).link) } : it)) } } : {}),
            },
          ]
        }),
      )
    }
    return p
  })
  return { ...(d as AnyDoc), schemaVersion: 6 }
}

/**
 * v6 → v7 (ADR 0021): los widgets pasan a ser módulos reutilizables. El documento queda sin páginas
 * de widget y cada objeto “Widget” es un ancla de módulo. Las definiciones nuevas viajan en
 * `pendingModules` hasta que la migración de arranque las guarda en Módulos (otro repositorio).
 */
export function v6ToV7(doc: AnyDoc): AnyDoc {
  const now = new Date().toISOString()
  const { doc: next, modules, report } = convertWidgets(doc, now)
  return { ...next, schemaVersion: 7, ...(modules.length || report.length ? { pendingModules: modules, widgetReport: report } : {}) }
}

/**
 * v7 → v8: el título del encabezado de los bloques en grilla nace oculto. Lo que quedó visible en los
 * diseños guardados se apaga una sola vez (desde el panel se puede volver a activar). Los diseños se
 * guardan por página en `blockDesigns`, así que se recorre cada página.
 */
function v7ToV8(doc: AnyDoc): AnyDoc {
  const d = structuredClone(doc) as unknown as PortadaDoc
  for (const page of d.pages) {
    const designs = page.blockDesigns
    if (!designs) continue
    for (const design of Object.values(designs)) {
      if (design?.header?.title) design.header.title.visible = false
    }
  }
  return { ...(d as unknown as AnyDoc), schemaVersion: 8 }
}

/**
 * v8 → v9: la cabecera y el pie del sitio se ven siempre salvo que el template los deshabilite.
 * Los templates guardados nacen con ambos visibles (se pueden deshabilitar desde el editor).
 */
function v8ToV9(doc: AnyDoc): AnyDoc {
  const d = structuredClone(doc) as unknown as PortadaDoc
  for (const t of d.templates) {
    if (typeof t.showHeader !== 'boolean') t.showHeader = true
    if (typeof t.showFooter !== 'boolean') t.showFooter = true
  }
  return { ...(d as unknown as AnyDoc), schemaVersion: 9 }
}

const MIGRATIONS: Record<number, (doc: AnyDoc, r?: NameResolver) => AnyDoc | null> = {
  1: v1ToV2,
  2: v2ToV3,
  3: v3ToV4,
  4: v4ToV5,
  // Sin traductor no se puede: lo hace la migración de arranque (si no corrió, el documento no se usa).
  5: (doc, r) => (r ? v5ToV6(doc, r) : null),
  6: v6ToV7,
  7: v7ToV8,
  8: v8ToV9,
}

/**
 * Lleva un documento guardado hasta SCHEMA_VERSION. Devuelve null si no se puede migrar.
 * `resolver` hace falta para pasar de la versión 5 a la 6 (secciones y tags por id).
 */
export function migrate(doc: unknown, resolver?: NameResolver): { data: unknown; migratedFrom: number | null } | null {
  if (!doc || typeof doc !== 'object') return null
  let current = doc as AnyDoc
  const from = typeof current.schemaVersion === 'number' ? current.schemaVersion : null
  if (from === null || from > SCHEMA_VERSION) return null
  while ((current.schemaVersion as number) < SCHEMA_VERSION) {
    const step = MIGRATIONS[current.schemaVersion as number]
    if (!step) return null
    try {
      const next = step(current, resolver)
      if (!next) return null
      current = next
    } catch {
      return null
    }
  }
  return { data: current, migratedFrom: from === SCHEMA_VERSION ? null : from }
}
