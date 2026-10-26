import { Plus, X } from 'lucide-react'
import { useMemo } from 'react'
import { Button, IconButton } from '../../components/ui/Button'
import { Select } from '../../components/ui/Field'
import { useToast } from '../../components/ui/toastContext'
import { NoteSearch } from './NoteSearch'
import { usePortada } from './portadaStoreContext'
import { acceptsManualNotes, getTemplate, validatePlaceNote } from './selectors'
import type { Page } from './types'

interface ContentPickerProps {
  page: Page
  targetObjectId: string
  onTargetChange: (id: string) => void
  onClose: () => void
  focusToken: number
  /**
   * Si se indica, “Agregar” llama a esta función en lugar de ubicar la nota en el objeto de destino
   * (lo usa el editor de layout para agregar o reemplazar noticias de un bloque en grilla).
   */
  onPick?: (noteId: string) => void
  /** Título del panel cuando se usa onPick. */
  pickTitle?: string
}

/** Panel lateral "Contenidos": buscar notas y arrastrarlas a los bloques (o agregarlas al destino elegido). */
export function ContentPicker({ page, targetObjectId, onTargetChange, onClose, focusToken, onPick, pickTitle }: ContentPickerProps) {
  const { data, dispatch } = usePortada()
  const toast = useToast()
  const template = getTemplate(data, page.templateId)
  const manualObjects = useMemo(
    () =>
      template
        ? Object.values(template.regions)
            .flat()
            .map((id) => data.objects[id])
            .filter((o) => acceptsManualNotes(o, page))
        : [],
    [data.objects, template, page],
  )

  const add = (noteId: string) => {
    if (onPick) {
      onPick(noteId)
      return
    }
    const target = data.objects[targetObjectId]
    if (!target) {
      toast.error('Elegí un objeto de destino.')
      return
    }
    const error = validatePlaceNote(data, page, targetObjectId, noteId)
    if (error) {
      toast.error(error)
      return
    }
    dispatch({ type: 'placeNote', pageId: page.id, noteId, toObjectId: targetObjectId, toIndex: (page.assignments[targetObjectId] ?? []).length })
    toast.success(`Nota agregada a “${target.name}”.`)
  }

  return (
    <aside
      aria-label="Contenidos"
      className="absolute inset-y-0 right-0 z-30 flex w-80 max-w-[90vw] shrink-0 flex-col border-l border-line-soft bg-white shadow-xl xl:static xl:h-full xl:shadow-none"
      data-testid="content-picker"
    >
      <div className="flex items-center justify-between border-b border-line-soft px-3 py-2.5">
        <h2 className="text-sm font-semibold text-ink">{pickTitle ?? 'Contenidos'}</h2>
        <IconButton label="Cerrar panel de contenidos" onClick={onClose}>
          <X className="size-4" />
        </IconButton>
      </div>
      <NoteSearch
        page={page}
        focusToken={focusToken}
        draggable={!onPick}
        hint={onPick ? 'usá “Agregar” para elegir' : 'arrastrá una nota a un objeto o usá “Agregar”'}
        extra={
          !onPick && (
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-ink-secondary">Agregar en</span>
              <Select aria-label="Objeto de destino" value={targetObjectId} onChange={(e) => onTargetChange(e.target.value)}>
                {manualObjects.length === 0 && <option value="">No hay objetos manuales</option>}
                {manualObjects.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({(page.assignments[o.id] ?? []).length}/{o.count})
                  </option>
                ))}
              </Select>
            </label>
          )
        }
        action={(n) => (
          <Button size="sm" variant="ghost" onClick={() => add(n.id)} aria-label={`Agregar ${n.title}`} disabled={!onPick && !targetObjectId}>
            <Plus className="size-3.5" />
          </Button>
        )}
      />
    </aside>
  )
}
