// Vistas de cada nota en los últimos 30 días (ADR 0038), para la lista de Contenidos. Solo con la API y
// con el permiso «Métricas»; si no, no hay datos (null).
import { useEffect, useState } from 'react'
import { api, STORAGE_MODE } from '../../lib/api'
import { useAccess } from '../usuarios/usuariosStoreContext'

export function useNoteViews(): Record<string, number> | null {
  const access = useAccess()
  const allowed = STORAGE_MODE === 'api' && access.can('metricas.ver')
  const [views, setViews] = useState<Record<string, number> | null>(null)
  useEffect(() => {
    if (!allowed) return
    let alive = true
    void api<{ views: Record<string, number> }>('GET', '/api/metrics/notes').then((r) => {
      if (alive && r.ok) setViews(r.data.views)
    })
    return () => {
      alive = false
    }
  }, [allowed])
  return allowed ? views : null
}
