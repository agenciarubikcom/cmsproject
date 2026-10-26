// Diálogo “Agregar notas” de un bloque (Modo Contenido): buscar y agregar varias notas seguidas sin
// abrir el panel lateral. En los bloques en grilla, cada nota entra en el primer lugar libre (la
// distribución se ajusta en “Editar layout”).
import { Check, LayoutGrid, Minus, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/toastContext'
import { objectSelection } from './objectSelection'
import { NoteSearch } from './NoteSearch'
import { usePortada } from './portadaStoreContext'
import { validatePlaceNote } from './selectors'
import type { Page } from './types'

export function AddNotesDialog({ page, objectId, onClose }: { page: Page; objectId: string; onClose: () => void }) {
  const { data, dispatch } = usePortada()
  const toast = useToast()
  const object = data.objects[objectId]
  if (!object) return null
  const items = page.assignments[objectId] ?? []
  const inBlock = new Set(items.map((i) => i.noteId))
  const config = objectSelection(object, page)
  const limit = config.limit
  const full = items.length >= limit
  const isGrid = object.type === 'grilla'

  const add = (noteId: string) => {
    const error = validatePlaceNote(data, page, objectId, noteId)
    if (error) {
      toast.error(error)
      return
    }
    dispatch({ type: 'placeNote', pageId: page.id, noteId, toObjectId: objectId, toIndex: items.length })
  }
  const remove = (noteId: string) => dispatch({ type: 'removeNotes', pageId: page.id, objectId, noteIds: [noteId] })

  return (
    <Modal
      open
      width="lg"
      title={`Agregar notas a “${object.name}”`}
      subtitle={
        config.mode === 'mixto'
          ? 'Bloque mixto: las que agregues quedan fijadas; el resto se completa con las automáticas.'
          : isGrid
            ? 'Cada nota entra en el primer lugar libre de la grilla.'
            : 'Las notas se agregan al final del bloque.'
      }
      onClose={onClose}
      footer={
        <>
          {isGrid && (
            <Link to={`/portada/layout?pagina=${page.slug}&bloque=${objectId}`} className="mr-auto inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline" data-testid="add-notes-layout">
              <LayoutGrid className="size-4" aria-hidden /> Editar layout
            </Link>
          )}
          <Button variant="primary" onClick={onClose} data-testid="add-notes-done">
            Listo
          </Button>
        </>
      }
    >
      <div data-testid="add-notes-dialog">
        <p className={`mb-3 rounded-md px-3 py-2 text-xs font-medium ${full ? 'bg-warning-soft text-warning-ink' : 'bg-primary-soft text-primary'}`} aria-live="polite" data-testid="add-notes-count">
          {items.length} de {limit} {limit === 1 ? 'nota' : 'notas'} en el bloque
          {full && ' · completo: quitá una o aumentá la cantidad en el editor del objeto'}
        </p>
        <NoteSearch
          page={page}
          layout="dialog"
          hint="“Agregar” la suma al bloque; podés agregar varias seguidas"
          listClassName="max-h-[45vh]"
          badge={(n) =>
            inBlock.has(n.id) && (
              <span className="inline-flex items-center gap-0.5 font-semibold text-success-ink">
                <Check className="size-3" aria-hidden /> en este bloque
              </span>
            )
          }
          action={(n) =>
            inBlock.has(n.id) ? (
              <Button size="sm" variant="ghost" onClick={() => remove(n.id)} aria-label={`Quitar ${n.title} del bloque`} data-testid={`add-notes-remove-${n.id}`}>
                <Minus className="size-3.5" aria-hidden /> Quitar
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => add(n.id)}
                disabled={full}
                title={full ? 'El bloque está completo' : undefined}
                aria-label={`Agregar ${n.title}`}
                data-testid={`add-notes-add-${n.id}`}
              >
                <Plus className="size-3.5" aria-hidden /> Agregar
              </Button>
            )
          }
        />
      </div>
    </Modal>
  )
}
