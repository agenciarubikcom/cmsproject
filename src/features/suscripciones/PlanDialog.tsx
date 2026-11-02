// Alta y edición de un plan (§6). El precio se escribe en unidades con centavos y se guarda en la
// unidad mínima (centavos): nunca decimales de punto flotante. Las mismas reglas que valida la API se
// aplican acá con `validatePlan`, para avisar antes de mandar.
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Checkbox, Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { Notice } from '../../components/ui/Notice'
import { useToast } from '../../components/ui/toastContext'
import { normalizePlanInput, slugFromName, validatePlan, type PlanErrors, type PlanInput } from './model'
import { createPlan, updatePlan } from './panelApi'
import type { BillingInterval, SubscriptionPlan } from './types'

interface Draft {
  name: string
  slug: string
  description: string
  /** Precio en unidades, escrito por la persona (por ejemplo 9,99). */
  price: string
  currency: string
  billingInterval: BillingInterval
  billingIntervalCount: string
  /** Un beneficio por línea. */
  benefits: string
  providerPlanId: string
  sortOrder: string
  isActive: boolean
}

const draftFrom = (plan: SubscriptionPlan | null): Draft => ({
  name: plan?.name ?? '',
  slug: plan?.slug ?? '',
  description: plan?.description ?? '',
  price: plan ? (plan.price / 100).toFixed(2) : '',
  currency: plan?.currency ?? 'USD',
  billingInterval: plan?.billingInterval ?? 'month',
  billingIntervalCount: String(plan?.billingIntervalCount ?? 1),
  benefits: (plan?.benefits ?? []).join('\n'),
  providerPlanId: plan?.providerPlanId ?? '',
  sortOrder: String(plan?.sortOrder ?? 0),
  isActive: plan?.isActive ?? true,
})

/** Precio escrito a mano a la unidad mínima (centavos). Se acepta coma o punto. */
function toMinorUnits(value: string): number {
  const n = Number(value.trim().replace(',', '.'))
  return Number.isFinite(n) ? Math.round(n * 100) : 0
}

const toInt = (value: string, fallback: number) => (Number.isFinite(Number(value)) ? Math.round(Number(value)) : fallback)

export function PlanDialog({ plan, slugsInUse, onSaved, onClose }: { plan: SubscriptionPlan | null; slugsInUse: ReadonlySet<string>; onSaved: () => void; onClose: () => void }) {
  const toast = useToast()
  const [draft, setDraft] = useState<Draft>(() => draftFrom(plan))
  // Mientras nadie la escriba a mano, la dirección se propone a partir del nombre.
  const [slugEdited, setSlugEdited] = useState(Boolean(plan))
  const [errors, setErrors] = useState<PlanErrors>({})
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }))

  const toInput = (): PlanInput =>
    normalizePlanInput({
      ...draft,
      price: toMinorUnits(draft.price),
      benefits: draft.benefits.split('\n').map((b) => b.trim()).filter(Boolean),
      billingIntervalCount: toInt(draft.billingIntervalCount, 1),
      sortOrder: toInt(draft.sortOrder, 0),
    })

  const submit = async () => {
    const input = toInput()
    const found = validatePlan(input, slugsInUse)
    setErrors(found)
    setFailure('')
    if (Object.keys(found).length) return
    setBusy(true)
    const result = plan ? await updatePlan(plan.id, input) : await createPlan(input)
    setBusy(false)
    if (!result.ok) {
      // La API vuelve a validar (por ejemplo, si otra persona usó la misma dirección): se muestran sus errores.
      if (result.errors) setErrors(result.errors as PlanErrors)
      else setFailure(result.error)
      return
    }
    toast.success(plan ? `Se guardó “${result.data.plan.name}”.` : `Se creó “${result.data.plan.name}”.`)
    onSaved()
    onClose()
  }

  return (
    <Modal
      open
      title={plan ? 'Editar plan' : 'Nuevo plan'}
      subtitle={plan ? plan.name : 'Un plan del catálogo de suscripciones.'}
      width="lg"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" disabled={busy} onClick={() => void submit()} data-testid="plan-save">
            {plan ? 'Guardar' : 'Crear plan'}
          </Button>
        </>
      }
    >
      <div className="space-y-4" data-testid="plan-dialog">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre comercial" htmlFor="plan-name" error={errors.name}>
            <TextInput
              id="plan-name"
              value={draft.name}
              maxLength={80}
              autoFocus
              data-testid="plan-name"
              onChange={(e) => {
                const value = e.target.value
                setDraft((d) => ({ ...d, name: value, ...(slugEdited ? {} : { slug: slugFromName(value) }) }))
              }}
            />
          </Field>
          <Field label="Dirección legible" htmlFor="plan-slug" error={errors.slug} hint="Se usa en la dirección pública del plan.">
            <TextInput
              id="plan-slug"
              value={draft.slug}
              maxLength={60}
              data-testid="plan-slug"
              onChange={(e) => {
                setSlugEdited(true)
                set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
              }}
            />
          </Field>
        </div>

        <Field label="Descripción" htmlFor="plan-description" hint="Una línea para explicar a quién le sirve este plan.">
          <TextInput id="plan-description" value={draft.description} maxLength={300} data-testid="plan-description" onChange={(e) => set('description', e.target.value)} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Precio" htmlFor="plan-price" error={errors.price} hint="En unidades, con centavos (9,99).">
            <TextInput id="plan-price" value={draft.price} inputMode="decimal" placeholder="9.99" data-testid="plan-price" onChange={(e) => set('price', e.target.value)} />
          </Field>
          <Field label="Moneda" htmlFor="plan-currency" error={errors.currency} hint="Código de tres letras.">
            <TextInput id="plan-currency" value={draft.currency} maxLength={3} data-testid="plan-currency" onChange={(e) => set('currency', e.target.value.toUpperCase())} />
          </Field>
          <Field label="Se cobra cada" htmlFor="plan-interval-count" error={errors.billingIntervalCount} hint="1 = todos los períodos.">
            <div className="flex items-center gap-2">
              <TextInput
                id="plan-interval-count"
                value={draft.billingIntervalCount}
                inputMode="numeric"
                className="w-20"
                data-testid="plan-interval-count"
                onChange={(e) => set('billingIntervalCount', e.target.value.replace(/\D/g, ''))}
              />
              <Select aria-label="Período de cobro" data-testid="plan-interval" value={draft.billingInterval} onChange={(e) => set('billingInterval', e.target.value as BillingInterval)}>
                <option value="month">meses</option>
                <option value="year">años</option>
              </Select>
            </div>
          </Field>
        </div>

        <Field
          label="Beneficios"
          htmlFor="plan-benefits"
          error={errors.benefits}
          hint="Uno por línea (hasta 6). Es lo que se muestra en la página de planes del sitio."
        >
          <TextArea id="plan-benefits" rows={4} value={draft.benefits} data-testid="plan-benefits" onChange={(e) => set('benefits', e.target.value)} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Identificador del plan en el proveedor"
            htmlFor="plan-provider"
            hint="Lo completa la sincronización con el proveedor. Sin credenciales de pago puede quedar vacío."
          >
            <TextInput id="plan-provider" value={draft.providerPlanId} maxLength={80} data-testid="plan-provider" onChange={(e) => set('providerPlanId', e.target.value)} />
          </Field>
          <Field label="Orden" htmlFor="plan-sort" hint="Menor primero. Se ordenan así en el sitio.">
            <TextInput id="plan-sort" value={draft.sortOrder} inputMode="numeric" className="w-24" data-testid="plan-sort" onChange={(e) => set('sortOrder', e.target.value.replace(/-?\D/g, ''))} />
          </Field>
        </div>

        <Checkbox label="Plan activo (se puede contratar y se muestra en el sitio)" checked={draft.isActive} data-testid="plan-active" onChange={(e) => set('isActive', e.target.checked)} />

        {failure && <Notice tone="warning">{failure}</Notice>}
      </div>
    </Modal>
  )
}
