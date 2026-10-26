import { ArrowLeft, Pencil } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useNow } from '../../lib/useNow'
import { ArticlePreview } from './ArticlePreview'
import { useContenidos } from './contenidosStoreContext'

/** /contenidos/:noteId/vista-previa: la versión guardada de la noticia, como en el sitio. */
export function NotePreviewPage() {
  const { noteId } = useParams()
  const { notes } = useContenidos()
  const now = useNow()
  const from = (useLocation().state as { from?: string } | null)?.from ?? ''
  const note = notes.find((n) => n.id === noteId)
  if (!note) {
    return (
      <div className="p-10 text-sm text-ink-secondary">
        No existe la noticia.{' '}
        <Link to="/contenidos" className="font-medium text-primary underline">
          Volver al listado
        </Link>
      </div>
    )
  }
  return (
    // key: al pasar de una noticia a otra (bloques insertados) el scroll vuelve arriba.
    <div key={note.id} className="min-h-0 flex-1 overflow-y-auto bg-line-soft p-5">
      <div className="mx-auto mb-3 flex max-w-3xl flex-wrap items-center justify-between gap-3">
        <Link to={`/contenidos${from}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> Volver al listado
        </Link>
        <Link to={`/contenidos/${note.id}`} state={{ from }} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          <Pencil className="size-4" aria-hidden /> Editar
        </Link>
      </div>
      <ArticlePreview note={note} now={now} />
    </div>
  )
}
