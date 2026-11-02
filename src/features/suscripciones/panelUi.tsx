// Componentes compartidos por las pestañas del módulo «Suscripciones»: estados con color, aviso de que
// no hay credenciales reales de pago y errores de carga. Los colores siguen a StatusLabel (ADR 0015):
// el texto da el significado y el punto ayuda a recorrer la columna.
import type { ReactNode } from 'react'
import { Notice } from '../../components/ui/Notice'
import { StatusLabel } from '../../components/ui/StatusLabel'
import { SUBSCRIPTION_STATUS_LABEL, TRANSACTION_STATUS_LABEL } from './model'
import { SUBSCRIPTION_TONE, TRANSACTION_TONE, WEBHOOK_LABEL, WEBHOOK_TONE } from './panelFormat'
import type { ProviderInfo } from './panelApi'
import type { SubscriptionStatus, TransactionStatus, WebhookStatus } from './types'

export function SubscriptionStatusLabel({ status }: { status: SubscriptionStatus }) {
  return <StatusLabel tone={SUBSCRIPTION_TONE[status]}>{SUBSCRIPTION_STATUS_LABEL[status]}</StatusLabel>
}

export function TransactionStatusLabel({ status }: { status: TransactionStatus }) {
  return <StatusLabel tone={TRANSACTION_TONE[status]}>{TRANSACTION_STATUS_LABEL[status]}</StatusLabel>
}

export function WebhookStatusLabel({ status }: { status: WebhookStatus }) {
  return <StatusLabel tone={WEBHOOK_TONE[status]}>{WEBHOOK_LABEL[status]}</StatusLabel>
}

/**
 * Sin credenciales de PayPal corre el pago simulado: la suscripción se crea y se activa de verdad en la
 * base, pero no se cobra (§7.2). Conviene que quien administra lo tenga presente.
 */
export function ProviderNotice({ provider }: { provider: ProviderInfo }) {
  if (provider.configured) return null
  return (
    <Notice tone="warning" data-testid="suscripciones-provider">
      No hay credenciales de pago configuradas: se usa el <strong>pago simulado</strong>. Las suscripciones se crean y se activan de
      verdad en la base, pero no se cobra. Para cobrar de verdad hacen falta las credenciales del proveedor en el servidor.
    </Notice>
  )
}

/** Aviso de error de una carga o de una operación. */
export function ErrorAlert({ message, testId }: { message: string; testId?: string }) {
  return (
    <p role="alert" data-testid={testId} className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger-ink">
      {message}
    </p>
  )
}

/** Mensaje de tabla vacía. */
export function EmptyRow({ children }: { children: ReactNode }) {
  return <p className="p-8 text-center text-sm text-ink-secondary">{children}</p>
}

/** Interruptor de encendido/apagado de una fila, con su texto (mismo gesto que en Banners). */
export function StateSwitch({
  on,
  labels,
  title,
  testId,
  busy = false,
  onToggle,
}: {
  on: boolean
  /** Texto cuando está encendido y cuando está apagado. */
  labels: [string, string]
  title: string
  testId: string
  busy?: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={title}
      title={title}
      disabled={busy}
      onClick={onToggle}
      data-testid={testId}
      className="inline-flex h-7 items-center gap-2 rounded-md pr-1.5 text-label font-medium text-ink-2 hover:text-ink focus-visible:shadow-[var(--focus-ring)] focus-visible:outline-none disabled:opacity-50"
    >
      <span className={`relative h-4 w-7 shrink-0 rounded-full transition-colors ${on ? 'bg-success' : 'bg-line'}`} aria-hidden>
        <span className={`absolute top-0.5 left-0 size-3 rounded-full bg-surface shadow-sm transition-transform ${on ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
      </span>
      {on ? labels[0] : labels[1]}
    </button>
  )
}
