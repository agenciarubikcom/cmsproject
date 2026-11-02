import { Check, ChevronDown, ChevronRight, Plus, Search, Send, Trash2, X } from 'lucide-react'
import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Button, IconButton } from '../../components/ui/Button'
import { Badge, Checkbox, Field, Select, TextInput } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { Notice } from '../../components/ui/Notice'
import { useToast } from '../../components/ui/toastContext'
import { uid } from '../../lib/ids'
import { useUsuarios } from '../usuarios/usuariosStoreContext'
import { emptyDoc, fromLocalInput, toLocalInput } from './selectors'
import { liveblogByline, liveblogDateTime, liveblogEntries, liveblogEntryAuthorIds, liveblogEntryStatusLabel, LIVEBLOG_DEFAULT_PALETTE, LIVEBLOG_ENTRY_STATUSES, LIVEBLOG_KINDS, LIVEBLOG_LIMITS, LIVEBLOG_STATUSES, liveblogKindLabel, liveblogStatusLabel, normalizeLiveblog } from './liveblog'
import { RichTextEditor } from './RichTextEditor'
import type { LiveblogEntry, LiveblogEntryStatus, Note, NoteLiveblog } from './types'

function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="space-y-1">
      <span className="block text-xs font-semibold text-ink">{label}</span>
      <div className="flex items-center gap-2">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-9 w-12 rounded-md border-0 bg-transparent p-0" />
        <TextInput value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} />
      </div>
    </div>
  )
}

function EntryAuthorPicker({
  id,
  authorIds,
  availableAuthors,
  usersById,
  onChange,
}: {
  id: string
  authorIds: string[]
  availableAuthors: Array<{ id: string; name: string }>
  usersById: ReadonlyMap<string, { id: string; name: string }>
  onChange: (authorIds: string[]) => void
}) {
  const listId = useId()
  const [text, setText] = useState('')
  const filtered = useMemo(
    () =>
      availableAuthors.filter((user) => {
        if (authorIds.includes(user.id)) return false
        const query = text.trim().toLocaleLowerCase('es')
        return !query || user.name.toLocaleLowerCase('es').includes(query)
      }),
    [availableAuthors, authorIds, text],
  )

  const addAuthor = (raw: string) => {
    const query = raw.trim()
    setText('')
    if (!query) return
    const match = availableAuthors.find((user) => user.name.toLocaleLowerCase('es') === query.toLocaleLowerCase('es'))
    if (!match || authorIds.includes(match.id)) return
    onChange([...authorIds, match.id])
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      addAuthor(text)
    } else if (e.key === 'Backspace' && !text && authorIds.length > 0) {
      onChange(authorIds.slice(0, -1))
    }
  }

  return (
    <div id={id} className="space-y-3 rounded-md ring-1 ring-line-soft p-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" onClick={() => onChange([])}>
          Quitar firmas
        </Button>
        {authorIds.map((authorId) => {
          const label = usersById.get(authorId)?.name ?? 'Autor eliminado'
          return (
            <span key={authorId} className="inline-flex items-center gap-1 rounded-full bg-hover py-0.5 pr-1 pl-2.5 text-xs font-medium text-ink-2">
              {label}
              <button type="button" onClick={() => onChange(authorIds.filter((id) => id !== authorId))} aria-label={`Quitar firma ${label}`} className="flex size-4 items-center justify-center rounded-full text-ink-secondary hover:bg-line hover:text-ink">
                <X className="size-3" aria-hidden />
              </button>
            </span>
          )
        })}
      </div>
      <label className="sr-only" htmlFor={`${id}-search`}>
        Buscar autor
      </label>
      <div className="flex items-center gap-2 rounded-md bg-white px-3 py-2 ring-1 ring-line-soft focus-within:ring-2 focus-within:ring-primary">
        <Search className="size-4 text-ink-secondary" aria-hidden />
        <input
          id={`${id}-search`}
          value={text}
          list={listId}
          onChange={(e) => {
            const next = e.target.value
            const inputType = (e.nativeEvent as InputEvent).inputType
            if (filtered.some((user) => user.name === next) && (inputType === undefined || inputType === 'insertReplacementText')) addAuthor(next)
            else setText(next)
          }}
          onKeyDown={onKeyDown}
          onBlur={() => text && addAuthor(text)}
          placeholder={authorIds.length === 0 ? 'Buscar autor y presionar Enter' : 'Agregar otro autor'}
          className="h-7 min-w-32 flex-1 border-0 bg-transparent px-0 text-sm text-ink placeholder:text-ink-muted no-focus-halo focus:outline-none"
        />
        <datalist id={listId}>
          {filtered.slice(0, 8).map((user) => (
            <option key={user.id} value={user.name} />
          ))}
        </datalist>
      </div>
      <p className="text-xs text-ink-secondary">Buscá por nombre y agregá solo las firmas que quieras mostrar.</p>
    </div>
  )
}

export function LiveblogPanel({ note, onChange, onPublishEntry, hasEmbed }: { note: Note; onChange: (liveblog: NoteLiveblog) => void; onPublishEntry?: (liveblog: NoteLiveblog) => Promise<boolean>; hasEmbed: boolean }) {
  const { users, usersById } = useUsuarios()
  const toast = useToast()
  const [open, setOpen] = useState<string | null>(null)
  const [updatesOpen, setUpdatesOpen] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, LiveblogEntry>>({})
  const cardRefs = useRef<Record<string, HTMLLIElement | null>>({})
  const liveblog = useMemo<NoteLiveblog>(() => normalizeLiveblog(note.liveblog) ?? { kind: 'general', status: 'live', startsAt: '', endsAt: '', location: '', virtualUrl: '', homeTeam: '', awayTeam: '', palette: LIVEBLOG_DEFAULT_PALETTE, entries: [] }, [note.liveblog])
  const availableAuthors = useMemo(() => users.filter((user) => user.status !== 'bloqueado'), [users])
  const sorted = liveblogEntries({ contentType: 'liveblog', liveblog })
  const [updatesMode, setUpdatesMode] = useState<'current' | 'create'>(sorted.length > 0 ? 'current' : 'create')
  const scrollToEntry = (entryId: string) => {
    if (typeof window === 'undefined') return
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        cardRefs.current[entryId]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    })
  }
  const update = (patch: Partial<NoteLiveblog>) => {
    const next = { ...liveblog, ...patch }
    onChange(next)
    return next
  }
  const createEntry = (status: LiveblogEntryStatus): LiveblogEntry => {
    const now = new Date().toISOString()
    const authorIds: string[] = []
    return { id: uid('live'), headline: '', body: emptyDoc(), publishedAt: now, updatedAt: now, authorIds, authorId: authorIds[0] ?? '', status, pinToTop: false }
  }
  const add = (status: LiveblogEntryStatus, source = liveblog) => {
    const entry = createEntry(status)
    onChange({ ...source, entries: [entry, ...source.entries] })
    setDrafts((current) => ({ ...current, [entry.id]: entry }))
    setOpen(entry.id)
    setUpdatesMode('current')
    scrollToEntry(entry.id)
    return entry
  }
  const remove = (id: string) => {
    update({ entries: liveblog.entries.filter((entry) => entry.id !== id) })
    setDrafts((current) => {
      const next = { ...current }
      delete next[id]
      return next
    })
  }
  const ensureDraft = (entry: LiveblogEntry): LiveblogEntry => drafts[entry.id] ?? entry
  const setDraft = (entry: LiveblogEntry) => setDrafts((current) => ({ ...current, [entry.id]: entry }))
  const patchDraft = (entry: LiveblogEntry, patch: Partial<LiveblogEntry>) => {
    const current = ensureDraft(entry)
    setDraft({
      ...current,
      ...patch,
      headline: typeof patch.headline === 'string' ? patch.headline.slice(0, LIVEBLOG_LIMITS.headline) : current.headline,
      updatedAt: new Date().toISOString(),
    })
  }
  const saveDraft = async (entry: LiveblogEntry, nextStatus?: LiveblogEntryStatus, publishNow = false) => {
    const current = ensureDraft(entry)
    const now = new Date().toISOString()
    const authorIds = liveblogEntryAuthorIds(current)
    const saved: LiveblogEntry = {
      ...current,
      headline: current.headline.trim().slice(0, LIVEBLOG_LIMITS.headline),
      authorIds,
      authorId: authorIds[0] ?? '',
      status: nextStatus ?? current.status,
      publishedAt: current.publishedAt || now,
      updatedAt: now,
    }
    const nextLiveblog = { ...liveblog, entries: liveblog.entries.map((item) => (item.id === entry.id ? saved : item)) }
    onChange(nextLiveblog)
    setDraft(saved)
    if (publishNow && onPublishEntry) {
      const ok = await onPublishEntry(nextLiveblog)
      if (!ok) return
      setOpen(null)
      add('published', nextLiveblog)
      return
    }
    scrollToEntry(saved.id)
    toast.success((nextStatus ?? current.status) === 'published' ? 'Actualización guardada y publicada.' : 'Actualización guardada.')
  }
  const toggleOpen = (entry: LiveblogEntry) => {
    const expanded = open === entry.id
    if (expanded) {
      setOpen(null)
      return
    }
    if (!drafts[entry.id]) setDraft(entry)
    setOpen(entry.id)
  }

  return (
    <section className="space-y-4 rounded-lg border border-line-soft bg-white p-4 shadow-sm" data-testid="liveblog-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-ink">Liveblog</h2>
          <p className="mt-1 text-xs text-ink-secondary">Configurá la cobertura en vivo y cargá actualizaciones rápidas. El timeline puede ir dentro del cuerpo o, si no lo insertás, sale al final de la nota.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setUpdatesOpen(true)} data-testid="liveblog-open-updates">
            Gestionar actualizaciones
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        {!hasEmbed && <Notice tone="info">Todavía no insertaste el bloque del liveblog dentro del cuerpo. Mientras tanto, el sitio lo va a mostrar automáticamente al final de la nota.</Notice>}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="space-y-4 rounded-lg border border-line-soft bg-canvas/40 p-4">
            <div>
              <h3 className="text-sm font-semibold text-ink">Configuración del liveblog</h3>
              <p className="mt-1 text-xs text-ink-secondary">Definí el tipo de cobertura y sus datos básicos para enriquecer el marcado SEO de la página.</p>
            </div>

            <div className="grid gap-4 @[42rem]:grid-cols-3">
              <Field label="Estado de cobertura" htmlFor="liveblog-status">
                <Select id="liveblog-status" value={liveblog.status} onChange={(e) => update({ status: e.target.value as NoteLiveblog['status'] })}>
                  {LIVEBLOG_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {liveblogStatusLabel(status)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Inicio de cobertura" htmlFor="liveblog-startsAt">
                <TextInput id="liveblog-startsAt" type="datetime-local" value={toLocalInput(liveblog.startsAt)} onChange={(e) => update({ startsAt: fromLocalInput(e.target.value) })} />
              </Field>
              <Field label="Tipo de liveblog" htmlFor="liveblog-kind">
                <Select id="liveblog-kind" value={liveblog.kind} onChange={(e) => update({ kind: e.target.value as NoteLiveblog['kind'] })}>
                  {LIVEBLOG_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {liveblogKindLabel(kind)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            {liveblog.kind === 'evento_virtual' ? (
              <Field label="URL del evento" htmlFor="liveblog-virtual-url" hint="Ej.: streaming, sala virtual o página oficial del evento. Se publica como `VirtualLocation` en el schema.">
                <TextInput id="liveblog-virtual-url" type="url" value={liveblog.virtualUrl} onChange={(e) => update({ virtualUrl: e.target.value })} placeholder="https://..." />
              </Field>
            ) : (
              <Field label="Ubicación" htmlFor="liveblog-location" hint="Ej.: Estadio Centenario, Montevideo. Se usa en el marcado estructurado.">
                <TextInput id="liveblog-location" value={liveblog.location} onChange={(e) => update({ location: e.target.value })} />
              </Field>
            )}

            {liveblog.kind === 'deportivo' && (
              <div className="grid gap-4 @[42rem]:grid-cols-2">
                <Field label="Equipo local" htmlFor="liveblog-home-team" hint="Se publica como `homeTeam` en el schema `SportsEvent`.">
                  <TextInput id="liveblog-home-team" value={liveblog.homeTeam} onChange={(e) => update({ homeTeam: e.target.value })} />
                </Field>
                <Field label="Equipo visitante" htmlFor="liveblog-away-team" hint="Se publica como `awayTeam` en el schema `SportsEvent`.">
                  <TextInput id="liveblog-away-team" value={liveblog.awayTeam} onChange={(e) => update({ awayTeam: e.target.value })} />
                </Field>
              </div>
            )}
          </div>

          <div className="space-y-4 rounded-lg border border-line-soft bg-canvas/40 p-4">
            <div>
              <h3 className="text-sm font-semibold text-ink">Estilo</h3>
              <p className="mt-1 text-xs text-ink-secondary">Colores del timeline para esta cobertura.</p>
            </div>
            <ColorInput label="Color principal" value={liveblog.palette.accent} onChange={(accent) => update({ palette: { ...liveblog.palette, accent } })} />
            <ColorInput label="Fondo suave" value={liveblog.palette.soft} onChange={(soft) => update({ palette: { ...liveblog.palette, soft } })} />
          </div>
        </div>
      </div>

      <Modal
        open={updatesOpen}
        onClose={() => setUpdatesOpen(false)}
        title="Gestión de actualizaciones"
        subtitle="Revisá las entradas ya cargadas o creá una nueva sin mezclar esta tarea con la configuración general del liveblog."
        width="xl"
        footer={<Button onClick={() => setUpdatesOpen(false)}>Cerrar</Button>}
      >
        <div className="space-y-4">
          <div className="inline-flex rounded-md bg-hover p-0.5">
            <button
              type="button"
              onClick={() => setUpdatesMode('current')}
              className={`rounded px-3 py-1.5 text-sm font-medium ${updatesMode === 'current' ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
            >
              Ver actuales
            </button>
            <button
              type="button"
              onClick={() => setUpdatesMode('create')}
              className={`rounded px-3 py-1.5 text-sm font-medium ${updatesMode === 'create' ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
            >
              Crear nueva
            </button>
          </div>

          {updatesMode === 'create' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <button type="button" onClick={() => add('published')} className="rounded-lg border border-line-soft bg-white p-4 text-left hover:border-primary/30 hover:bg-primary-soft/20" data-testid="liveblog-add-published">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                  <Plus className="size-4" aria-hidden />
                  Nueva entrada
                </span>
                <p className="mt-1 text-xs text-ink-secondary">Crea una actualización lista para salir en la cobertura.</p>
              </button>
              <button type="button" onClick={() => add('draft')} className="rounded-lg border border-line-soft bg-white p-4 text-left hover:border-primary/30 hover:bg-primary-soft/20" data-testid="liveblog-add-draft">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                  <Plus className="size-4" aria-hidden />
                  Nuevo borrador
                </span>
                <p className="mt-1 text-xs text-ink-secondary">Crea una actualización para completarla antes de publicarla.</p>
              </button>
            </div>
          ) : sorted.length === 0 ? (
            <p className="rounded-md bg-canvas px-3 py-3 text-sm text-ink-secondary">Todavía no hay entradas cargadas. Cambiá a “Crear nueva” para arrancar con la primera actualización.</p>
          ) : (
            <div className="space-y-3">
              <div>
                <h4 className="text-sm font-semibold text-ink">Actualizaciones cargadas</h4>
                <p className="mt-1 text-xs text-ink-secondary">
                  {sorted.length} {sorted.length === 1 ? 'entrada' : 'entradas'} en esta cobertura.
                </p>
              </div>
              <ol className="space-y-3">
                {sorted.map((entry) => {
                  const expanded = open === entry.id
                  const current = ensureDraft(entry)
                  const authorIds = liveblogEntryAuthorIds(current)
                  const authorNames = authorIds.map((id) => usersById.get(id)?.name).filter((name): name is string => Boolean(name))
                  const byline = liveblogByline(authorNames)
                  return (
                    <li key={entry.id} ref={(node) => { cardRefs.current[entry.id] = node }} className="rounded-lg bg-white ring-1 ring-line-soft scroll-mt-4" data-testid={`liveblog-card-${entry.id}`}>
                      <div className="flex items-center gap-2 px-3 py-2">
                        <button type="button" onClick={() => toggleOpen(entry)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                          {expanded ? <ChevronDown className="size-4 text-ink-secondary" aria-hidden /> : <ChevronRight className="size-4 text-ink-secondary" aria-hidden />}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-sm font-semibold text-ink">{current.headline || 'Actualización sin título'}</span>
                              <Badge className="bg-hover text-ink-secondary ring-line-soft">{liveblogEntryStatusLabel(current.status)}</Badge>
                              {current.pinToTop && <Badge className="bg-primary-soft text-primary ring-0">Destacada</Badge>}
                            </div>
                            <p className="text-xs text-ink-secondary">
                              {liveblogDateTime(current.publishedAt)}
                              {byline && ` · ${byline}`}
                            </p>
                          </div>
                        </button>
                        <IconButton label="Eliminar actualización" onClick={() => remove(entry.id)}>
                          <Trash2 className="size-4" />
                        </IconButton>
                      </div>
                      {expanded && (
                        <div className="space-y-4 border-t border-line-soft p-3">
                          <div className="grid gap-4 @[42rem]:grid-cols-2">
                            <Field label="Título breve" htmlFor={`liveblog-headline-${entry.id}`} hint="Opcional. Si lo dejás vacío, se muestra solo la hora y el cuerpo.">
                              <TextInput id={`liveblog-headline-${entry.id}`} value={current.headline} onChange={(e) => patchDraft(entry, { headline: e.target.value })} />
                            </Field>
                            <Field label="Estado de la actualización" htmlFor={`liveblog-entry-status-${entry.id}`}>
                              <Select id={`liveblog-entry-status-${entry.id}`} value={current.status} onChange={(e) => patchDraft(entry, { status: e.target.value as LiveblogEntryStatus })}>
                                {LIVEBLOG_ENTRY_STATUSES.map((status) => (
                                  <option key={status} value={status}>
                                    {liveblogEntryStatusLabel(status)}
                                  </option>
                                ))}
                              </Select>
                            </Field>
                          </div>
                          <div className="grid gap-4 @[42rem]:grid-cols-2">
                            <Field label="Fecha y hora" htmlFor={`liveblog-entry-date-${entry.id}`}>
                              <TextInput id={`liveblog-entry-date-${entry.id}`} type="datetime-local" value={toLocalInput(current.publishedAt)} onChange={(e) => patchDraft(entry, { publishedAt: fromLocalInput(e.target.value) || current.publishedAt })} />
                            </Field>
                            <Field label="Firmas de la actualización" htmlFor={`liveblog-entry-authors-${entry.id}`} hint="Si no marcás ninguna, esta actualización sale sin firma.">
                              <div className="space-y-2">
                                <EntryAuthorPicker
                                  id={`liveblog-entry-authors-${entry.id}`}
                                  authorIds={authorIds}
                                  availableAuthors={availableAuthors.map((user) => ({ id: user.id, name: user.name }))}
                                  usersById={usersById}
                                  onChange={(nextAuthorIds) => patchDraft(entry, { authorIds: nextAuthorIds, authorId: nextAuthorIds[0] ?? '' })}
                                />
                                {byline && <Badge className="bg-hover text-ink-secondary ring-line-soft">{byline}</Badge>}
                              </div>
                            </Field>
                          </div>
                          <Checkbox label="Destacar arriba del timeline" checked={current.pinToTop} onChange={(e) => patchDraft(entry, { pinToTop: e.target.checked })} />
                          <RichTextEditor id={`liveblog-body-${entry.id}`} value={current.body} onChange={(body) => patchDraft(entry, { body })} />
                          <div className="flex flex-wrap justify-end gap-2">
                            <Button variant="ghost" onClick={() => void saveDraft(entry, current.status)}>
                              <Check className="size-4" aria-hidden /> {current.status === 'published' ? 'Guardar cambios' : current.status === 'retracted' ? 'Guardar retirada' : 'Guardar borrador'}
                            </Button>
                            <Button variant="primary" onClick={() => void saveDraft(entry, 'published', true)}>
                              <Send className="size-4" aria-hidden /> Guardar y publicar
                            </Button>
                          </div>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ol>
            </div>
          )}
        </div>
      </Modal>
    </section>
  )
}
