import type { CSSProperties } from 'react'
import { ChevronRight, Copy, Link2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Field'
import { useToast } from '../../components/ui/toastContext'
import { useNow } from '../../lib/useNow'
import { useSettings } from '../general/settingsStoreContext'
import { notePath } from '../general/site/surface'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import { useUsuarios } from '../usuarios/usuariosStoreContext'
import { liveblogByline, liveblogEntries, liveblogEntryAnchorId, liveblogEntryAuthorIds, liveblogEntryStatusLabel, liveblogHumanDateLabel, liveblogTime, publishedLiveblogEntries } from './liveblog'
import { RichTextView } from './RichTextView'
import type { Note } from './types'
import { siteBase } from '../../site/seo'
import { SHARE_LABELS, shareUrls, ShareIcon } from './shareLinks'

function liveblogShareBase(canonicalBase: string): string {
  const configured = import.meta.env.VITE_SITE_URL as string | undefined
  if (configured) return configured.replace(/\/+$/, '')
  if (typeof window === 'undefined') return canonicalBase
  if (window.location.port === '5173') return `${window.location.protocol}//${window.location.hostname}:5175`
  return window.location.origin
}

function ShareChip({ href, label, className, children }: { href: string; label: string; className: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ease-out ${className}`}
    >
      {children}
    </a>
  )
}

export function LiveblogEmbedView({ note, editor = false }: { note: Note; editor?: boolean }) {
  const { usersById } = useUsuarios()
  const { categories } = useTaxonomy()
  const { saved: settings } = useSettings()
  const toast = useToast()
  const [openShare, setOpenShare] = useState<string | null>(null)
  const now = useNow()
  if (note.contentType !== 'liveblog') return editor ? <p className="rounded-md bg-canvas px-3 py-2 text-xs text-ink-secondary">El bloque de liveblog solo se muestra cuando la nota está marcada como cobertura en vivo.</p> : null
  const entries = editor ? liveblogEntries(note) : publishedLiveblogEntries(note)
  const liveblog = note.liveblog
  if (!liveblog) return editor ? <p className="rounded-md bg-canvas px-3 py-2 text-xs text-ink-secondary">Todavía no hay configuración de liveblog para esta nota.</p> : null
  const vars = {
    '--lb-accent': liveblog.palette.accent,
    '--lb-soft': liveblog.palette.soft,
    '--lb-text': liveblog.palette.text,
  } as CSSProperties
  const latestEntryId =
    entries.reduce<{ id: string; time: number } | null>((latest, entry) => {
      const time = Date.parse(entry.publishedAt)
      return !latest || time > latest.time ? { id: entry.id, time } : latest
    }, null)?.id ?? null
  const entryUrl = (entryId: string) => `${liveblogShareBase(siteBase(settings))}${notePath(note, categories)}#${liveblogEntryAnchorId(entryId)}`
  const copyEntry = async (entryId: string) => {
    const url = entryUrl(entryId)
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url)
        toast.success('Enlace de la actualización copiado.')
        return
      }
    } catch {
      toast.error('No se pudo compartir esta actualización.')
      return
    }
    toast.info(url)
  }
  return (
    <section className="not-prose my-8" style={vars} data-testid="liveblog-embed" data-liveblog-status={liveblog.status}>
      {entries.length === 0 ? (
        <p className="text-sm text-ink-secondary">{editor ? 'Todavía no hay actualizaciones listas para mostrar.' : 'Esta cobertura todavía no tiene actualizaciones publicadas.'}</p>
      ) : (
        <ol className="m-0 list-none space-y-5 p-0" data-testid="liveblog-list">
          {entries.map((entry, index) => {
            const authorIds = liveblogEntryAuthorIds(entry)
            const bylineNames = authorIds.map((id) => usersById.get(id)?.name).filter((name): name is string => Boolean(name))
            const byline = liveblogByline(bylineNames)
            return (
              <li id={liveblogEntryAnchorId(entry.id)} key={entry.id} className="grid scroll-mt-24 items-start grid-cols-[4rem_1.25rem_minmax(0,1fr)] gap-3 sm:grid-cols-[4.75rem_1.5rem_minmax(0,1fr)] sm:gap-4" data-testid={`liveblog-entry-${entry.id}`}>
                <div className="text-right">
                  <div className="text-base font-extrabold tabular-nums text-[var(--lb-accent)]">{liveblogTime(entry.publishedAt)}</div>
                  <div className="mt-1 text-[11px] leading-tight text-ink-secondary">{liveblogHumanDateLabel(entry.publishedAt, now)}</div>
                </div>

                <div className="relative self-stretch flex justify-center">
                  <span className={`absolute left-1/2 w-px -translate-x-1/2 bg-[var(--lb-soft)] ${index === 0 ? 'top-2.5' : '-top-5'} ${index === entries.length - 1 ? 'bottom-0' : '-bottom-5'}`} aria-hidden />
                  {entry.id === latestEntryId && !editor ? (
                    <>
                      <span className="absolute top-0.5 size-3 rounded-full bg-[var(--lb-accent)]/35 animate-ping" aria-hidden />
                      <span className="absolute top-0.5 size-3 rounded-full border-2 border-[var(--lb-accent)] bg-white shadow-[0_0_0_4px_var(--lb-soft)] animate-pulse" aria-hidden />
                    </>
                  ) : (
                    <span className="absolute top-1.5 size-2 rounded-full bg-[var(--lb-accent)]" aria-hidden />
                  )}
                </div>

                <article className="min-w-0 pb-1">
                  <div className="flex flex-wrap items-start gap-2">
                    {entry.headline && <h3 className="min-w-0 flex-1 font-site-heading text-lg leading-snug font-bold text-site-text">{entry.headline}</h3>}
                    <div className="flex flex-wrap gap-2">
                      {editor && <Badge className="bg-hover text-ink-secondary ring-line-soft">{liveblogEntryStatusLabel(entry.status)}</Badge>}
                      {entry.pinToTop && <Badge className="bg-[var(--lb-soft)] text-[var(--lb-text)] ring-0">Destacada</Badge>}
                    </div>
                  </div>
                  <div className="mt-3">
                    <RichTextView doc={entry.body} className="rich-text-article" />
                  </div>
                  {byline && <div className="mt-4 text-xs font-medium text-ink-secondary">{byline}</div>}
                  {!editor && (
                    <div className={`${byline ? 'mt-3' : 'mt-4'}`}>
                      <div
                        className="flex items-center gap-2"
                        onMouseEnter={() => setOpenShare(entry.id)}
                        onMouseLeave={() => setOpenShare((current) => (current === entry.id ? null : current))}
                        onFocusCapture={() => setOpenShare(entry.id)}
                        onBlurCapture={(event) => {
                          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                            setOpenShare((current) => (current === entry.id ? null : current))
                          }
                        }}
                      >
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setOpenShare((current) => (current === entry.id ? null : entry.id))}
                          aria-expanded={openShare === entry.id}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-line-soft px-3 py-2 text-xs font-semibold text-ink-secondary transition-all duration-300 hover:border-[var(--lb-accent)]/35 hover:bg-[var(--lb-soft)]/45 hover:text-[var(--lb-accent)]"
                        >
                          <Link2 className="size-3.5" aria-hidden />
                          Compartir
                          <ChevronRight className={`size-3.5 transition-transform duration-300 ${openShare === entry.id ? 'rotate-180' : 'rotate-0'}`} aria-hidden />
                        </Button>
                        <div
                          className={`min-w-0 overflow-hidden transition-all duration-300 ease-out ${openShare === entry.id ? 'max-w-[22rem] translate-x-0 opacity-100' : 'pointer-events-none max-w-0 -translate-x-3 opacity-0'}`}
                          aria-hidden={openShare === entry.id ? undefined : true}
                        >
                          <div className="flex items-center gap-2 whitespace-nowrap pl-1">
                            <ShareChip href={shareUrls(entryUrl(entry.id), entry.headline || note.title).whatsapp} label={SHARE_LABELS.whatsapp} className="border-line-soft text-ink-secondary hover:border-[#25d366]/45 hover:bg-[#25d366]/10 hover:text-[#25d366]">
                              <ShareIcon target="whatsapp" />
                            </ShareChip>
                            <ShareChip href={shareUrls(entryUrl(entry.id), entry.headline || note.title).facebook} label={SHARE_LABELS.facebook} className="border-line-soft text-ink-secondary hover:border-[#1877f2]/45 hover:bg-[#1877f2]/10 hover:text-[#1877f2]">
                              <ShareIcon target="facebook" />
                            </ShareChip>
                            <ShareChip href={shareUrls(entryUrl(entry.id), entry.headline || note.title).x} label={SHARE_LABELS.x} className="border-line-soft text-ink-secondary hover:border-ink/25 hover:bg-hover hover:text-ink">
                              <ShareIcon target="x" />
                            </ShareChip>
                            <ShareChip href={shareUrls(entryUrl(entry.id), entry.headline || note.title).telegram} label={SHARE_LABELS.telegram} className="border-line-soft text-ink-secondary hover:border-[#229ed9]/45 hover:bg-[#229ed9]/10 hover:text-[#229ed9]">
                              <ShareIcon target="telegram" />
                            </ShareChip>
                            <button
                              type="button"
                              onClick={() => void copyEntry(entry.id)}
                              aria-label="Copiar enlace"
                              title="Copiar enlace"
                              className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line-soft text-ink-secondary transition-all duration-300 ease-out hover:border-[var(--lb-accent)]/35 hover:bg-[var(--lb-soft)]/45 hover:text-[var(--lb-accent)]"
                            >
                              <Copy className="size-3.5" aria-hidden />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </article>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
