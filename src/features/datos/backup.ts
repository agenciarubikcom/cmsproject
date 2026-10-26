// Exportar e importar todos los datos del prototipo en un JSON (ADR 0011). Sirve para desarrollo,
// recuperación y, más adelante, para migrar a la API: el archivo dice de qué medio son los datos y
// con qué versión de esquema se guardó cada módulo. Funciones sin React.
import { peekBrowserStored, peekStored, quarantine, readRawStored, writeStored } from '../../lib/localStore'
import { STORAGE_KEYS, STORAGE_MODULE_LABELS, type StorageModule } from '../../lib/storageKeys'
import { currentTenant, type TenantRef } from '../../lib/tenant'
import { STORAGE_MODE } from '../../lib/api'

export const EXPORT_FORMAT = 'redaccion-cms.export'
export const EXPORT_VERSION = 1
/** Tope del archivo a importar (las imágenes subidas viajan dentro de las noticias). */
export const MAX_IMPORT_BYTES = 20 * 1024 * 1024

const ALL_MODULES = Object.keys(STORAGE_KEYS) as StorageModule[]
/**
 * Con la API local (ADR 0023), estos módulos viven en la base: no se muestran ni se importan en el
 * navegador. Sí se exporta la copia que haya quedado en el navegador, para pasarla con `npm run db:import`.
 */
export const API_MODULES: readonly StorageModule[] = ['usuarios', 'taxonomy', 'contenidos', 'archivos', 'portada', 'noteTemplates', 'modulos', 'menus', 'banners', 'general']
const MODULES = ALL_MODULES.filter((m) => !(STORAGE_MODE === 'api' && API_MODULES.includes(m)))

export interface ExportedModule {
  savedAt: string | null
  data: unknown
}

export interface ExportFile {
  format: typeof EXPORT_FORMAT
  version: number
  exportedAt: string
  tenant: TenantRef
  modules: Partial<Record<StorageModule, ExportedModule>>
}

export interface ModuleStatus {
  module: StorageModule
  label: string
  /** 'guardado': hay datos en este navegador; 'ejemplo': se usan los de ejemplo; 'ilegible': no se pudieron leer. */
  state: 'guardado' | 'ejemplo' | 'ilegible'
  savedAt: string | null
  schemaVersion: number | null
  bytes: number
}

const schemaOf = (data: unknown): number | null => {
  const v = data && typeof data === 'object' ? (data as { schemaVersion?: unknown }).schemaVersion : undefined
  return typeof v === 'number' ? v : null
}

/** Qué hay guardado de cada módulo. No modifica nada. */
export function moduleStatuses(): ModuleStatus[] {
  return MODULES.map((module) => {
    const key = STORAGE_KEYS[module]
    const raw = readRawStored(key)
    const stored = peekStored(key)
    const base = { module, label: STORAGE_MODULE_LABELS[module], bytes: raw?.length ?? 0 }
    if (stored.kind === 'empty') return { ...base, state: 'ejemplo', savedAt: null, schemaVersion: null }
    if (stored.kind === 'error') return { ...base, state: 'ilegible', savedAt: null, schemaVersion: null }
    return { ...base, state: 'guardado', savedAt: stored.envelope.savedAt, schemaVersion: schemaOf(stored.envelope.data) }
  })
}

/** Todo lo guardado en este navegador para el medio actual. Los módulos sin datos guardados no van. */
export function buildExport(now = new Date().toISOString()): ExportFile {
  const modules: ExportFile['modules'] = {}
  for (const module of ALL_MODULES) {
    // Los módulos que viven en la base se exportan desde la copia de este navegador (para `db:import`).
    const stored = STORAGE_MODE === 'api' && API_MODULES.includes(module) ? peekBrowserStored(STORAGE_KEYS[module]) : peekStored(STORAGE_KEYS[module])
    if (stored.kind === 'ok') modules[module] = { savedAt: stored.envelope.savedAt, data: stored.envelope.data }
  }
  return { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: now, tenant: currentTenant(), modules }
}

export type ParsedImport = { ok: true; file: ExportFile; modules: StorageModule[] } | { ok: false; error: string }

/**
 * Revisa un archivo exportado antes de importarlo: formato, versión, medio y módulos conocidos.
 * El contenido de cada módulo lo valida después su repositorio al cargar (y si falla, queda en respaldo).
 */
export function parseImport(text: string): ParsedImport {
  if (text.length > MAX_IMPORT_BYTES) return { ok: false, error: 'El archivo es demasiado grande (máximo 20 MB).' }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: 'El archivo no es un JSON válido.' }
  }
  const f = parsed as Partial<ExportFile> | null
  if (!f || typeof f !== 'object' || f.format !== EXPORT_FORMAT) return { ok: false, error: 'No es un archivo exportado desde este CMS.' }
  if (typeof f.version !== 'number' || f.version > EXPORT_VERSION) return { ok: false, error: 'El archivo es de una versión más nueva del exportador.' }
  const tenant = currentTenant()
  if (!f.tenant || typeof f.tenant !== 'object' || f.tenant.id !== tenant.id) {
    return { ok: false, error: `Los datos son de otro medio (${String(f.tenant?.id ?? 'sin medio')}). Solo se pueden importar datos de “${tenant.name}”.` }
  }
  const raw = f.modules && typeof f.modules === 'object' ? (f.modules as Record<string, unknown>) : {}
  const unknownKeys = Object.keys(raw).filter((k) => !ALL_MODULES.includes(k as StorageModule))
  if (unknownKeys.length) return { ok: false, error: `El archivo tiene módulos desconocidos: ${unknownKeys.join(', ')}.` }
  const modules = MODULES.filter((m) => {
    const entry = raw[m] as Partial<ExportedModule> | undefined
    return entry && typeof entry === 'object' && entry.data && typeof entry.data === 'object'
  })
  if (modules.length === 0) {
    const inDb = STORAGE_MODE === 'api' && API_MODULES.some((m) => raw[m])
    return { ok: false, error: inDb ? 'Esos datos van en la base: cargalos con `npm run db:import -- archivo.json`.' : 'El archivo no tiene datos para importar.' }
  }
  return { ok: true, file: f as ExportFile, modules }
}

/**
 * Reemplaza los módulos del archivo. Antes copia lo que había a su respaldo (se puede descargar).
 * Hay que recargar la aplicación después: cada store vuelve a leer y validar.
 */
export function applyImport(file: ExportFile, modules: StorageModule[]): void {
  for (const module of modules) {
    const key = STORAGE_KEYS[module]
    const current = readRawStored(key)
    if (current) quarantine(key, current, `Copia de lo que había antes de importar (${new Date().toLocaleString('es-UY')}).`)
    const entry = file.modules[module] as ExportedModule
    writeStored(key, entry.data, entry.savedAt ?? new Date().toISOString())
  }
}
