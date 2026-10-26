import { PROMO_TITLE_SIZES, promoView, type PromoTitleSize } from '../contenidos/promo'
import { ExternalLink } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { Notice } from '../../components/ui/Notice'
import { useToast } from '../../components/ui/toastContext'
import { NOTE_STATUS_ORDER } from '../contenidos/catalog'
import { useContenidos } from '../contenidos/contenidosStoreContext'
import { FIELD_LABELS, validateNote, type NoteErrors, type NoteField } from '../contenidos/selectors'
import { CategorySelect } from '../taxonomy/CategorySelect'
import { NOTE_STATUS } from './catalog'
import { usePortada } from './portadaStoreContext'
import type { NoteStatus, Page } from './types'

/** "Editar en página": Título Portada, Copete Portada y tamaño del título sin tocar la nota original. */
export function EditInPageModal({ page, objectId, noteId, onClose }: { page: Page; objectId: string; noteId: string; onClose: () => void }) {
  const { data, dispatch } = usePortada()
  const toast = useToast()
  const note = data.notes.find((n) => n.id === noteId)
  const item = (page.assignments[objectId] ?? []).find((i) => i.noteId === noteId)
  const [titulo, setTitulo] = useState(item?.tituloPortada ?? '')
  const [copete, setCopete] = useState(item?.copetePortada ?? '')
  const [size, setSize] = useState<PromoTitleSize | ''>(item?.titleSize ?? '')
  if (!note || !item) return null

  const submit = (e: FormEvent) => {
    e.preventDefault()
    dispatch({ type: 'updateItem', pageId: page.id, objectId, noteId, patch: { tituloPortada: titulo.trim() || undefined, copetePortada: copete.trim() || undefined, titleSize: size || undefined } })
    toast.success('Se actualizaron los campos de portada. La nota original no cambió.')
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Editar en página"
      subtitle={`${page.name} · ${data.objects[objectId]?.name ?? ''}`}
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() => {
              setTitulo('')
              setCopete('')
              setSize('')
            }}
          >
            Usar los de la nota
          </Button>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="edit-in-page">
            Aplicar
          </Button>
        </>
      }
    >
      <form id="edit-in-page" onSubmit={submit} className="space-y-4">
        <Notice tone="info">
          Estos textos y el tamaño solo se usan en este bloque de la portada. Si quedan vacíos, se muestran los de la promo de la nota{note.promo?.title || note.promo?.copete ? '' : ' (hoy, los originales)'}.
        </Notice>
        <Field label="Título Portada" htmlFor="tp" hint={note.promo?.title ? `Promo: ${note.promo.title} · Nota: ${note.title}` : `Original: ${note.title}`}>
          <TextInput id="tp" value={titulo} placeholder={promoView(note).title} onChange={(e) => setTitulo(e.target.value)} data-autofocus />
        </Field>
        <Field label="Copete Portada" htmlFor="cp" hint={note.promo?.copete ? 'Vacío = bajada de la promo' : 'Vacío = copete original'}>
          <TextArea id="cp" value={copete} placeholder={promoView(note).copete} onChange={(e) => setCopete(e.target.value)} />
        </Field>
        <Field label="Tamaño del título" htmlFor="ts" hint="Solo en este bloque. Los tamaños son los de la escala de títulos de General.">
          <Select id="ts" value={size} onChange={(e) => setSize(e.target.value as PromoTitleSize | '')} data-testid="item-title-size">
            <option value="">{note.promo?.titleSize ? `El de la promo: ${PROMO_TITLE_SIZES[note.promo.titleSize].label}` : 'El del bloque'}</option>
            {(Object.keys(PROMO_TITLE_SIZES) as PromoTitleSize[]).map((s) => (
              <option key={s} value={s}>
                {PROMO_TITLE_SIZES[s].label}
              </option>
            ))}
          </Select>
        </Field>
      </form>
    </Modal>
  )
}

/**
 * "Editar contenido": edición rápida de la nota original (se guarda en Contenidos al aplicar).
 * Para el resto de los campos (cuerpo, imagen, SEO…) ofrece abrir el editor completo.
 */
export function NoteEditModal({ noteId, onClose }: { noteId: string; onClose: () => void }) {
  const { notes, patchNote } = useContenidos()
  const toast = useToast()
  const note = notes.find((n) => n.id === noteId)
  const [form, setForm] = useState(() => (note ? { title: note.title, copete: note.copete, categoryId: note.categoryId, status: note.status } : null))
  const [errors, setErrors] = useState<NoteErrors>({})
  if (!note || !form) return null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const next = { ...note, ...form, title: form.title.trim(), copete: form.copete.trim() }
    const found = validateNote(next, notes)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    if (await patchNote(noteId, { title: next.title, copete: next.copete, categoryId: next.categoryId, status: next.status })) {
      toast.success('Se actualizó la nota original. Los títulos de portada se conservan.')
      onClose()
    }
  }
  // Errores de campos que este formulario no muestra (cuerpo, autor, fecha…).
  const hidden = (Object.keys(errors) as NoteField[]).filter((f) => !['title', 'copete', 'section'].includes(f))

  return (
    <Modal
      open
      onClose={onClose}
      title="Editar contenido"
      subtitle={`Nota ${note.id}`}
      footer={
        <>
          <Link to={`/contenidos/${note.id}`} className="mr-auto inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            <ExternalLink className="size-4" aria-hidden /> Abrir el editor completo
          </Link>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="note-edit">
            Aplicar
          </Button>
        </>
      }
    >
      <form id="note-edit" onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
        <Notice tone="warning">
          Edita la nota original y se guarda al aplicar: el cambio se ve en todas las páginas y bloques donde aparece (salvo donde haya un Título Portada).
        </Notice>
        {hidden.length > 0 && (
          <Notice tone="warning">
            Para ese estado falta completar: {hidden.map((f) => `${FIELD_LABELS[f]} (${errors[f]})`).join(' · ')} Usá el editor completo.
          </Notice>
        )}
        <Field label="Título" htmlFor="ne-title" error={errors.title}>
          <TextInput id="ne-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} aria-invalid={Boolean(errors.title)} data-autofocus />
        </Field>
        <Field label="Bajada" htmlFor="ne-copete" error={errors.copete}>
          <TextArea id="ne-copete" value={form.copete} onChange={(e) => setForm({ ...form, copete: e.target.value })} aria-invalid={Boolean(errors.copete)} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Sección" htmlFor="ne-section">
            <CategorySelect id="ne-section" value={form.categoryId} onChange={(categoryId) => setForm({ ...form, categoryId })} emptyLabel={form.categoryId ? undefined : 'Elegí una sección…'} />
          </Field>
          <Field label="Estado" htmlFor="ne-status">
            <Select id="ne-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as NoteStatus })}>
              {NOTE_STATUS_ORDER.map((s) => (
                <option key={s} value={s}>
                  {NOTE_STATUS[s].label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </form>
    </Modal>
  )
}
