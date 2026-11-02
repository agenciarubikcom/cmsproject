// Suscripciones de los lectores (§5 y §7). Es la vista de la administración: quién está suscripto, con
// qué plan, desde cuándo y en qué estado. El estado solo cambia con eventos verificados del proveedor.
import { Search } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge, control, Select } from '../../components/ui/Field'
import type { ApiResult } from '../../lib/api'
import { SUBSCRIPTION_STATUS_LABEL } from './model'
import { formatDateTime, formatDay } from './panelFormat'
import { loadSubscriptions, type SubscriptionsData } from './panelApi'
import { EmptyRow, ErrorAlert, ProviderNotice, SubscriptionStatusLabel } from './panelUi'
import { SUBSCRIPTION_STATUSES } from './types'

const PROVIDER_LABEL: Record<string, string> = { paypal: 'PayPal', simulado: 'Simulado' }

export function SuscripcionesTab() {
  const [data, setData] = useState<SubscriptionsData | null>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')

  /** Deja la pantalla con los datos o con el error, nunca a medias. */
  const apply = useCallback((result: ApiResult<SubscriptionsData>) => {
    if (result.ok) {
      setData(result.data)
      setError('')
    } else setError(result.error)
  }, [])

  useEffect(() => {
    let alive = true
    void loadSubscriptions().then((r) => alive && apply(r))
    return () => {
      alive = false
    }
  }, [apply])

  const { rows, counts } = useMemo(() => {
    const all = data?.subscriptions ?? []
    const q = query.trim().toLowerCase()
    return {
      rows: all.filter((s) => {
        if (q && ![s.readerName, s.readerEmail, s.planName].some((v) => v.toLowerCase().includes(q))) return false
        if (status && s.status !== status) return false
        return true
      }),
      counts: all.reduce<Record<string, number>>((acc, s) => ({ ...acc, [s.status]: (acc[s.status] ?? 0) + 1 }), {}),
    }
  }, [data, query, status])

  return (
    <div className="space-y-4">
      {error && <ErrorAlert message={error} testId="suscripciones-error" />}
      {data && <ProviderNotice provider={data.provider} />}

      <section aria-label="Filtros" className="flex flex-wrap items-end gap-3 rounded-lg border border-line bg-surface p-3">
        <label className="relative min-w-60 flex-[2]">
          <span className="mb-1.5 block text-xs font-semibold text-ink-2">Buscar</span>
          <Search className="pointer-events-none absolute bottom-2.5 left-3 size-4 text-ink-muted" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Lector, mail o plan"
            aria-label="Buscar suscripciones"
            data-testid="suscripciones-search"
            className={`${control} h-9 pl-9`}
          />
        </label>
        <label className="min-w-48 flex-1">
          <span className="mb-1.5 block text-xs font-semibold text-ink-2">Estado</span>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filtrar por estado" data-testid="suscripciones-status">
            <option value="">Todos</option>
            {SUBSCRIPTION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {SUBSCRIPTION_STATUS_LABEL[s]}
                {counts[s] ? ` (${counts[s]})` : ''}
              </option>
            ))}
          </Select>
        </label>
      </section>

      <section aria-label="Suscripciones" className="overflow-hidden rounded-lg border border-line bg-surface">
        {data === null && !error ? (
          <p className="p-8 text-center text-sm text-ink-secondary">Cargando suscripciones…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm" data-testid="suscripciones-table">
              <thead className="border-b border-line bg-canvas/60 text-xs text-ink-secondary">
                <tr>
                  <th scope="col" className="py-2.5 pr-3 pl-4 font-semibold">
                    Lector
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Plan
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Estado
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Período vigente
                  </th>
                  <th scope="col" className="hidden px-3 py-2.5 font-semibold lg:table-cell">
                    Proveedor
                  </th>
                  <th scope="col" className="hidden px-3 py-2.5 font-semibold lg:table-cell">
                    Alta
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {rows.map((sub) => (
                  <tr key={sub.id} className="align-top hover:bg-canvas/60" data-testid={`suscripcion-row-${sub.id}`}>
                    <td className="py-2.5 pr-3 pl-4">
                      <p className="font-semibold text-ink">{sub.readerName || 'Lector eliminado'}</p>
                      {sub.readerEmail && <p className="text-xs text-ink-secondary">{sub.readerEmail}</p>}
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">{sub.planName || <span className="text-xs text-ink-secondary">Plan eliminado</span>}</td>
                    <td className="px-3 py-2.5">
                      <SubscriptionStatusLabel status={sub.status} />
                      {sub.cancelAtPeriodEnd && (
                        <p className="mt-1">
                          <Badge className="bg-warning-soft text-warning-ink ring-warning/20">Se cancela al vencer</Badge>
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs whitespace-nowrap text-ink-secondary">
                      {sub.currentPeriodEnd ? `${formatDay(sub.currentPeriodStart)} → ${formatDay(sub.currentPeriodEnd)}` : 'Todavía sin período'}
                    </td>
                    <td className="hidden px-3 py-2.5 text-xs whitespace-nowrap text-ink-secondary lg:table-cell">{PROVIDER_LABEL[sub.provider] ?? sub.provider}</td>
                    <td className="hidden px-3 py-2.5 text-xs whitespace-nowrap text-ink-secondary lg:table-cell">{formatDateTime(sub.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && rows.length === 0 && (
          <EmptyRow>{data.subscriptions.length === 0 ? 'Todavía no hay suscripciones.' : 'Ninguna suscripción coincide con los filtros.'}</EmptyRow>
        )}
        {data && data.subscriptions.length > 0 && (
          <p className="border-t border-line-soft px-4 py-2 text-xs text-ink-secondary">
            {rows.length} de {data.subscriptions.length} suscripciones.
          </p>
        )}
      </section>
    </div>
  )
}
