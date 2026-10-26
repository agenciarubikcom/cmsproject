// Estado de una colocación para dibujarla (ADR 0019): definición, ajustes y configuración final.
import { useMemo } from 'react'
import { resolveModuleConfig } from './model'
import { useModules } from './modulesStoreContext'
import type { ModuleDefinition, ModulePlacement, RenderContext, ResolvedModule } from './types'

export type PlacementState =
  /** Todavía no se eligió qué módulo mostrar. */
  | { kind: 'sin-modulo' }
  /** La definición ya no existe (p. ej., datos importados a medias). */
  | { kind: 'modulo-eliminado'; moduleId: string }
  | { kind: 'ok'; def: ModuleDefinition; placement: ModulePlacement | null; resolved: ResolvedModule }

/** `anchorModuleId`: la definición elegida en el ancla (se usa mientras se crea la colocación). */
export function usePlacement(anchorId: string, anchorModuleId: string | undefined, ctx: RenderContext): PlacementState {
  const { placementById, moduleById } = useModules()
  const placement = placementById.get(anchorId) ?? null
  const moduleId = placement?.moduleId ?? anchorModuleId ?? ''
  const def = moduleId ? moduleById.get(moduleId) : undefined
  return useMemo<PlacementState>(() => {
    if (!moduleId) return { kind: 'sin-modulo' }
    if (!def) return { kind: 'modulo-eliminado', moduleId }
    return { kind: 'ok', def, placement, resolved: resolveModuleConfig(def, placement?.overrides, ctx) }
    // ctx se compara por sus campos (los objetos de contexto se crean en cada render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleId, def, placement, ctx.kind, ctx.breakpoint, ctx.span])
}
