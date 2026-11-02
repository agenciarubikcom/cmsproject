// Persistencia de las plantillas de notas. Igual que los demás repositorios: interfaz asíncrona,
// hoy sobre localStorage y mañana sobre una API, sin cambiar los componentes.
import { quarantine, readStored, RECOVERY_HINT, remoteSaved, removeStored, writeStored } from '../../lib/localStore'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import { NOTE_TEMPLATES_SCHEMA_VERSION, normalizeTemplate } from './model'
import { createDemoNoteTemplates, createSectionPresets, DEFAULT_SECTION_TEMPLATE_ID } from './presets'
import type { NoteTemplate, NoteTemplatesData } from './types'

export type NoteTemplatesLoadResult = { status: 'saved' | 'demo'; data: NoteTemplatesData } | { status: 'invalid'; data: NoteTemplatesData; reason: string }

export interface NoteTemplatesRepository {
  load(): Promise<NoteTemplatesLoadResult>
  save(data: Omit<NoteTemplatesData, 'schemaVersion'>): Promise<{ savedAt: string }>
  clear(): Promise<void>
}

/**
 * v5: el título del encabezado de las regiones en grilla nace oculto (Tipo de encabezado). Lo que
 * quedó visible en plantillas guardadas antes de la v5 se apaga una sola vez; desde el panel se puede
 * volver a activar.
 */
function hideRegionTitles(t: NoteTemplate): NoteTemplate {
  return {
    ...t,
    regions: t.regions.map((r) =>
      r.grid
        ? { ...r, grid: { ...r.grid, design: { ...r.grid.design, header: { ...r.grid.design.header, title: { ...r.grid.design.header.title, visible: false } } } } }
        : r,
    ),
  }
}

/**
 * v7: la plantilla deja de fijar su «Ancho del contenedor»; así las notas y las secciones miden lo mismo
 * que el contenedor del sitio, como el resto de las páginas. Desde el panel se puede volver a elegir uno.
 */
function useContainerWidth(t: NoteTemplate): NoteTemplate {
  if (t.styles.contentMaxWidth === undefined) return t
  const styles = { ...t.styles }
  delete styles.contentMaxWidth
  return { ...t, styles }
}

/** Lista guardada normalizada: plantillas válidas, ids únicos y una predeterminada que existe. */
export function normalizeTemplatesData(raw: unknown, now: string): NoteTemplatesData | null {
  const r = raw && typeof raw === 'object' ? (raw as Partial<NoteTemplatesData>) : null
  if (!r || !Array.isArray(r.templates)) return null
  // Sin versión guardada se asume anterior a la actual: los títulos se apagan igual.
  const legacy = typeof r.schemaVersion !== 'number' || r.schemaVersion < NOTE_TEMPLATES_SCHEMA_VERSION
  const seen = new Set<string>()
  const templates: NoteTemplate[] = []
  for (const item of r.templates) {
    const t = normalizeTemplate(item, now)
    if (!t || seen.has(t.id)) continue
    seen.add(t.id)
    templates.push(legacy ? useContainerWidth(hideRegionTitles(t)) : t)
  }
  const notes = templates.filter((t) => t.pageType === 'articulo')
  if (notes.length === 0) return null
  // v2 → v3 (ADR 0020): si no hay plantillas de sección, se suman las iniciales (nada existente cambia).
  if (!templates.some((t) => t.pageType === 'seccion')) {
    for (const t of createSectionPresets(now)) {
      const n = normalizeTemplate(t, now)
      if (n && !seen.has(n.id)) {
        seen.add(n.id)
        templates.push(n)
      }
    }
  }
  const pick = (id: unknown, kind: NoteTemplate['pageType'], preferred?: string) => {
    const list = templates.filter((t) => t.pageType === kind)
    if (typeof id === 'string' && list.some((t) => t.id === id)) return id
    return (list.find((t) => t.id === preferred) ?? list.find((t) => t.active) ?? list[0]).id
  }
  const defaultId = pick(r.defaultId, 'articulo')
  const defaultSectionId = pick(r.defaultSectionId, 'seccion', DEFAULT_SECTION_TEMPLATE_ID)
  // Plantillas de tags y de autores (ADR 0035): solo de sección; vacía = la predeterminada de secciones.
  const listing = (id: unknown) => (typeof id === 'string' && templates.some((t) => t.id === id && t.pageType === 'seccion') ? id : '')
  // Las predeterminadas siempre están activas (las usan las notas y las secciones sin plantilla).
  return {
    schemaVersion: NOTE_TEMPLATES_SCHEMA_VERSION,
    templates: templates.map((t) => (t.id === defaultId || t.id === defaultSectionId ? { ...t, active: true } : t)),
    defaultId,
    defaultSectionId,
    tagTemplateId: listing(r.tagTemplateId),
    authorTemplateId: listing(r.authorTemplateId),
  }
}

/**
 * Carga sincrónica (lee lib/localStore, sin esperas). La usa `load()` y el sitio público, que la
 * necesita al dibujar en el servidor (ADR 0026).
 */
export function loadNoteTemplatesNow(): NoteTemplatesLoadResult {
  const stored = readStored(STORAGE_KEYS.noteTemplates)
  if (stored.kind === 'error') return { status: 'invalid', data: createDemoNoteTemplates(), reason: stored.reason }
  if (stored.kind === 'empty') return { status: 'demo', data: createDemoNoteTemplates() }
  const raw = stored.envelope.data as Partial<NoteTemplatesData> | undefined
  if (typeof raw?.schemaVersion === 'number' && raw.schemaVersion > NOTE_TEMPLATES_SCHEMA_VERSION) {
    quarantine(STORAGE_KEYS.noteTemplates, stored.raw, 'Plantillas de una versión más nueva.')
    return { status: 'invalid', data: createDemoNoteTemplates(), reason: `Las plantillas de notas guardadas son de una versión más nueva. ${RECOVERY_HINT}` }
  }
  const data = normalizeTemplatesData(raw, stored.envelope.savedAt ?? new Date().toISOString())
  if (!data) {
    quarantine(STORAGE_KEYS.noteTemplates, stored.raw, 'Formato de plantillas inválido.')
    return { status: 'invalid', data: createDemoNoteTemplates(), reason: `Las plantillas de notas guardadas tienen un formato inválido. ${RECOVERY_HINT}` }
  }
  return { status: 'saved', data }
}

export const localStorageNoteTemplatesRepository: NoteTemplatesRepository = {
  async load() {
    return loadNoteTemplatesNow()
  },

  async save(data) {
    const savedAt = writeStored(STORAGE_KEYS.noteTemplates, { schemaVersion: NOTE_TEMPLATES_SCHEMA_VERSION, ...data } satisfies NoteTemplatesData)
    // Con la API local (ADR 0023), espera a que la base lo confirme.
    await remoteSaved(STORAGE_KEYS.noteTemplates)
    return { savedAt }
  },

  async clear() {
    removeStored(STORAGE_KEYS.noteTemplates)
    await remoteSaved(STORAGE_KEYS.noteTemplates)
  },
}

export const noteTemplatesRepository: NoteTemplatesRepository = localStorageNoteTemplatesRepository
