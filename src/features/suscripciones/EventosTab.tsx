// Eventos y pagos (§5 y §7.4): qué avisó el proveedor, cómo se procesó cada aviso y qué movimientos
// quedaron registrados. Lo que falló se puede reintentar: se vuelve a aplicar por el mismo camino.
import { RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { useToast } from '../../components/ui/toastContext'
import type { ApiResult } from '../../lib/api'
import { formatPrice } from './model'
import { formatDateTime } from './panelFormat'
import { loadPayments, loadWebhooks, retryWebhook, type PaymentsData, type WebhooksData } from './panelApi'
import { EmptyRow, ErrorAlert, ProviderNotice, TransactionStatusLabel, WebhookStatusLabel } from './panelUi'
import type { WebhookStatus } from './types'

const STAT_LABEL: Record<WebhookStatus, string> = {
  received: 'Recibidos',
  processed: 'Procesados',
  failed: 'Fallaron',
  ignored: 'Ignorados',
}

/** Avisos que todavía no terminaron de aplicarse: son los que tiene sentido reintentar. */
const RETRYABLE: WebhookStatus[] = ['received', 'failed']

function Stat({ status, value }: { status: WebhookStatus; value: number }) {
  return (
    <section className="rounded-lg border border-line bg-surface p-3" aria-label={STAT_LABEL[status]}>
      <p className="text-xs font-semibold text-ink-2">{STAT_LABEL[status]}</p>
      <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">{value}</p>
    </section>
  )
}

export function EventosTab() {
  const toast = useToast()
  const confirm = useConfirm()
  const [events, setEvents] = useState<WebhooksData | null>(null)
  const [payments, setPayments] = useState<PaymentsData | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  /** Avisos y movimientos se muestran juntos: si falla uno, se avisa y se muestra el otro igual. */
  const apply = useCallback((webhooks: ApiResult<WebhooksData>, transfers: ApiResult<PaymentsData>) => {
    if (webhooks.ok) setEvents(webhooks.data)
    if (transfers.ok) setPayments(transfers.data)
    setError(webhooks.ok ? (transfers.ok ? '' : transfers.error) : webhooks.error)
  }, [])

  useEffect(() => {
    let alive = true
    void Promise.all([loadWebhooks(), loadPayments()]).then(([w, p]) => alive && apply(w, p))
    return () => {
      alive = false
    }
  }, [apply])

  /** Vuelve a traer todo, por ejemplo después de reintentar un aviso. */
  const reload = async () => {
    const [webhooks, transfers] = await Promise.all([loadWebhooks(), loadPayments()])
    apply(webhooks, transfers)
  }

  const retry = async (id: string, type: string) => {
    const ok = await confirm({
      title: 'Reintentar el evento',
      message: `Se vuelve a aplicar ${type}. Puede cambiar el estado de la suscripción a la que corresponda. No se puede deshacer.`,
      confirmLabel: 'Reintentar',
      tone: 'primary',
    })
    if (!ok) return
    setBusy(id)
    const result = await retryWebhook(id)
    setBusy('')
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Se reprocesó el evento.')
    await reload()
  }

  return (
    <div className="space-y-4">
      {error && <ErrorAlert message={error} testId="eventos-error" />}
      {events && <ProviderNotice provider={events.provider} />}

      {events && (
        <div className="grid gap-3 sm:grid-cols-4" data-testid="eventos-stats">
          {(Object.keys(STAT_LABEL) as WebhookStatus[]).map((s) => (
            <Stat key={s} status={s} value={events.stats[s] ?? 0} />
          ))}
        </div>
      )}

      <section aria-label="Eventos del proveedor" className="overflow-hidden rounded-lg border border-line bg-surface">
        <p className="border-b border-line px-4 py-3 text-sm font-semibold text-ink">Avisos recibidos</p>
        {events === null && !error ? (
          <p className="p-8 text-center text-sm text-ink-secondary">Cargando eventos…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm" data-testid="eventos-table">
              <thead className="border-b border-line bg-canvas/60 text-xs text-ink-secondary">
                <tr>
                  <th scope="col" className="py-2.5 pr-3 pl-4 font-semibold">
                    Aviso
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Recibido
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Estado
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Detalle
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {(events?.events ?? []).map((e) => (
                  <tr key={e.id} className="align-top hover:bg-canvas/60" data-testid={`evento-row-${e.providerEventId}`}>
                    <td className="py-2.5 pr-3 pl-4">
                      <p className="font-mono text-xs text-ink">{e.eventType}</p>
                      <p className="font-mono text-xs text-ink-secondary">{e.providerEventId}</p>
                    </td>
                    <td className="px-3 py-2.5 text-xs whitespace-nowrap text-ink-secondary">{formatDateTime(e.receivedAt)}</td>
                    <td className="px-3 py-2.5">
                      <WebhookStatusLabel status={e.processingStatus} />
                    </td>
                    <td className="px-3 py-2.5 text-xs text-ink-secondary">
                      {e.errorMessage && <p className="text-danger-ink">{e.errorMessage}</p>}
                      <details>
                        <summary className="cursor-pointer text-ink-2 hover:text-ink">Ver datos</summary>
                        <pre className="mt-1 max-w-96 overflow-x-auto rounded-md bg-canvas p-2 text-[11px] leading-snug">{JSON.stringify(e.payload, null, 2)}</pre>
                      </details>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end">
                        {RETRYABLE.includes(e.processingStatus) && (
                          <Button size="sm" disabled={busy === e.id} onClick={() => void retry(e.id, e.eventType)} data-testid={`evento-retry-${e.providerEventId}`}>
                            <RotateCcw className="size-4" aria-hidden /> Reintentar
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {events && events.events.length === 0 && <EmptyRow>Todavía no llegó ningún aviso del proveedor.</EmptyRow>}
      </section>

      <section aria-label="Pagos" className="overflow-hidden rounded-lg border border-line bg-surface">
        <p className="border-b border-line px-4 py-3 text-sm font-semibold text-ink">Movimientos</p>
        {payments === null && !error ? (
          <p className="p-8 text-center text-sm text-ink-secondary">Cargando movimientos…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm" data-testid="pagos-table">
              <thead className="border-b border-line bg-canvas/60 text-xs text-ink-secondary">
                <tr>
                  <th scope="col" className="py-2.5 pr-3 pl-4 font-semibold">
                    Fecha
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Lector
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Importe
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Estado
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Aviso que lo originó
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {(payments?.payments ?? []).map((p) => (
                  <tr key={p.id} className="hover:bg-canvas/60" data-testid={`pago-row-${p.providerTransactionId}`}>
                    <td className="py-2.5 pr-3 pl-4 text-xs whitespace-nowrap text-ink-secondary">{formatDateTime(p.occurredAt || p.createdAt)}</td>
                    <td className="px-3 py-2.5">
                      <p className="text-ink-2">{p.readerName || 'Lector eliminado'}</p>
                      {p.readerEmail && <p className="text-xs text-ink-secondary">{p.readerEmail}</p>}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-ink tabular-nums">{formatPrice(p.amount, p.currency)}</td>
                    <td className="px-3 py-2.5">
                      <TransactionStatusLabel status={p.status} />
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-ink-secondary">{p.eventType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {payments && payments.payments.length === 0 && <EmptyRow>Todavía no hay movimientos registrados.</EmptyRow>}
      </section>
    </div>
  )
}
