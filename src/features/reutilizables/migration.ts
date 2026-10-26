// Migración de arranque (ADR 0021): los widgets de Portada pasan a ser módulos reutilizables.
// Corre en main.tsx después de las de Categorías y Usuarios, antes de dibujar. Con copia previa de
// Portada y de Módulos en Respaldo de datos, idempotente (los ids de los módulos son estables) y nunca
// lanza: los errores quedan en el informe.
import { peekStored, quarantine, writeStored } from '../../lib/localStore'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import { migrate as migratePortada } from '../portada/migrations'
import { createDemoModules } from './demo'
import { MODULES_SCHEMA_VERSION, normalizeModulesData } from './model'
import type { ModuleDefinition, ModulesData } from './types'

export interface WidgetsMigrationReport {
  /** Nombres de los módulos creados a partir de widgets. */
  converted: string[]
  /** Lo que la conversión no pudo trasladar tal cual (texto legible). */
  notes: string[]
  errors: string[]
}

const BACKUP_REASON = 'Copia previa a la conversión de widgets en módulos reutilizables (ADR 0021).'
type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

export function runWidgetsMigration(now = new Date().toISOString()): WidgetsMigrationReport {
  const report: WidgetsMigrationReport = { converted: [], notes: [], errors: [] }
  try {
    const portada = peekStored(STORAGE_KEYS.portada)
    const modulesStored = peekStored(STORAGE_KEYS.modulos)
    const savedModules = (): ModulesData | null => (modulesStored.kind === 'ok' ? normalizeModulesData(modulesStored.envelope.data, now) : null)

    // Portada de ejemplo (sin guardar): usa el módulo de ejemplo; si la biblioteca ya está guardada sin él, se suma.
    if (portada.kind === 'empty') {
      const current = savedModules()
      const missing = current ? createDemoModules(now).filter((m) => !current.modules.some((x) => x.id === m.id)) : []
      if (current && missing.length && modulesStored.kind === 'ok') {
        writeStored(STORAGE_KEYS.modulos, { ...current, modules: [...current.modules, ...missing] }, modulesStored.envelope.savedAt ?? now)
      }
      return report
    }
    if (portada.kind !== 'ok' || !isObj(portada.envelope.data)) return report
    const data = portada.envelope.data
    // Hasta v7 aquí mismo (los datos v2 a v6 pueden tener widgets); si otra migración ya lo llevó a
    // v7, quedan las definiciones pendientes. Sin widgets no se escribe nada: Portada migra como siempre.
    const version = typeof data.schemaVersion === 'number' ? data.schemaVersion : 0
    const doc = version < 7 ? (migratePortada(data)?.data as Raw | undefined) : data
    if (!isObj(doc) || !('pendingModules' in doc)) return report
    const pending = Array.isArray(doc.pendingModules) ? (doc.pendingModules as ModuleDefinition[]) : []
    report.notes = Array.isArray(doc.widgetReport) ? (doc.widgetReport as string[]) : []

    // Módulos: se suman los convertidos que no estén (si se repite la conversión, no se duplican).
    const base: ModulesData = savedModules() ?? { schemaVersion: MODULES_SCHEMA_VERSION, modules: [], placements: [] }
    const added = pending.filter((m) => !base.modules.some((x) => x.id === m.id))
    const modulesOut = normalizeModulesData({ ...base, modules: [...base.modules, ...added] }, now)
    if (!modulesOut) throw new Error('los módulos convertidos no son válidos')
    if (modulesStored.kind === 'ok') quarantine(STORAGE_KEYS.modulos, modulesStored.raw, BACKUP_REASON)
    writeStored(STORAGE_KEYS.modulos, modulesOut, now)

    // Portada: sin widgets y sin los datos de paso.
    const rest: Raw = { ...doc }
    delete rest.pendingModules
    delete rest.widgetReport
    quarantine(STORAGE_KEYS.portada, portada.raw, BACKUP_REASON)
    writeStored(STORAGE_KEYS.portada, rest, portada.envelope.savedAt ?? now)
    report.converted = added.map((m) => m.name)
  } catch (err) {
    report.errors.push(err instanceof Error ? err.message : String(err))
  }
  return report
}

/** Último informe (lo muestra la pantalla Módulos al abrir). */
let lastReport: WidgetsMigrationReport | null = null

export function runWidgetsStartupMigration(): WidgetsMigrationReport {
  lastReport = runWidgetsMigration()
  return lastReport
}

export const widgetsMigrationReport = () => lastReport
