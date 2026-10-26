// Diálogo “Cambiar nota” (Modo Contenido): buscar otra noticia y ponerla en el lugar de una fijada.
// Conserva la posición (y en las grillas, la presentación); los textos propios de portada eran de la
// nota anterior y se descartan.
import { ArrowLeftRight, Check } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/toastContext'
import { NoteSearch } from './NoteSearch'
import { usePortada } from './portadaStoreContext'
import { validateReplaceNote } from './selectors'
import type { Page } from './types'

export function ReplaceNoteDialog({ page, objectId, noteId, onClose }: { page: Page; objectId: string; noteId: string; onClose: () => void }) {
  const { data, dispatch } = usePortada()
  const toast = useToast()
  const object = data.objects[objectId]
  const current = data.notes.find((n) => n.id === noteId)
  if (!object || !current) return null
  const inBlock = new Set((page.assignments[objectId] ?? []).map((i) => i.noteId))
  const overridden = (page.assignments[objectId] ?? []).some((i) => i.noteId === noteId && (i.tituloPortada?.trim() || i.copetePortada?.trim()))

  const pick = (toNoteId: string, title: string) => {
    const error = validateReplaceNote(data, page, objectId, noteId, toNoteId)
    if (error) {
      toast.error(error)
      return
    }
    dispatch({ type: 'replaceNote', pageId: page.id, objectId, fromNoteId: noteId, toNoteId })
    toast.success(`Se cambió por “${title}” en el mismo lugar.`)
    onClose()
  }

  return (
    <Modal open width="lg" title="Cambiar nota" subtitle={`En “${object.name}”: la que elijas ocupa el mismo lugar.`} onClose={onClose} footer={<Button onClick={onClose}>Cancelar</Button>}>
      <div data-testid="replace-note-dialog">
        <p className="mb-3 rounded-md bg-hover px-3 py-2 text-xs text-ink-2">
          Reemplaza a <strong className="text-ink">“{current.title}”</strong>.
          {overridden && ' Su título o copete propios de esta portada se descartan.'}
        </p>
        <NoteSearch
          page={page}
          layout="dialog"
          hint="elegí la que va en su lugar"
          listClassName="max-h-[45vh]"
          badge={(n) =>
            inBlock.has(n.id) && (
              <span className="inline-flex items-center gap-0.5 font-semibold text-success-ink">
                <Check className="size-3" aria-hidden /> {n.id === noteId ? 'la actual' : 'ya está en este bloque'}
              </span>
            )
          }
          action={(n) => (
            <Button size="sm" onClick={() => pick(n.id, n.title)} disabled={inBlock.has(n.id)} aria-label={`Poner ${n.title} en su lugar`} data-testid={`replace-pick-${n.id}`}>
              <ArrowLeftRight className="size-3.5" aria-hidden /> Elegir
            </Button>
          )}
        />
      </div>
    </Modal>
  )
}
