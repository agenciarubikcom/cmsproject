// Resumen de una colocación para las fichas de los editores (“Últimas noticias · 6 en tarjetas”).
import type { PortadaObject } from '../portada/types'
import { PRESENTATIONS, resolveModuleConfig } from './model'
import { useModules } from './modulesStoreContext'

export function useModuleSummary(object: Pick<PortadaObject, 'id' | 'type' | 'module'>): string {
  const { placementById, moduleById } = useModules()
  if (object.type !== 'modulo') return ''
  const p = placementById.get(object.id)
  const moduleId = p?.moduleId ?? object.module?.moduleId ?? ''
  if (!moduleId) return 'sin módulo elegido'
  const def = moduleById.get(moduleId)
  if (!def) return 'módulo eliminado'
  const r = resolveModuleConfig(def, p?.overrides)
  return `${def.name} · ${r.selection.limit} en ${PRESENTATIONS[def.presentation].label.toLowerCase()}${p && Object.keys(p.overrides).length ? ' · ajustado acá' : ''}${def.active ? '' : ' · inactivo'}`
}
