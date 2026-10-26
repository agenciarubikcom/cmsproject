import { createContext, useContext } from 'react'
import type { PortadaDoc } from '../portada/types'
import type { ModuleErrors } from './model'
import type { Anchor } from './sync'
import type { ModuleDefinition, ModulePlacement, PlacementOverrides } from './types'

export interface ModulesStore {
  modules: ModuleDefinition[]
  placements: ModulePlacement[]
  moduleById: ReadonlyMap<string, ModuleDefinition>
  placementById: ReadonlyMap<string, ModulePlacement>
  /** Colocaciones de cada definición. */
  usage: ReadonlyMap<string, ModulePlacement[]>
  /** `canCode` (permiso `modulos.codigo`): sin él, no se acepta un cambio en el HTML de la grilla. */
  saveModule: (m: ModuleDefinition, opts?: { canCode?: boolean }) => Promise<{ ok: true } | { ok: false; errors: ModuleErrors }>
  /** Copia independiente (otra definición con `copiedFrom`). */
  duplicateModule: (id: string) => Promise<ModuleDefinition | null>
  setActive: (id: string, active: boolean) => Promise<boolean>
  /** Solo sin colocaciones: si se usa, hay que quitarla de esos lugares primero. */
  deleteModule: (id: string) => Promise<{ ok: true } | { ok: false; error: string }>
  /**
   * Ajustes propios de una colocación (se guardan al instante: son parte del módulo, no del template).
   * Si la colocación todavía no existe (ancla recién agregada), se crea con `moduleId`.
   */
  setOverrides: (placementId: string, overrides: PlacementOverrides, moduleId?: string) => Promise<boolean>
  /** Cambia la definición de una colocación (al elegir otro módulo en el editor del template). */
  setPlacementModule: (placementId: string, moduleId: string) => Promise<boolean>
  /** Separa una colocación: crea una copia independiente de su definición y la apunta a la copia. */
  detachPlacement: (placementId: string) => Promise<ModuleDefinition | null>
  /** Portada avisa su borrador y lo guardado (para sincronizar las colocaciones). */
  reportPortada: (r: { saved: PortadaDoc; draft: PortadaDoc; readable: boolean }) => void
  /** Un editor de plantillas de notas avisa las anclas de su borrador (null al cerrarse). */
  reportDraft: (key: string, anchors: Anchor[] | null) => void
}

export const ModulesContext = createContext<ModulesStore | null>(null)

export function useModules(): ModulesStore {
  const ctx = useContext(ModulesContext)
  if (!ctx) throw new Error('useModules debe usarse dentro de ModulesStoreProvider')
  return ctx
}
