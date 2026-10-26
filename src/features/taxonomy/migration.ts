// Migración de arranque a categorías y tags como entidades (ADR 0012). Corre una vez al abrir la app,
// antes de que carguen los módulos (main.tsx), y no hace nada si ya está todo convertido.
//
// 1. Arma las categorías y los tags a partir de los textos guardados (notas, Portada, filtros).
//    - Mismo nombre (sin espacios de más) = misma entidad. Nada más se unifica solo.
//    - Dos nombres distintos con la misma dirección (“Educación” / “educacion”) quedan como
//      entidades separadas y se anotan **para revisar** en Categorías / Tags.
//    - Los nombres de los datos de ejemplo reciben sus ids fijos (cat-001, tag-001…), así lo que
//      sigue siendo de ejemplo apunta a lo mismo.
// 2. Convierte a ids: notas (v1 → v2), Portada (v5 → v6) y plantillas de notas (v1 → v2).
// 3. Antes de reescribir cada módulo copia lo guardado a su respaldo (Respaldo de datos).
// Repetirla no duplica nada: lo convertido no se vuelve a tocar y los nombres ya existentes se reusan.
import { uid } from '../../lib/ids'
import { peekStored, quarantine, readStored, writeStored } from '../../lib/localStore'
import { STORAGE_KEYS, type StorageModule } from '../../lib/storageKeys'
import { importLegacyNotes } from '../contenidos/migrations'
import { migrate as migratePortada } from '../portada/migrations'
import { createDemoCategories, createDemoTags, DEMO_CATEGORY_IDS, DEMO_TAG_IDS } from './demo'
import { cleanName, freeSlug, normalizeTaxonomy, TAXONOMY_SCHEMA_VERSION, toSlug } from './model'
import { selectionNamesToIds, type NameResolver } from './resolver'
import type { Category, Tag, TaxonomyData, TaxonomyReview } from './types'

export interface TaxonomyMigrationReport {
  /** Módulos que se reescribieron. */
  changed: StorageModule[]
  createdCategories: number
  createdTags: number
  /** Posibles duplicados nuevos para revisar. */
  review: number
  /** Versión de Portada antes de convertirla (para que Portada muestre sus avisos de novedades). */
  portadaMigratedFrom: number | null
  /** Se trasladaron a Contenidos las notas que guardaba Portada (esquema ≤ 2). */
  legacyNotesImported: boolean
  errors: string[]
}

const BACKUP_REASON = 'Copia previa a la conversión de secciones y tags a Categorías y Tags (ADR 0012).'

type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

/** Traductor que crea lo que falta y anota posibles duplicados. */
function createResolver(tax: TaxonomyData, now: string, makeId: (prefix: string) => string) {
  const created = { categories: 0, tags: 0 }
  const review: TaxonomyReview[] = []

  const ensure = <T extends Category | Tag>(kind: 'category' | 'tag', list: T[], name: string, build: (id: string, name: string, slug: string) => T, demoIds: Record<string, string>): string => {
    const raw = name.trim()
    if (!raw) return ''
    // Ya es un id (datos de ejemplo agregados por una migración anterior): se respeta.
    if (list.some((x) => x.id === raw)) return raw
    const clean = cleanName(raw)
    const same = list.find((x) => x.name === clean)
    if (same) return same.id
    const demoId = demoIds[clean]
    const id = demoId && !list.some((x) => x.id === demoId) ? demoId : makeId(kind === 'category' ? 'cat' : 'tag')
    const base = toSlug(clean) || 'sin-nombre'
    const taken = list.find((x) => x.slug === base)
    const slug = taken ? freeSlug(clean, list.map((x) => x.slug)) : base
    list.push(build(id, clean, slug))
    if (kind === 'category') created.categories++
    else created.tags++
    if (taken) review.push({ id: `rev-${kind}-${id}`, kind, ids: [taken.id, id], reason: `“${taken.name}” y “${clean}” tienen la misma dirección (${taken.slug}). No se unificaron solos: revisá si son lo mismo.`, createdAt: now })
    return id
  }

  const resolver: NameResolver = {
    category: (name) =>
      ensure(
        'category',
        tax.categories,
        name,
        (id, n, slug) => ({ id, name: n, slug, description: '', image: '', imageAlt: '', parentId: null, active: true, sortOrder: Math.max(0, ...tax.categories.map((c) => c.sortOrder)) + 1, seoTitle: '', seoDescription: '', createdAt: now, updatedAt: now }),
        DEMO_CATEGORY_IDS,
      ),
    tag: (name) => ensure('tag', tax.tags, name, (id, n, slug) => ({ id, name: n, slug, description: '', image: '', imageAlt: '', active: true, createdAt: now, updatedAt: now }), DEMO_TAG_IDS),
  }
  return { resolver, created, review }
}

/** Nota guardada en la versión 1 (sección y tags como texto) → versión 2 (ids). El resto no cambia. */
export function noteToV2(note: Raw, r: NameResolver): Raw {
  const { section, tags, ...rest } = note
  const categoryId = typeof rest.categoryId === 'string' && rest.categoryId ? rest.categoryId : typeof section === 'string' ? r.category(section) : ''
  const fromNames = Array.isArray(tags) ? tags.filter((t): t is string => typeof t === 'string').map((t) => r.tag(t)) : []
  const existing = Array.isArray(rest.tagIds) ? rest.tagIds.filter((t): t is string => typeof t === 'string') : []
  const tagIds = [...new Set([...existing, ...fromNames].filter(Boolean))]
  const embeds = Array.isArray(rest.embeds) ? rest.embeds.map((e) => (isObj(e) && e.selection ? { ...e, selection: selectionNamesToIds(e.selection, r) } : e)) : rest.embeds
  return { ...rest, categoryId, tagIds, ...(rest.embeds !== undefined ? { embeds } : {}) }
}

/** Plantillas de notas v1 → v2: filtros de las listas de noticias con ids. */
export function noteTemplatesToV2(data: Raw, r: NameResolver): Raw {
  const templates = Array.isArray(data.templates)
    ? data.templates.map((t) => {
        if (!isObj(t) || !Array.isArray(t.regions)) return t
        return {
          ...t,
          regions: t.regions.map((reg) =>
            isObj(reg) && Array.isArray(reg.columns)
              ? {
                  ...reg,
                  columns: reg.columns.map((col) =>
                    isObj(col) && Array.isArray(col.elements)
                      ? { ...col, elements: col.elements.map((el) => (isObj(el) && el.type === 'noticias' && isObj(el.config) ? { ...el, config: { ...el.config, selection: selectionNamesToIds(el.config.selection, r) } } : el)) }
                      : col,
                  ),
                }
              : reg,
          ),
        }
      })
    : data.templates
  return { ...data, templates, schemaVersion: 2 }
}

/**
 * Corre la migración sobre lo guardado. `makeId` es inyectable para las pruebas.
 * Nunca lanza: los errores quedan en el informe y lo no convertido se intenta en el próximo arranque.
 */
export function runTaxonomyMigration(now = new Date().toISOString(), makeId: (prefix: string) => string = uid): TaxonomyMigrationReport {
  const report: TaxonomyMigrationReport = { changed: [], createdCategories: 0, createdTags: 0, review: 0, portadaMigratedFrom: null, legacyNotesImported: false, errors: [] }
  try {
    const taxStored = peekStored(STORAGE_KEYS.taxonomy)
    const notesStored = peekStored(STORAGE_KEYS.contenidos)
    const portadaStored = peekStored(STORAGE_KEYS.portada)
    const tplStored = peekStored(STORAGE_KEYS.noteTemplates)

    const version = (s: typeof notesStored) => (s.kind === 'ok' && isObj(s.envelope.data) && typeof s.envelope.data.schemaVersion === 'number' ? s.envelope.data.schemaVersion : null)
    const notesV = version(notesStored)
    // Notas que todavía estaban dentro de Portada (esquema ≤ 2): se trasladan acá, como texto.
    const legacyNotes = notesStored.kind === 'empty' ? importLegacyNotes() : null
    const needNotes = (notesStored.kind === 'ok' && notesV === 1) || Boolean(legacyNotes)
    const portadaV = version(portadaStored)
    const needPortada = portadaStored.kind === 'ok' && portadaV !== null && portadaV < 6
    const tplV = version(tplStored)
    const needTemplates = tplStored.kind === 'ok' && tplV !== null && tplV < 2
    if (!needNotes && !needPortada && !needTemplates) return report

    // Taxonomía de partida: la guardada; si no hay, las secciones de ejemplo (y los tags de ejemplo
    // si las notas siguen siendo las de ejemplo).
    let tax: TaxonomyData
    let taxIsNew = false
    const parsed = taxStored.kind === 'ok' ? normalizeTaxonomy(taxStored.envelope.data, now) : null
    if (parsed) tax = parsed
    else {
      if (taxStored.kind !== 'empty') readStored(STORAGE_KEYS.taxonomy) // deja la copia de respaldo de lo ilegible
      taxIsNew = true
      const notesAreDemo = notesStored.kind !== 'ok' && !legacyNotes
      tax = { schemaVersion: TAXONOMY_SCHEMA_VERSION, categories: createDemoCategories(), tags: notesAreDemo ? createDemoTags() : [], review: [] }
    }
    const { resolver, created, review } = createResolver(tax, now, makeId)

    // --- Contenidos ---
    let notesOut: Raw | null = null
    if (needNotes) {
      const source = legacyNotes ?? (isObj(notesStored.kind === 'ok' ? notesStored.envelope.data : null) ? ((notesStored as { envelope: { data: Raw } }).envelope.data.notes as unknown[]) : [])
      const list = Array.isArray(source) ? source : []
      notesOut = { schemaVersion: 2, notes: list.map((n) => (isObj(n) ? noteToV2(n, resolver) : n)) }
    }

    // --- Portada ---
    let portadaOut: unknown = null
    if (needPortada && portadaStored.kind === 'ok') {
      const migrated = migratePortada(portadaStored.envelope.data, resolver)
      if (migrated) {
        portadaOut = migrated.data
        report.portadaMigratedFrom = migrated.migratedFrom
      }
      else report.errors.push('Portada: no se pudo convertir (se deja como estaba; al cargarse se usará la de ejemplo y lo guardado queda en respaldo).')
    }

    // --- Plantillas de notas ---
    let templatesOut: Raw | null = null
    if (needTemplates && tplStored.kind === 'ok' && isObj(tplStored.envelope.data)) templatesOut = noteTemplatesToV2(tplStored.envelope.data, resolver)

    // --- Escrituras: primero la taxonomía (si algo falla después, el próximo arranque reusa lo creado) ---
    tax.review = [...tax.review, ...review.filter((v) => !tax.review.some((w) => w.id === v.id))]
    if (taxIsNew || created.categories || created.tags || review.length) {
      if (taxStored.kind === 'ok') quarantine(STORAGE_KEYS.taxonomy, taxStored.raw, BACKUP_REASON)
      writeStored(STORAGE_KEYS.taxonomy, tax, now)
      report.changed.push('taxonomy')
    }
    const write = (module: StorageModule, data: unknown, prev: typeof notesStored) => {
      try {
        if (prev.kind === 'ok') quarantine(STORAGE_KEYS[module], prev.raw, BACKUP_REASON)
        writeStored(STORAGE_KEYS[module], data, prev.kind === 'ok' ? (prev.envelope.savedAt ?? now) : now)
        report.changed.push(module)
      } catch (err) {
        report.errors.push(`${module}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
    if (notesOut) {
      write('contenidos', notesOut, notesStored)
      report.legacyNotesImported = Boolean(legacyNotes) && report.changed.includes('contenidos')
    }
    if (portadaOut) write('portada', portadaOut, portadaStored)
    if (templatesOut) write('noteTemplates', templatesOut, tplStored)
    report.createdCategories = created.categories
    report.createdTags = created.tags
    report.review = review.length
  } catch (err) {
    report.errors.push(err instanceof Error ? err.message : String(err))
  }
  return report
}

/** Último informe (lo muestra la pantalla de Categorías/Tags y un aviso al abrir). */
let lastReport: TaxonomyMigrationReport | null = null

export function runStartupMigrations(): TaxonomyMigrationReport {
  lastReport = runTaxonomyMigration()
  return lastReport
}

export function lastTaxonomyMigration(): TaxonomyMigrationReport | null {
  return lastReport
}
