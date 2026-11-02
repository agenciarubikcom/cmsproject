// Resumen de métricas del sitio (ADR 0038): el tipo y la consulta a la API, compartidos por la
// pantalla Métricas y el inicio. Las métricas viven en la API local; sin ella no hay datos.
import { api, type ApiResult } from '../../lib/api'

export type MetricsRange = 7 | 30 | 90

export interface MetricsSummary {
  from: string
  to: string
  totals: { views: number; visitors: number; entries: number }
  byDay: { day: string; views: number; visitors: number }[]
  topNotes: { noteId: string; views: number }[]
  topSections: { categoryId: string; views: number }[]
  referrers: { referrer: 'buscadores' | 'redes' | 'directo' | 'interno' | 'otros'; views: number }[]
  devices: { device: 'celular' | 'tablet' | 'escritorio'; views: number }[]
}

/** Trae el resumen de los últimos `days` días. */
export function fetchMetricsSummary(days: MetricsRange): Promise<ApiResult<MetricsSummary>> {
  return api<MetricsSummary>('GET', `/api/metrics?dias=${days}`)
}

/** Número con separador de miles (es). */
export const metricsNumber = (n: number) => n.toLocaleString('es')

/** Día (yyyy-mm-dd) en texto corto, en UTC para que no cambie según la zona de la máquina. */
export const metricsDayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('es-UY', { day: '2-digit', month: 'short', timeZone: 'UTC' })
