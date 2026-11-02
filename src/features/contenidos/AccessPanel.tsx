// Acceso al contenido (§8.2): elige quién puede leer la nota, el plan requerido, los párrafos de vista
// previa y un mensaje propio del muro. La autorización se decide en el servidor (§8.3); acá solo se
// configura. No interfiere con el flujo de publicación: lo extra aparece recién cuando la nota deja de
// ser libre, y el mensaje es opcional.
import { AlertTriangle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { api, STORAGE_MODE } from '../../lib/api'
import type { PublicPlan } from '../suscripciones/model'
import { CharCounter } from './CharCounter'
import {
  DEFAULT_PREVIEW_PARAGRAPHS,
  NOTE_ACCESS_HELP,
  NOTE_ACCESS_LABEL,
  NOTE_ACCESS_MESSAGE_MAX,
  NOTE_ACCESS_ORDER,
  PREVIEW_MAX,
  PREVIEW_MIN,
  noteAccessProblem,
} from './paywall'
import type { NoteAccess, NoteAccessType } from './types'

export function AccessPanel({ access, onChange }: { access: NoteAccess; onChange: (access: NoteAccess) => void }) {
  const restricted = access.type !== 'free'
  // Los planes solo hacen falta con acceso por suscripción: se piden una vez, al elegir ese tipo. Se usa
  // el catálogo público (solo planes activos, sin permiso de administración), que es lo que se puede contratar.
  const [plans, setPlans] = useState<PublicPlan[]>([])
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    if (access.type !== 'subscription' || loaded || STORAGE_MODE !== 'api') return
    let alive = true
    void api<{ plans: PublicPlan[] }>('GET', '/api/public/plans').then((r) => {
      if (!alive) return
      setPlans(r.ok ? r.data.plans : [])
      setLoaded(true)
    })
    return () => {
      alive = false
    }
  }, [access.type, loaded])

  const planIds = new Set(plans.map((p) => p.id))
  const problem = noteAccessProblem(access, loaded ? planIds : undefined)

  return (
    <div className="space-y-4" data-testid="access-panel">
      <Field label="Acceso" htmlFor="field-access" hint={NOTE_ACCESS_HELP[access.type]}>
        <Select id="field-access" value={access.type} onChange={(e) => onChange({ ...access, type: e.target.value as NoteAccessType })}>
          {NOTE_ACCESS_ORDER.map((t) => (
            <option key={t} value={t}>
              {NOTE_ACCESS_LABEL[t]}
            </option>
          ))}
        </Select>
      </Field>

      {access.type === 'subscription' && (
        <Field
          label="Plan requerido"
          htmlFor="field-access-plan"
          hint={loaded && plans.length === 0 ? 'Todavía no hay planes activos: la nota queda para cualquier suscripción vigente.' : 'Vacío = cualquier plan vigente.'}
        >
          <Select id="field-access-plan" value={access.planId} onChange={(e) => onChange({ ...access, planId: e.target.value })}>
            <option value="">Cualquier plan</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            {access.planId && !planIds.has(access.planId) && <option value={access.planId}>(plan no disponible)</option>}
          </Select>
        </Field>
      )}

      {restricted && (
        <>
          <Field
            label="Texto de vista previa"
            htmlFor="field-access-preview"
            hint={`Párrafos que se leen sin acceso, antes del muro. Entre ${PREVIEW_MIN} y ${PREVIEW_MAX}; por defecto ${DEFAULT_PREVIEW_PARAGRAPHS}.`}
          >
            <TextInput
              id="field-access-preview"
              type="number"
              min={PREVIEW_MIN}
              max={PREVIEW_MAX}
              value={access.previewParagraphs}
              onChange={(e) => onChange({ ...access, previewParagraphs: Number(e.target.value) })}
              className="w-24"
            />
          </Field>
          <Field
            label="Mensaje del muro"
            htmlFor="field-access-message"
            hint="Opcional. Si lo escribís, reemplaza al texto genérico del aviso."
            aside={<CharCounter value={access.message.length} max={NOTE_ACCESS_MESSAGE_MAX} />}
          >
            <TextArea
              id="field-access-message"
              value={access.message}
              onChange={(e) => onChange({ ...access, message: e.target.value.slice(0, NOTE_ACCESS_MESSAGE_MAX) })}
              placeholder="Sumate para seguir leyendo esta nota."
            />
          </Field>
        </>
      )}

      {problem && (
        <p className="flex items-start gap-1.5 rounded-md border border-warning/40 bg-warning-soft p-2 text-xs text-warning-ink" role="alert" data-testid="access-plan-warning">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {problem}
        </p>
      )}
    </div>
  )
}
