import { useState } from 'react'
import { SAVED_IN } from '../../lib/api'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Notice } from '../../components/ui/Notice'
import type { Change, ChangeKind } from './changes'
import { describeObjectLocation } from './changes'
import { usePortada } from './portadaStoreContext'

const KIND_STYLE: Record<ChangeKind, string> = {
  nuevo: 'bg-success-soft text-success-ink ring-success/30',
  modificado: 'bg-primary-soft text-primary ring-primary/20',
  eliminado: 'bg-danger-soft text-danger-ink ring-danger/30',
}

function ChangeGroup({ title, items, describe }: { title: string; items: Change[]; describe?: (c: Change) => string }) {
  if (items.length === 0) return null
  return (
    <section>
      <h3 className="mb-1.5 text-[13px] font-semibold text-ink">
        {title} <span className="font-normal text-ink-secondary">({items.length})</span>
      </h3>
      <ul className="divide-y divide-line-soft rounded-md border border-line-soft">
        {items.map((c) => (
          <li key={`${c.kind}-${c.id}`} className="flex items-start gap-2 px-3 py-2 text-sm">
            <span className={`mt-0.5 inline-flex shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${KIND_STYLE[c.kind]}`}>{c.kind}</span>
            <span className="min-w-0">
              <span className="block truncate font-medium text-ink">{c.label}</span>
              {(c.detail || describe?.(c)) && (
                <span className="block truncate text-xs text-ink-secondary">{[c.detail, describe?.(c)].filter(Boolean).join(' · ')}</span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Confirmación al guardar: resume qué se va a guardar y bloquea si hay inconsistencias. */
export function SaveDialog({ onClose }: { onClose: () => void }) {
  const { data, changes, saveBlocker, save } = usePortada()
  const [saving, setSaving] = useState(false)

  const confirmSave = async () => {
    setSaving(true)
    const ok = await save()
    setSaving(false)
    if (ok) onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      width="md"
      title="Guardar cambios"
      subtitle={`${changes.total} ${changes.total === 1 ? 'elemento cambió' : 'elementos cambiaron'} desde el último guardado. Se guardarán ${SAVED_IN}.`}
      footer={
        <>
          <Button onClick={onClose}>Seguir editando</Button>
          <Button variant="primary" onClick={() => void confirmSave()} disabled={Boolean(saveBlocker) || saving} data-testid="confirm-save">
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </Button>
        </>
      }
    >
      <div className="max-h-[50vh] space-y-4 overflow-y-auto" data-testid="save-summary">
        {saveBlocker && <Notice tone="warning">{saveBlocker}</Notice>}
        <ChangeGroup title="Páginas y widgets" items={changes.pages} />
        <ChangeGroup title="Templates" items={changes.templates} />
        <ChangeGroup title="Objetos" items={changes.objects} describe={(c) => describeObjectLocation(data, c.id)} />
      </div>
    </Modal>
  )
}
