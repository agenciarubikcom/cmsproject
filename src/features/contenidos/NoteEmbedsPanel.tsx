// Editor de los bloques insertados en una nota (ADR 0009): agregar, ubicar después de un párrafo,
// ordenar, configurar y quitar. Edita `note.embeds`; el cuerpo editorial no se toca.
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button, IconButton } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { Field, Select, TextInput } from '../../components/ui/Field'
import { uid } from '../../lib/ids'
import { useBanners } from '../banners/bannersStoreContext'
import { anchorIds, createEmbed, EMBED_TYPES, embedResult, MAX_EMBEDS, normalizeEmbeds, paragraphExcerpts } from './embeds'
import { useSelectionOptions } from '../taxonomy/useSelectionOptions'
import { SelectionEditor } from './SelectionEditor'
import type { Note, NoteEmbed, NoteEmbedType } from './types'

interface Props {
  note: Note
  notes: Note[]
  onChange: (embeds: NoteEmbed[]) => void
  /** Bloque desplegado (lo controla la página: “Configurar” desde la marca del texto lo abre). */
  open: string | null
  onOpen: (id: string | null) => void
  /** Pone o mueve la marca del bloque al cursor del texto. */
  onPlaceAtCursor: (id: string) => void
  /** Quita la marca del bloque del texto (al quitar el bloque o ubicarlo después de un párrafo). */
  onRemoveAnchor: (id: string) => void
}

export function NoteEmbedsPanel({ note, notes, onChange, open, onOpen: setOpen, onPlaceAtCursor, onRemoveAnchor }: Props) {
  const embeds = normalizeEmbeds(note.embeds)
  const { positions } = useBanners()
  const confirm = useConfirm()
  const [newType, setNewType] = useState<NoteEmbedType>('relacionadas')
  const excerpts = paragraphExcerpts(note.body)
  const anchors = anchorIds(note.body)
  const { options } = useSelectionOptions()
  const others = useMemo(() => notes.filter((n) => n.id !== note.id).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)), [notes, note.id])
  const hasLiveblog = embeds.some((embed) => embed.type === 'liveblog')

  const update = (id: string, patch: Partial<NoteEmbed>) => onChange(embeds.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  const move = (i: number, delta: -1 | 1) => {
    const next = [...embeds]
    const [it] = next.splice(i, 1)
    next.splice(i + delta, 0, it)
    onChange(next)
  }
  const add = () => {
    const embed = createEmbed(newType, uid('emb'), Math.min(1, excerpts.length))
    onChange([...embeds, embed])
    setOpen(embed.id)
  }

  return (
    <section className="space-y-3 rounded-lg border border-line-soft bg-white p-4 shadow-sm" aria-label="Bloques insertados" data-testid="embeds-panel">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ink">Bloques insertados en la nota</h2>
        <span className="text-[11px] text-ink-secondary">
          {embeds.length} de {MAX_EMBEDS} · se guardan aparte del texto
        </span>
      </div>
      {embeds.length === 0 && <p className="text-xs text-ink-secondary">Sin bloques. Podés insertar noticias relacionadas, de la misma sección o del mismo autor, o un banner: después de un párrafo (acá) o donde está el cursor (botón “Insertar bloque en el cursor” de la barra del texto).</p>}
      <ol className="space-y-2">
        {embeds.map((e, i) => {
          const expanded = open === e.id
          const result = e.type === 'banner' ? null : embedResult(e, note, notes)
          const anchorCount = anchors.filter((a) => a === e.id).length
          const where =
            e.placement === 'texto'
              ? anchorCount
                ? 'en el texto'
                : 'falta la marca en el texto'
              : e.afterParagraph === 0
                ? 'al inicio'
                : e.afterParagraph > excerpts.length
                  ? 'al final'
                  : `después del párrafo ${e.afterParagraph}`
          return (
            <li key={e.id} id={`embed-card-${e.id}`} className="scroll-mt-20 rounded-md ring-1 ring-line-soft" data-testid={`embed-card-${i}`} data-embed-id={e.id}>
              <div className="flex items-center gap-1.5 px-2 py-1.5">
                <button type="button" onClick={() => setOpen(expanded ? null : e.id)} aria-expanded={expanded} className="flex min-w-0 flex-1 items-center gap-1.5 rounded px-1 py-0.5 text-left hover:bg-hover" data-testid={`embed-toggle-${i}`}>
                  {expanded ? <ChevronDown className="size-4 shrink-0 text-ink-secondary" aria-hidden /> : <ChevronRight className="size-4 shrink-0 text-ink-secondary" aria-hidden />}
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink">{e.title || EMBED_TYPES[e.type].label}</span>
                    <span className="block truncate text-[11px] text-ink-secondary">
                      {EMBED_TYPES[e.type].label} · {where}
                      {result && ` · ${result.items.length} ${result.items.length === 1 ? 'noticia' : 'noticias'}`}
                      {e.type === 'banner' && ` · ${positions.find((p) => p.id === e.positionId)?.name ?? 'sin posición'}`}
                    </span>
                  </span>
                </button>
                <IconButton label="Subir bloque" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp className="size-4" />
                </IconButton>
                <IconButton label="Bajar bloque" disabled={i === embeds.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown className="size-4" />
                </IconButton>
                <IconButton
                  label={`Quitar ${e.title || EMBED_TYPES[e.type].label}`}
                  onClick={async () => {
                    const ok = await confirm({ title: 'Quitar bloque', message: `Se quita “${e.title || EMBED_TYPES[e.type].label}” de la nota. El texto no cambia.`, confirmLabel: 'Quitar' })
                    if (!ok) return
                    onChange(embeds.filter((x) => x.id !== e.id))
                    if (e.placement === 'texto') onRemoveAnchor(e.id)
                  }}
                >
                  <Trash2 className="size-4" />
                </IconButton>
              </div>
              {expanded && (
                <div className="space-y-4 border-t border-line-soft p-3" data-testid={`embed-editor-${i}`}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Título del bloque" htmlFor={`emb-${e.id}-title`} hint="Vacío: sin título.">
                      <TextInput id={`emb-${e.id}-title`} value={e.title} maxLength={80} onChange={(ev) => update(e.id, { title: ev.target.value })} data-testid={`embed-title-${i}`} />
                    </Field>
                    <Field
                      label="Ubicación"
                      htmlFor={`emb-${e.id}-pos`}
                      hint={
                        e.placement === 'texto'
                          ? 'Va donde está su marca en el texto: arrastrala para moverla, o poné el cursor y elegí “Mover al cursor”.'
                          : excerpts.length === 0
                            ? 'La nota todavía no tiene párrafos: el bloque va al final.'
                            : 'O poné el cursor en el texto y elegí “En el cursor del texto”.'
                      }
                    >
                      <Select
                        id={`emb-${e.id}-pos`}
                        value={e.placement === 'texto' ? 'texto' : String(Math.min(e.afterParagraph, excerpts.length + 1))}
                        onChange={(ev) => {
                          const v = ev.target.value
                          if (v === 'texto') return
                          if (v === 'cursor') {
                            update(e.id, { placement: 'texto' })
                            onPlaceAtCursor(e.id)
                            return
                          }
                          update(e.id, { placement: 'parrafo', afterParagraph: Number(v) })
                          if (e.placement === 'texto') onRemoveAnchor(e.id)
                        }}
                        data-testid={`embed-position-${i}`}
                      >
                        {e.placement === 'texto' && <option value="texto">{anchorCount ? 'En el texto, donde está la marca' : 'En el texto (falta la marca)'}</option>}
                        <option value="cursor">{e.placement === 'texto' ? 'Mover al cursor del texto' : 'En el cursor del texto'}</option>
                        <option value={0}>Al inicio (antes del primer párrafo)</option>
                        {excerpts.map((x, p) => (
                          <option key={p} value={p + 1}>
                            Después del párrafo {p + 1}: {x}
                          </option>
                        ))}
                        <option value={excerpts.length + 1}>Al final</option>
                      </Select>
                    </Field>
                  </div>
                  {e.placement === 'texto' && anchorCount === 0 && (
                    <p className="rounded-md bg-warning-soft px-2.5 py-1.5 text-xs text-warning-ink" data-testid={`embed-orphan-${i}`}>
                      La marca de este bloque se borró del texto, así que no se muestra. Poné el cursor donde lo querés y elegí “Mover al cursor del texto”, o ubicalo después de un párrafo.
                    </p>
                  )}
                  {anchorCount > 1 && <p className="rounded-md bg-warning-soft px-2.5 py-1.5 text-xs text-warning-ink">La marca está {anchorCount} veces en el texto: se muestra solo en la primera.</p>}
                  {e.type === 'banner' ? (
                    <Field label="Posición publicitaria" htmlFor={`emb-${e.id}-banner`} hint="Las posiciones se crean en el módulo Banners. El código no se ejecuta en el panel.">
                      <Select id={`emb-${e.id}-banner`} value={e.positionId} onChange={(ev) => update(e.id, { positionId: ev.target.value })} data-testid={`embed-banner-${i}`}>
                        <option value="">Elegí una posición…</option>
                        {positions.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                            {p.enabled ? '' : ' · desactivada'}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  ) : e.type === 'liveblog' ? (
                    <p className="rounded-md bg-canvas px-3 py-2 text-xs text-ink-secondary">
                      Este bloque muestra el timeline de la cobertura en vivo de la nota. Las actualizaciones, el estado y los colores se editan en el panel “Liveblog”. Si no lo insertás en el cuerpo, el sitio lo muestra al final de la nota.
                    </p>
                  ) : (
                    <>
                      <p className="text-xs text-ink-secondary">{EMBED_TYPES[e.type].help} “La de la nota” toma la sección, el autor o los tags de esta nota; la propia nota nunca se repite.</p>
                      <SelectionEditor
                        idPrefix={`emb-${i}`}
                        value={e.selection}
                        onChange={(selection) => update(e.id, { selection })}
                        options={options}
                        context={{ section: 'La sección de la nota', author: 'El autor de la nota', tags: 'Los tags de la nota' }}
                        pinnedCount={e.pinned.length}
                        limitLabel="Cantidad de noticias"
                      />
                      {e.selection.mode !== 'automatico' && (
                        <div>
                          <p className="mb-1 text-xs font-semibold text-ink-2">Noticias fijadas (en este orden)</p>
                          <ol className="mb-2 space-y-1" data-testid={`embed-pinned-${i}`}>
                            {e.pinned.map((id, k) => (
                              <li key={id} className="flex items-center gap-1.5 rounded bg-canvas px-2 py-1 text-xs">
                                <span className="w-4 text-right text-ink-secondary">{k + 1}</span>
                                <span className="min-w-0 flex-1 truncate text-ink">{notes.find((n) => n.id === id)?.title ?? '(noticia eliminada)'}</span>
                                <IconButton label="Quitar noticia fijada" onClick={() => update(e.id, { pinned: e.pinned.filter((x) => x !== id) })}>
                                  <X className="size-3.5" />
                                </IconButton>
                              </li>
                            ))}
                          </ol>
                          <Select value="" onChange={(ev) => ev.target.value && update(e.id, { pinned: [...e.pinned, ev.target.value] })} aria-label="Fijar una noticia" className="h-9 text-xs" data-testid={`embed-pin-${i}`}>
                            <option value="">Fijar una noticia…</option>
                            {others
                              .filter((n) => !e.pinned.includes(n.id))
                              .map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.title || 'Sin título'} ({n.section})
                                </option>
                              ))}
                          </Select>
                        </div>
                      )}
                      {result && (
                        <div className="rounded-md bg-canvas p-2.5 text-xs" data-testid={`embed-result-${i}`}>
                          <p className="mb-1 font-semibold text-ink">
                            Resultado ahora (solo publicadas): {result.items.length} de {e.selection.limit}
                          </p>
                          {result.items.length < e.selection.limit && (
                            <p className="mb-1.5 text-warning-ink" data-testid={`embed-short-${i}`}>
                              Pediste {e.selection.limit} y hoy {result.items.length === 1 ? 'cumple 1 noticia' : `cumplen ${result.items.length} noticias`}: no hay más publicadas con estos filtros
                              {e.type === 'relacionadas' ? ' (comparten algún tag con esta nota)' : ''}.
                              {!e.selection.fillWithLatest && e.selection.mode !== 'manual' && ' Podés ampliar los filtros o marcar “completar con las últimas publicadas”.'}
                            </p>
                          )}
                          {result.items.length === 0 ? (
                            <p className="text-ink-secondary">Ninguna noticia cumple la configuración: en la nota se muestra un aviso vacío, sin errores.</p>
                          ) : (
                            <ol className="list-decimal space-y-0.5 pl-5">
                              {result.items.map(({ note: n, pinned, filler }) => (
                                <li key={n.id} className="text-ink" data-testid={`embed-result-item-${i}`}>
                                  {n.title} <span className="text-ink-secondary">· {pinned ? 'fijada' : filler ? 'para completar' : 'auto'}</span>
                                </li>
                              ))}
                            </ol>
                          )}
                          {result.skipped.map((s) => (
                            <p key={s.noteId} className="mt-0.5 text-warning-ink">
                              No se muestra “{notes.find((n) => n.id === s.noteId)?.title ?? s.noteId}”: {s.reason}.
                            </p>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ol>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-56 flex-1">
          <span className="mb-1 block text-[11px] font-semibold text-ink-secondary">Tipo de bloque</span>
          <Select value={newType} onChange={(e) => setNewType(e.target.value as NoteEmbedType)} data-testid="embed-new-type">
            {(Object.keys(EMBED_TYPES) as NoteEmbedType[]).map((t) => (
              <option key={t} value={t} disabled={t === 'liveblog' && hasLiveblog}>
                {EMBED_TYPES[t].label}
              </option>
            ))}
          </Select>
        </label>
        <Button onClick={add} disabled={embeds.length >= MAX_EMBEDS || (newType === 'liveblog' && hasLiveblog)} data-testid="embed-add">
          <Plus className="size-4" aria-hidden /> Insertar bloque
        </Button>
      </div>
    </section>
  )
}
