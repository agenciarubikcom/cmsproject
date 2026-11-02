// Planes del catálogo (§6): lo que el sitio ofrece a los lectores. Se pueden crear, editar, activar y
// desactivar; un plan con suscripciones no se borra, se desactiva, para no perder la trazabilidad (§10).
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button, IconButton } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { useToast } from '../../components/ui/toastContext'
import type { ApiResult } from '../../lib/api'
import { billingLabel, comparePlans, formatPrice, normalizePlanInput, type PlanInput } from './model'
import { loadPlans, removePlan, updatePlan, type PlansData } from './panelApi'
import { PlanDialog } from './PlanDialog'
import { EmptyRow, ErrorAlert, ProviderNotice, StateSwitch } from './panelUi'
import type { SubscriptionPlan } from './types'

/** Los campos editables del plan, tal como los manda la API. */
const planInput = (plan: SubscriptionPlan, changes: Partial<PlanInput> = {}): PlanInput => ({ ...normalizePlanInput(plan), ...changes })

export function PlanesTab() {
  const toast = useToast()
  const confirm = useConfirm()
  const [data, setData] = useState<PlansData | null>(null)
  const [error, setError] = useState('')
  // null = alta; un plan = edición; cerrado cuando el estado es null del todo.
  const [dialog, setDialog] = useState<{ plan: SubscriptionPlan | null } | null>(null)
  const [busy, setBusy] = useState('')

  /** Deja la pantalla con los datos o con el error, nunca a medias. */
  const apply = useCallback((result: ApiResult<PlansData>) => {
    if (result.ok) {
      setData(result.data)
      setError('')
    } else setError(result.error)
  }, [])

  useEffect(() => {
    let alive = true
    void loadPlans().then((r) => alive && apply(r))
    return () => {
      alive = false
    }
  }, [apply])

  /** Vuelve a traer el catálogo después de crear, editar, activar o borrar. */
  const reload = async () => apply(await loadPlans())

  const plans = useMemo(() => (data ? [...data.plans].sort(comparePlans) : []), [data])
  // La dirección de un plan no puede chocar con la de otro; la que se está editando no cuenta.
  const slugsInUse = useMemo(() => new Set(plans.filter((p) => p.id !== dialog?.plan?.id).map((p) => p.slug)), [plans, dialog])

  const toggle = async (plan: SubscriptionPlan) => {
    setBusy(plan.id)
    const result = await updatePlan(plan.id, planInput(plan, { isActive: !plan.isActive }))
    setBusy('')
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.info(`“${plan.name}” ${plan.isActive ? 'se desactivó: ya no se puede contratar.' : 'se activó.'}`)
    await reload()
  }

  const remove = async (plan: SubscriptionPlan) => {
    const ok = await confirm({
      title: 'Eliminar plan',
      message: `Se elimina “${plan.name}” del catálogo. No se puede deshacer. Si ya tiene suscripciones, conviene desactivarlo: deja de ofrecerse y conserva el historial.`,
      confirmLabel: 'Eliminar',
    })
    if (!ok) return
    const result = await removePlan(plan.id)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success(`Se eliminó “${plan.name}”.`)
    await reload()
  }

  return (
    <div className="space-y-4">
      {error && <ErrorAlert message={error} testId="planes-error" />}
      {data && <ProviderNotice provider={data.provider} />}

      <section aria-label="Planes" className="overflow-hidden rounded-lg border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <p className="text-sm font-semibold text-ink">Catálogo</p>
          <Button variant="primary" onClick={() => setDialog({ plan: null })} data-testid="plan-new">
            <Plus className="size-4" aria-hidden /> Nuevo plan
          </Button>
        </div>

        {data === null && !error ? (
          <p className="p-8 text-center text-sm text-ink-secondary">Cargando planes…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm" data-testid="planes-table">
              <thead className="border-b border-line bg-canvas/60 text-xs text-ink-secondary">
                <tr>
                  <th scope="col" className="py-2.5 pr-3 pl-4 font-semibold">
                    Plan
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Precio
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Beneficios
                  </th>
                  <th scope="col" className="hidden px-3 py-2.5 font-semibold lg:table-cell">
                    Plan en el proveedor
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Estado
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {plans.map((plan) => (
                  <tr key={plan.id} className="align-top hover:bg-canvas/60" data-testid={`plan-row-${plan.slug}`}>
                    <td className="py-2.5 pr-3 pl-4">
                      <p className="font-semibold text-ink">{plan.name}</p>
                      <p className="font-mono text-xs text-ink-secondary">{plan.slug}</p>
                      {plan.description && <p className="mt-0.5 max-w-80 text-xs text-ink-secondary">{plan.description}</p>}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-ink-2">
                      {formatPrice(plan.price, plan.currency)}
                      <p className="text-xs text-ink-secondary">{billingLabel(plan)}</p>
                    </td>
                    <td className="px-3 py-2.5 text-ink-2">
                      {plan.benefits.length === 0 ? <span className="text-xs text-ink-secondary">—</span> : <span className="text-xs">{plan.benefits.length}</span>}
                    </td>
                    <td className="hidden px-3 py-2.5 lg:table-cell">
                      {plan.providerPlanId ? (
                        <span className="font-mono text-xs text-ink-secondary">{plan.providerPlanId}</span>
                      ) : (
                        <span className="text-xs text-ink-secondary">Sin sincronizar</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <StateSwitch
                        on={plan.isActive}
                        labels={['Activo', 'Inactivo']}
                        busy={busy === plan.id}
                        testId={`plan-toggle-${plan.slug}`}
                        title={`${plan.name}: ${plan.isActive ? 'activo' : 'inactivo'}`}
                        onToggle={() => void toggle(plan)}
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-0.5">
                        <IconButton label={`Editar ${plan.name}`} data-testid={`plan-edit-${plan.slug}`} onClick={() => setDialog({ plan })}>
                          <Pencil className="size-4" />
                        </IconButton>
                        <IconButton label={`Eliminar ${plan.name}`} onClick={() => void remove(plan)}>
                          <Trash2 className="size-4" />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && plans.length === 0 && <EmptyRow>Todavía no hay planes. Creá el primero con “Nuevo plan”.</EmptyRow>}
        {data && plans.length > 0 && (
          <p className="border-t border-line-soft px-4 py-2 text-xs text-ink-secondary">
            {plans.filter((p) => p.isActive).length} de {plans.length} activos. Un plan inactivo no se puede contratar y no aparece en el sitio.
          </p>
        )}
      </section>

      {dialog && <PlanDialog plan={dialog.plan} slugsInUse={slugsInUse} onSaved={() => void reload()} onClose={() => setDialog(null)} />}
    </div>
  )
}
