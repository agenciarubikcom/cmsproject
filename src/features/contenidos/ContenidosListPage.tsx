import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Copy, Eye, FileText, LayoutDashboard, Lock, MoreHorizontal, MoreVertical, Pencil, Plus, RotateCcw, Search, Trash2, UserRound } from 'lucide-react'
import { SAVED_IN } from '../../lib/api'
import { useEffect, useMemo, useRef } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button, IconButton } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { ContextMenu, type MenuItem } from '../../components/ui/ContextMenu'
import { Badge, control, Select } from '../../components/ui/Field'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusLabel } from '../../components/ui/StatusLabel'
import { buttonClass, filterLabelClass, surfaceClass, tabClass } from '../../components/ui/uiStyles'
import { useToast } from '../../components/ui/toastContext'
import { useContextMenu } from '../../components/ui/useContextMenu'
import { pageNumbers } from '../../lib/pagination'
import { useNow } from '../../lib/useNow'
import { usePortada } from '../portada/portadaStoreContext'
import { locationsByNote, type NoteLocation } from '../portada/selectors'
import { NOTE_STATUS, NOTE_STATUS_ORDER, PAGE_SIZES } from './catalog'
import { isRestricted, NOTE_ACCESS_LABEL, noteAccessOf } from './paywall'
import { CategorySelect } from '../taxonomy/CategorySelect'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import { useContenidos } from './contenidosStoreContext'
import { useNoteSearch } from './useNoteSearch'
import { useNoteViews } from './useNoteViews'
import { authorsOf, effectiveStatus, EMPTY_FILTERS, filterNotes, formatDayAndTime, sortNotes, type NoteFilters, type SortDir, type SortKey } from './selectors'
import type { Note, NoteStatus } from './types'
import { MediaImg } from '../../components/ui/MediaImg'
import { canDeleteNote, editNoteProblem } from '../usuarios/access'
import { useAccess, useUsuarios } from '../usuarios/usuariosStoreContext'

/** Parámetros de la URL: los filtros sobreviven a recargar y a volver desde el editor. */
const PARAM: Record<keyof NoteFilters, string> = { query: 'q', section: 'seccion', author: 'autor', status: 'estado', from: 'desde', to: 'hasta' }
const SORT_KEYS: SortKey[] = ['date', 'updatedAt', 'title']

function useListParams() {
  const [params, setParams] = useSearchParams()
  const { categories } = useTaxonomy()
  const { users } = useUsuarios()
  // El autor va por id (ADR 0017); un enlace viejo con el nombre (?autor=Lucía…) sigue andando.
  const rawAuthor = params.get(PARAM.author) ?? ''
  const author = rawAuthor && !users.some((u) => u.id === rawAuthor) ? (users.find((u) => u.name === rawAuthor)?.id ?? rawAuthor) : rawAuthor
  // La sección va por id; un enlace viejo con el nombre o la dirección (?seccion=Cultura) sigue andando.
  const rawSection = params.get(PARAM.section) ?? ''
  const section = rawSection && !categories.some((c) => c.id === rawSection) ? (categories.find((c) => c.name === rawSection || c.slug === rawSection)?.id ?? rawSection) : rawSection
  const filters: NoteFilters = {
    query: params.get(PARAM.query) ?? '',
    section,
    author,
    status: (NOTE_STATUS_ORDER as string[]).includes(params.get(PARAM.status) ?? '') ? (params.get(PARAM.status) as NoteStatus) : '',
    from: params.get(PARAM.from) ?? '',
    to: params.get(PARAM.to) ?? '',
  }
  const sortParam = params.get('orden') as SortKey | null
  const sort: SortKey = sortParam && SORT_KEYS.includes(sortParam) ? sortParam : 'date'
  const dir: SortDir = params.get('dir') === 'asc' ? 'asc' : 'desc'
  const sizeParam = Number(params.get('filas'))
  const pageSize = (PAGE_SIZES as readonly number[]).includes(sizeParam) ? sizeParam : PAGE_SIZES[0]
  const page = Math.max(1, Number(params.get('pagina')) || 1)

  // Últimos parámetros escritos: varios cambios seguidos (tipear rápido y cambiar un filtro) no
  // deben partir de una URL desactualizada.
  const latest = useRef(params)
  useEffect(() => {
    latest.current = params
  }, [params])

  /** Cambia parámetros; cualquier cambio que no sea de página vuelve a la página 1. */
  const update = (patch: Record<string, string | number | null>) => {
    const next = new URLSearchParams(latest.current)
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === '' || value === 0) next.delete(key)
      else next.set(key, String(value))
    }
    if (!('pagina' in patch)) next.delete('pagina')
    latest.current = next
    setParams(next, { replace: true })
  }
  const setFilter = (key: keyof NoteFilters, value: string) => update({ [PARAM[key]]: value })
  const clearFilters = () => update(Object.fromEntries(Object.values(PARAM).map((p) => [p, null])))
  return { filters, sort, dir, pageSize, page, update, setFilter, clearFilters }
}

function SortHeader({ label, k, sort, dir, onSort, className = '' }: { label: string; k: SortKey; sort: SortKey; dir: SortDir; onSort: (k: SortKey) => void; className?: string }) {
  const active = sort === k
  const Icon = dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <th scope="col" aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={`px-3 py-2.5 font-semibold ${className}`}>
      <button type="button" onClick={() => onSort(k)} className={`inline-flex items-center gap-1 rounded hover:text-ink ${active ? 'text-ink' : ''}`}>
        {label}
        {active ? <Icon className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5 opacity-0" aria-hidden />}
      </button>
    </th>
  )
}

function DateCell({ iso }: { iso: string }) {
  const { day, time } = formatDayAndTime(iso)
  return (
    <time dateTime={iso} className="block leading-tight">
      <span className="block text-ink-2">{day}</span>
      <span className="text-xs text-ink-secondary">{time}</span>
    </time>
  )
}

function PortadaBadge({ locations }: { locations: NoteLocation[] }) {
  if (locations.length === 0) return <span className="text-ink-secondary">—</span>
  const detail = locations.map((l) => `${l.pageName} › ${l.objectName}`).join('\n')
  return (
    <span title={detail}>
      <Badge className="bg-primary-soft whitespace-nowrap text-primary ring-primary/20">
        <LayoutDashboard className="mr-1 size-3" aria-hidden />
        {locations.length === 1 ? locations[0].pageName : `${locations.length} bloques`}
      </Badge>
    </span>
  )
}

/** Contenido restringido (§8.2): una nota que exige registro o suscripción se distingue en el listado. */
function AccessBadge({ note }: { note: Note }) {
  if (!isRestricted(note)) return null
  const access = noteAccessOf(note)
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-hover px-1.5 py-0.5 text-2xs font-semibold whitespace-nowrap text-ink-2"
      title={`Acceso al contenido: ${NOTE_ACCESS_LABEL[access.type]}`}
      data-testid={`row-access-${note.id}`}
    >
      <Lock className="size-3" aria-hidden />
      {access.type === 'subscription' ? 'Suscriptores' : 'Registrados'}
    </span>
  )
}

function RowActions({ note, locations, onDuplicate, onDelete }: { note: Note; locations: NoteLocation[]; onDuplicate: () => void; onDelete: () => void }) {
  const menu = useContextMenu()
  const navigate = useNavigate()
  const { search } = useLocation()
  const access = useAccess()
  const inPortada = locations.length > 0
  // Permisos simulados (ADR 0017): sin permiso, la nota se abre para leer.
  const editProblem = editNoteProblem(access, note)
  const canDelete = canDeleteNote(access, note)
  const items: MenuItem[] = [
    { label: editProblem ? 'Ver (solo lectura)' : 'Editar', icon: editProblem ? <Lock className="size-4" /> : <Pencil className="size-4" />, hint: editProblem ?? undefined, onSelect: () => navigate(`/contenidos/${note.id}`, { state: { from: search } }) },
    { label: 'Vista previa', icon: <Eye className="size-4" />, onSelect: () => navigate(`/contenidos/${note.id}/vista-previa`, { state: { from: search } }) },
    { label: 'Duplicar', icon: <Copy className="size-4" />, disabled: Boolean(editProblem) || !access.can('contenidos.crear'), hint: editProblem ?? undefined, onSelect: onDuplicate },
    {
      label: inPortada ? 'Eliminar (está en portada)' : 'Eliminar',
      icon: <Trash2 className="size-4" />,
      danger: true,
      disabled: inPortada || !canDelete,
      hint: inPortada ? 'Quitala primero de la portada (Portada → Modo Contenido).' : !canDelete ? 'Tu perfil no permite eliminar esta nota.' : undefined,
      onSelect: onDelete,
      separatorBefore: true,
    },
  ]
  return (
    <>
      <IconButton label={`Acciones de “${note.title}”`} onClick={(e) => menu.openBelow(e.currentTarget, true)} data-testid={`row-actions-${note.id}`}>
        <MoreHorizontal className="size-4" />
      </IconButton>
      {menu.position && <ContextMenu x={menu.position.x} y={menu.position.y} items={items} label="Acciones de la noticia" onClose={menu.close} />}
    </>
  )
}

/** Administrador de contenidos: listado de noticias con búsqueda, filtros, orden y paginación. */
export function ContenidosListPage() {
  const { notes, duplicateNote, deleteNote, restoreDemo } = useContenidos()
  const { data } = usePortada()
  const { filters, sort, dir, pageSize, page, update, setFilter, clearFilters } = useListParams()
  const confirm = useConfirm()
  const toast = useToast()
  const pageMenu = useContextMenu()
  const { search } = useLocation()
  const access = useAccess()
  const mine = filters.author === access.user.id
  const mineCount = useMemo(() => notes.filter((n) => n.authorId === access.user.id).length, [notes, access.user.id])

  const locations = useMemo(() => locationsByNote(data), [data])
  const authors = useMemo(() => authorsOf(notes), [notes])
  // Hora de referencia (se actualiza cada minuto): una nota programada pasa a publicada sola.
  const now = useNow()
  // Búsqueda (ADR 0032): título, volanta, bajada, cuerpo y SEO; con la API, en español y por relevancia.
  const textSearch = useNoteSearch(filters.query)
  // Vistas de cada nota en 30 días (Métricas, ADR 0038): solo con el permiso.
  const views = useNoteViews()
  const byText = useMemo(() => (list: Note[]) => (textSearch.matches ? list.filter(textSearch.matches) : list), [textSearch])
  // Conteo por estado con los demás filtros aplicados (para las pestañas).
  const byStatus = useMemo(() => {
    const base = byText(filterNotes(notes, filters, now, ['status', 'query']))
    const counts: Record<NoteStatus | '', number> = { '': base.length, borrador: 0, revision: 0, programada: 0, publicada: 0 }
    for (const n of base) counts[effectiveStatus(n, now)]++
    return counts
  }, [notes, filters, now, byText])
  // Con una búsqueda y el orden por defecto, de la más relevante a la menos.
  const byRelevance = Boolean(textSearch.rank) && sort === 'date' && dir === 'desc'
  const results = useMemo(() => {
    const found = byText(filterNotes(notes, filters, now, ['query']))
    const rank = textSearch.rank
    return byRelevance && rank ? [...found].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0)) : sortNotes(found, sort, dir)
  }, [notes, filters, now, sort, dir, byText, byRelevance, textSearch.rank])
  const pages = Math.max(1, Math.ceil(results.length / pageSize))
  const current = Math.min(page, pages)
  const visible = results.slice((current - 1) * pageSize, current * pageSize)
  const filtersActive = (Object.keys(EMPTY_FILTERS) as (keyof NoteFilters)[]).some((k) => k !== 'status' && filters[k])

  const onSort = (k: SortKey) => update({ orden: k === 'date' ? null : k, dir: sort === k ? (dir === 'asc' ? null : 'asc') : k === 'title' ? 'asc' : null })

  const duplicate = async (note: Note) => {
    const copy = await duplicateNote(note.id)
    if (copy) toast.success(`Se creó “${copy.title}” como borrador.`)
  }

  const remove = async (note: Note) => {
    const ok = await confirm({
      title: 'Eliminar noticia',
      message: (
        <>
          Se eliminará <strong>“{note.title}”</strong> de este navegador. Esta acción no se puede deshacer.
        </>
      ),
      confirmLabel: 'Eliminar',
    })
    if (ok && (await deleteNote(note.id))) toast.success('Se eliminó la noticia.')
  }

  const statusTab = (value: NoteStatus | '', label: string) => {
    const active = filters.status === value
    return (
      <button
        key={value || 'todas'}
        type="button"
        aria-pressed={active}
        onClick={() => setFilter('status', value)}
        className={tabClass(active)}
      >
        {label}
        <span className={`rounded-full px-1.5 text-xs font-medium ${active ? 'bg-primary-soft text-primary-hover' : 'bg-hover text-ink-secondary'}`}>{byStatus[value]}</span>
      </button>
    )
  }

  const first = results.length === 0 ? 0 : (current - 1) * pageSize + 1
  const last = Math.min(current * pageSize, results.length)

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        title="Contenidos"
        description={`${notes.length} ${notes.length === 1 ? 'noticia' : 'noticias'} · se guardan ${SAVED_IN}`}
        actions={
          <>
            <button type="button" aria-pressed={mine} onClick={() => setFilter('author', mine ? '' : access.user.id)} className={buttonClass(mine ? 'secondary' : 'ghost')} data-testid="my-notes">
              <UserRound className="size-4" aria-hidden /> Mis notas
              <span className={`rounded-full px-1.5 text-xs font-medium ${mine ? 'bg-primary-soft text-primary-hover' : 'bg-hover text-ink-secondary'}`}>{mineCount}</span>
            </button>
            {access.can('contenidos.crear') && (
              <Link to="/contenidos/nueva" state={{ from: search }} className={buttonClass('primary')} data-testid="note-new">
                <Plus className="size-4" aria-hidden /> Nueva noticia
              </Link>
            )}
            {access.can('contenidos.editar') && access.can('contenidos.eliminar') && (
              <IconButton label="Más opciones de Contenidos" onClick={(e) => pageMenu.openBelow(e.currentTarget, true)}>
                <MoreVertical className="size-4" />
              </IconButton>
            )}
          </>
        }
        tabs={
          <nav aria-label="Filtrar por estado" className="flex gap-6 overflow-x-auto">
            {statusTab('', 'Todas')}
            {NOTE_STATUS_ORDER.map((s) => statusTab(s, NOTE_STATUS[s].label))}
          </nav>
        }
      />

      <div className="space-y-4 p-5 sm:p-6">
        <section aria-label="Búsqueda y filtros" className={`flex flex-wrap items-end gap-3 p-3 ${surfaceClass}`}>
          <label className="relative min-w-56 flex-[2_1_14rem]">
            <span className={filterLabelClass}>Buscar</span>
            <Search className="pointer-events-none absolute bottom-2.5 left-3 size-4 text-ink-muted" aria-hidden />
            <input
              type="search"
              value={filters.query}
              onChange={(e) => setFilter('query', e.target.value)}
              placeholder="Título, texto, bajada…"
              aria-label="Buscar en las noticias"
              data-testid="list-search"
              className={`${control} h-9 pl-9`}
            />
          </label>
          <label className="min-w-36 flex-1">
            <span className={filterLabelClass}>Sección</span>
            <CategorySelect value={filters.section} onChange={(id) => setFilter('section', id)} aria-label="Filtrar por sección" emptyLabel="Todas" includeInactive />
          </label>
          <label className="min-w-44 flex-1">
            <span className={filterLabelClass}>Autor</span>
            <Select value={filters.author} onChange={(e) => setFilter('author', e.target.value)} aria-label="Filtrar por autor">
              <option value="">Todos</option>
              {authors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="min-w-36 flex-1">
            <span className={filterLabelClass}>Publicación desde</span>
            <input
              type="date"
              value={filters.from}
              max={filters.to || undefined}
              onChange={(e) => setFilter('from', e.target.value)}
              aria-label="Fecha de publicación desde"
              className={`${control} h-9`}
            />
          </label>
          <label className="min-w-36 flex-1">
            <span className={filterLabelClass}>Hasta</span>
            <input
              type="date"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(e) => setFilter('to', e.target.value)}
              aria-label="Fecha de publicación hasta"
              className={`${control} h-9`}
            />
          </label>
          <Button variant="ghost" onClick={clearFilters} disabled={!filtersActive}>
            Limpiar filtros
          </Button>
        </section>

        <section aria-label="Noticias" className={`overflow-hidden ${surfaceClass}`}>
          {/* relative: contiene los textos sr-only (posición absoluta) dentro del desplazamiento de la tabla. */}
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm" data-testid="notes-table">
              <thead className="border-b border-line bg-canvas/60 text-xs text-ink-secondary">
                <tr>
                  <SortHeader label="Título" k="title" sort={sort} dir={dir} onSort={onSort} className="pl-4" />
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Sección
                  </th>
                  <th scope="col" className="hidden px-3 py-2.5 font-semibold lg:table-cell">
                    Autor
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Estado
                  </th>
                  <SortHeader label="Publicación" k="date" sort={sort} dir={dir} onSort={onSort} />
                  <SortHeader label="Actualizada" k="updatedAt" sort={sort} dir={dir} onSort={onSort} className="hidden xl:table-cell" />
                  <th scope="col" className="hidden px-3 py-2.5 font-semibold lg:table-cell">
                    Portada
                  </th>
                  <th scope="col" className="w-12 px-3 py-2.5">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {visible.map((note) => {
                  const status = effectiveStatus(note, now)
                  const scheduledLive = note.status === 'programada' && status === 'publicada'
                  return (
                    <tr key={note.id} className="align-top hover:bg-canvas/60" data-testid={`row-${note.id}`}>
                      <td className="min-w-60 py-2.5 pr-3 pl-4">
                        <div className="flex gap-3">
                          {note.image ? (
                            <MediaImg src={note.image} alt="" sizes="64px" className="mt-0.5 h-10 w-16 shrink-0 rounded object-cover" />
                          ) : (
                            <span className="mt-0.5 flex h-10 w-16 shrink-0 items-center justify-center rounded bg-hover text-ink-muted" aria-hidden>
                              <FileText className="size-4" />
                            </span>
                          )}
                          <div className="min-w-0">
                            {note.volanta && <p className="text-xs font-semibold text-primary">{note.volanta}</p>}
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <Link to={`/contenidos/${note.id}`} state={{ from: search }} className="line-clamp-2 font-semibold text-ink hover:text-primary hover:underline">
                                {note.title || 'Sin título'}
                              </Link>
                              <AccessBadge note={note} />
                            </div>
                            <p className="line-clamp-1 text-xs break-all text-ink-secondary">
                              /{note.slug}
                              {views && (views[note.id] ?? 0) > 0 && <span className="whitespace-nowrap" data-testid="row-views">{` · ${views[note.id].toLocaleString('es')} ${views[note.id] === 1 ? 'vista' : 'vistas'} en 30 días`}</span>}
                            </p>
                            {note.tags.length > 0 && (
                              <p className="mt-0.5 line-clamp-1 text-xs text-ink-secondary" data-testid="row-tags">
                                {note.tags.slice(0, 4).map((t) => `#${t}`).join(' ')}
                                {note.tags.length > 4 ? ` +${note.tags.length - 4}` : ''}
                              </p>
                            )}
                            {/* En pantallas angostas la columna Portada se oculta: el dato pasa aquí. */}
                            {(locations.get(note.id)?.length ?? 0) > 0 && (
                              <div className="mt-1 lg:hidden">
                                <PortadaBadge locations={locations.get(note.id) ?? []} />
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-ink-2">{note.section || <span className="text-ink-secondary">Sin sección</span>}</td>
                      <td className="hidden max-w-40 px-3 py-2.5 text-ink-2 lg:table-cell">{note.author || <span className="text-ink-secondary">Sin autor</span>}</td>
                      <td className="px-3 py-2.5">
                        <StatusLabel tone={NOTE_STATUS[status].tone}>{NOTE_STATUS[status].label}</StatusLabel>
                        {scheduledLive && <p className="mt-0.5 text-xs text-ink-secondary">programada</p>}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <DateCell iso={note.date} />
                      </td>
                      <td className="hidden px-3 py-2.5 whitespace-nowrap xl:table-cell">
                        <DateCell iso={note.updatedAt} />
                      </td>
                      <td className="hidden px-3 py-2.5 lg:table-cell">
                        <PortadaBadge locations={locations.get(note.id) ?? []} />
                      </td>
                      <td className="px-3 py-2">
                        <RowActions note={note} locations={locations.get(note.id) ?? []} onDuplicate={() => void duplicate(note)} onDelete={() => void remove(note)} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {results.length === 0 && (
              <div className="px-6 py-14 text-center">
                <FileText className="mx-auto size-8 text-ink-muted" aria-hidden />
                {notes.length === 0 ? (
                  <>
                    <p className="mt-2 font-semibold text-ink">Todavía no hay noticias</p>
                    <p className="text-sm text-ink-secondary">Creá la primera con “Nueva noticia”.</p>
                  </>
                ) : (
                  <>
                    <p className="mt-2 font-semibold text-ink">Ninguna noticia coincide con la búsqueda</p>
                    <p className="text-sm text-ink-secondary">Probá con otras palabras o quitá algún filtro.</p>
                    <Button className="mt-3" onClick={() => update({ ...Object.fromEntries(Object.values(PARAM).map((p) => [p, null])) })}>
                      Quitar búsqueda y filtros
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft px-4 py-2.5 text-xs text-ink-secondary">
            <p role="status" data-testid="list-range">
              {results.length === 0 ? 'Sin resultados' : `Mostrando ${first}–${last} de ${results.length}${byRelevance ? ' · por relevancia' : ''}`}
            </p>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2">
                Filas por página
                <select
                  value={pageSize}
                  onChange={(e) => update({ filas: Number(e.target.value) === PAGE_SIZES[0] ? null : Number(e.target.value) })}
                  className="h-8 rounded-md border-0 bg-surface pr-8 pl-2.5 text-xs text-ink ring-1 ring-line ring-inset focus:ring-2 focus:ring-primary focus:outline-none"
                >
                  {PAGE_SIZES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <nav aria-label="Paginación" className="flex items-center gap-1">
                <IconButton label="Página anterior" disabled={current <= 1} onClick={() => update({ pagina: current - 1 <= 1 ? null : current - 1 })}>
                  <ChevronLeft className="size-4" />
                </IconButton>
                {pageNumbers(current, pages).map((n, i) =>
                  n === '…' ? (
                    <span key={`gap-${i}`} className="px-1" aria-hidden>
                      …
                    </span>
                  ) : (
                  <button
                    key={n}
                    type="button"
                    aria-current={n === current ? 'page' : undefined}
                    aria-label={`Página ${n}`}
                    onClick={() => update({ pagina: n === 1 ? null : n })}
                    className={`size-8 rounded-md text-xs font-semibold ${n === current ? 'bg-primary text-white' : 'text-ink-2 hover:bg-hover'}`}
                  >
                    {n}
                  </button>
                  ),
                )}
                <IconButton label="Página siguiente" disabled={current >= pages} onClick={() => update({ pagina: current + 1 })}>
                  <ChevronRight className="size-4" />
                </IconButton>
              </nav>
            </div>
          </div>
        </section>
      </div>

      {pageMenu.position && (
        <ContextMenu
          x={pageMenu.position.x}
          y={pageMenu.position.y}
          label="Más opciones"
          onClose={pageMenu.close}
          items={[
            {
              label: 'Restaurar noticias de ejemplo',
              icon: <RotateCcw className="size-4" />,
              danger: true,
              onSelect: async () => {
                const ok = await confirm({
                  title: 'Restaurar noticias de ejemplo',
                  message: `Se borrarán las noticias guardadas ${SAVED_IN} (incluidas las creadas) y se volverá a las de demostración. Las páginas de Portada no cambian.`,
                  confirmLabel: 'Restaurar',
                })
                if (ok) await restoreDemo()
              },
            },
          ]}
        />
      )}
    </div>
  )
}
