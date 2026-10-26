// Un módulo en el sitio público con el tamaño de pantalla por CSS (ADR 0026, etapa 3): lo que cambia
// en cada tamaño, calculado con las mismas reglas que en un tamaño fijo (`resolveModuleConfig`).
import { perViewport, type PerViewport } from '../general/site/responsive'
import { gridBreakpoint } from './grid'
import { resolveModuleConfig } from './model'
import type { ModuleDefinition, PlacementOverrides, RenderContext } from './types'
import type { Breakpoint } from '../portada/types'

export interface ModuleResponsive {
  /** Tarjetas: columnas en cada tamaño (según el ancho del lugar). */
  columns: PerViewport<number>
  /** Grilla: qué distribución usa cada tamaño (`gridBreakpoint`). */
  grid: PerViewport<Breakpoint>
}

/** `spans`: ancho del lugar (en columnas de 12) en cada tamaño de pantalla. */
export function moduleResponsive(def: ModuleDefinition, overrides: PlacementOverrides | undefined, kind: RenderContext['kind'], spans: PerViewport<number>): ModuleResponsive {
  const ctx = (bp: Breakpoint): RenderContext => ({ kind, breakpoint: bp, span: spans[bp] })
  return {
    columns: perViewport((bp) => resolveModuleConfig(def, overrides, ctx(bp)).columns),
    grid: perViewport((bp) => gridBreakpoint(ctx(bp))),
  }
}
