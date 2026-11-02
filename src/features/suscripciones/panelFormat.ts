// Fechas y etiquetas del módulo «Suscripciones». Sin componentes: se comparten entre las pestañas.
import type { StatusTone } from '../../components/ui/StatusLabel'
import type { SubscriptionStatus, TransactionStatus, WebhookStatus } from './types'

/** Fecha y hora en la zona del medio; '—' si no hay dato. */
export function formatDateTime(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString('es-UY', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** Solo el día, para fechas de período; '—' si no hay dato. */
export function formatDay(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-UY', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export const SUBSCRIPTION_TONE: Record<SubscriptionStatus, StatusTone> = {
  pending: 'primary',
  active: 'success',
  past_due: 'warning',
  suspended: 'danger',
  cancelled: 'neutral',
  expired: 'neutral',
}

export const TRANSACTION_TONE: Record<TransactionStatus, StatusTone> = {
  pending: 'primary',
  completed: 'success',
  failed: 'danger',
  refunded: 'neutral',
}

export const WEBHOOK_LABEL: Record<WebhookStatus, string> = {
  received: 'Recibido',
  processed: 'Procesado',
  failed: 'Falló',
  ignored: 'Ignorado',
}

export const WEBHOOK_TONE: Record<WebhookStatus, StatusTone> = {
  received: 'primary',
  processed: 'success',
  failed: 'danger',
  ignored: 'neutral',
}
