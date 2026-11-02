// Búsqueda de noticias para Portada: texto, sección, estado, autor y fechas. La usan el panel
// lateral “Contenidos” (con arrastre) y el diálogo “Agregar notas” de cada bloque.
import { GripVertical, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Badge, Select } from '../../components/ui/Field'
import { NOTE_STATUS_ORDER } from '../contenidos/catalog'
import { effectiveStatus, authorsOf } from '../contenidos/selectors'
import { CategorySelect } from '../taxonomy/CategorySelect'
import { NOTE_STATUS } from './catalog'
import { useDrag } from './dndContext'
import { usePortada } from './portadaStoreContext'
import { formatDate, noteUsage } from './selectors'
import type { Note, NoteStatus, Page } from './types'
import { MediaImg } from '../../components/ui/MediaImg'

const dateClass =
  'mt-0.5 block w-full rounded-md border-0 px-2 py-1 text-xs text-ink ring-1 ring-line ring-inset focus:ring-2 focus:ring-primary'

interface Props {
  page: Page
  /** Acción de cada resultado (botón Agregar, “ya está”, etc.). */
  action: (note: Note) => ReactNode
  /** Si los resultados se pueden arrastrar a los bloques (panel lateral). */
  draggable?: boolean
  /** Contenido debajo de los filtros (por ejemplo, el objeto de destino). */
  extra?: ReactNode
  hint: string
  /** Al cambiar, el foco vuelve al campo de búsqueda. */
  focusToken?: number
  /** Diseño de los filtros: en columna angosta (panel) o en fila (diálogo). */
  layout?: 'panel' | 'dialog'
  /** Marca adicional de un resultado (por ejemplo, “en este bloque”). */
  badge?: (note: Note) => ReactNode
  listClassName?: string
}

export function NoteSearch({ page, action, draggable = false, extra, hint, focusToken = 0, layout = 'panel', badge, listClassName = '' }: Props) {
  const { data } = usePortada()
  const { start, payload } = useDrag()
  const [query, setQuery] = useState('')
  const [section, setSection] = useState('')
  const [status, setStatus] = useState<NoteStatus | ''>('')
  const [author, setAuthor] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  // Autores por id (ADR 0017), con su nombre actual.
  const authors = useMemo(() => authorsOf(data.notes), [data.notes])
  const filtersActive = Boolean(query || section || status || author || from || to)
  const clearFilters = () => {
    setQuery('')
    setSection('')
    setStatus('')
    setAuthor('')
    setFrom('')
    setTo('')
  }
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    inputRef.current?.focus()
  }, [focusToken])

  const usage = useMemo(() => noteUsage(data, page), [data, page])
  const results = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('es')
    // Fechas del filtro en hora local: “desde” al inicio del día y “hasta” al final.
    const fromMs = from ? new Date(`${from}T00:00:00`).getTime() : -Infinity
    const toMs = to ? new Date(`${to}T23:59:59.999`).getTime() : Infinity
    return data.notes
      .filter((n) => (!section || n.categoryId === section) && (!status || effectiveStatus(n) === status) && (!author || n.authorId === author))
      .filter((n) => {
        const t = Date.parse(n.date)
        return t >= fromMs && t <= toMs
      })
      .filter((n) => !q || `${n.title} ${n.copete}`.toLocaleLowerCase('es').includes(q))
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
  }, [data.notes, query, section, status, author, from, to])

  const dialog = layout === 'dialog'
  return (
    <>
      <div className={`space-y-2 ${dialog ? '' : 'border-b border-line-soft p-3'}`}>
        <div className="relative">
          <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-ink-muted" aria-hidden />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por título o copete"
            aria-label="Buscar notas"
            className="block w-full rounded-md border-0 py-1.5 pr-2 pl-8 text-sm ring-1 ring-line ring-inset placeholder:text-ink-secondary focus:ring-2 focus:ring-primary"
            data-testid="note-search-input"
          />
        </div>
        <div className={`grid gap-2 ${dialog ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-2'}`}>
          <CategorySelect aria-label="Filtrar por sección" value={section} onChange={setSection} emptyLabel="Sección" includeInactive />
          <Select aria-label="Filtrar por estado" value={status} onChange={(e) => setStatus(e.target.value as NoteStatus | '')}>
            <option value="">Estado</option>
            {NOTE_STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {NOTE_STATUS[s].label}
              </option>
            ))}
          </Select>
          <Select aria-label="Filtrar por autor" value={author} onChange={(e) => setAuthor(e.target.value)} className={dialog ? '' : 'col-span-2'}>
            <option value="">Autor</option>
            {authors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
          <label className="text-[11px] text-ink-secondary">
            Desde
            <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} aria-label="Fecha desde" className={dateClass} />
          </label>
          <label className="text-[11px] text-ink-secondary">
            Hasta
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label="Fecha hasta" className={dateClass} />
          </label>
        </div>
        {filtersActive && (
          <button type="button" onClick={clearFilters} className="text-[11px] font-medium text-primary hover:underline">
            Limpiar filtros
          </button>
        )}
        {extra}
      </div>
      <p className={`text-[11px] text-ink-secondary ${dialog ? 'pt-3' : 'px-3 pt-2'}`} aria-live="polite" data-testid="note-search-count">
        {results.length} {results.length === 1 ? 'resultado' : 'resultados'} · {hint}
      </p>
      <ul className={`space-y-1.5 overflow-y-auto ${dialog ? 'pt-2' : 'flex-1 p-3 pt-2'} ${listClassName}`}>
        {results.map((n) => {
          const used = usage.get(n.id)?.length ?? 0
          const dragging = payload?.kind === 'note' && payload.noteId === n.id && !payload.fromObjectId
          return (
            <li
              key={n.id}
              draggable={draggable}
              onDragStart={draggable ? (e) => start(e, { kind: 'note', noteId: n.id }) : undefined}
              data-testid={`picker-${n.id}`}
              className={`group flex gap-2 rounded-md border border-line-soft p-2 hover:border-line ${draggable ? 'cursor-grab active:cursor-grabbing' : ''} ${dragging ? 'opacity-40' : ''}`}
            >
              {draggable && <GripVertical className="mt-0.5 size-4 shrink-0 text-ink-muted group-hover:text-ink-secondary" aria-hidden />}
              {n.image ? <MediaImg src={n.image} alt="" sizes="56px" className="h-10 w-14 shrink-0 rounded object-cover" draggable={false} /> : <span className="h-10 w-14 shrink-0 rounded bg-hover" aria-hidden />}
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-xs leading-snug font-semibold text-ink">{n.title}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] text-ink-secondary">
                  <Badge className={NOTE_STATUS[effectiveStatus(n)].className}>{NOTE_STATUS[effectiveStatus(n)].label}</Badge>
                  <span>{n.section}</span>
                  <span>· {formatDate(n.date)}</span>
                  {used > 0 && <Badge className="bg-primary-soft text-primary ring-primary/20">En portada{used > 1 ? ` ×${used}` : ''}</Badge>}
                  {badge?.(n)}
                </div>
              </div>
              <div className="flex shrink-0 items-center">{action(n)}</div>
            </li>
          )
        })}
        {results.length === 0 && <li className="py-8 text-center text-xs text-ink-secondary">No hay notas que coincidan con la búsqueda.</li>}
      </ul>
    </>
  )
}
