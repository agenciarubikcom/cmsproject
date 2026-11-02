// Elementos propios de las plantillas de sección (ADR 0020), con los tokens del sitio (`*-site-*`).
// Los datos salen de la categoría (Categorías) y de las notas publicadas (motor de selección).
import { Link } from 'react-router-dom'
import { useState, type CSSProperties } from 'react'
import { MediaImg } from '../../components/ui/MediaImg'
import { PromoMedia } from '../contenidos/PromoMedia'
import { promoTitleStyle, promoView } from '../contenidos/promo'
import { formatDateTime } from '../contenidos/selectors'
import type { Note } from '../contenidos/types'
import { sectionListNotes, sectionPreviewPath, type SectionSubject } from './section'
import { useNoteHref, sectionHref, useSiteSurface } from '../general/site/surface'
import type { Breakpoint, ElementInstance } from './types'
import { perViewport, rbVars, type PerViewport, type ViewBreakpoint } from '../general/site/responsive'

export function SectionHeader({ el, subject, mode }: { el: ElementInstance; subject: SectionSubject; mode: 'site' | 'template' }) {
  const c = el.config
  const { category } = subject
  // En el sitio público, la dirección de la sección; en el panel, su vista previa.
  const { isPublic } = useSiteSurface()
  const catLink = (x: { id: string; slug: string }) => (isPublic ? sectionHref(x) : sectionPreviewPath(x.id))
  return (
    <header className="flex flex-col gap-2" data-testid="section-header">
      {c.showPath && subject.ancestors.length > 0 && (
        <nav aria-label="Ubicación" className="font-site-meta text-xs text-site-text-secondary">
          {subject.ancestors.map((a) => (
            <span key={a.id}>
              {mode === 'site' ? (
                <Link to={catLink(a)} className="hover:underline">
                  {a.name}
                </Link>
              ) : (
                a.name
              )}
              <span aria-hidden> › </span>
            </span>
          ))}
        </nav>
      )}
      {c.showImage && category.image && <MediaImg src={category.image} alt={category.imageAlt} className="max-h-56 w-full rounded object-cover" />}
      {subject.listing && <p className="font-site-meta text-xs font-bold tracking-wider text-site-accent uppercase">{subject.listing.kind === 'tag' ? 'Tag' : 'Autor'}</p>}
      <h1
        className="font-site-heading text-site-text"
        style={{ fontSize: 'var(--nt-title-size)', fontWeight: 'var(--nt-title-weight)' as CSSProperties['fontWeight'], lineHeight: 'var(--nt-title-lh)', textAlign: 'var(--nt-title-align)' as CSSProperties['textAlign'] }}
      >
        {category.name}
      </h1>
      {c.showDescription && category.description && <p className="font-site-summary text-site-text-secondary" style={{ fontSize: 'var(--nt-summary-size)', lineHeight: 'var(--nt-summary-lh)' }}>{category.description}</p>}
      {c.showSubsections && subject.children.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Subsecciones" data-testid="section-children">
          {subject.children.map((child) => (
            <li key={child.id}>
              {mode === 'site' ? (
                <Link to={catLink(child)} className="inline-block rounded-full bg-site-card px-3 py-1 font-site-meta text-xs font-semibold text-site-text ring-1 ring-site-border hover:underline">
                  {child.name}
                </Link>
              ) : (
                <span className="inline-block rounded-full bg-site-card px-3 py-1 font-site-meta text-xs font-semibold text-site-text ring-1 ring-site-border">{child.name}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </header>
  )
}

const CARD_COLS: Record<number, string> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' }

/** `bp: 'auto'` (sitio público): las columnas de cada tamaño de pantalla van en variables y las elige CSS. */
export function SectionList({ el, subject, notes, bp, span, spans, mode }: { el: ElementInstance; subject: SectionSubject; notes: Note[]; bp: ViewBreakpoint; span: number; spans?: PerViewport<number>; mode: 'site' | 'template' }) {
  const c = el.config
  const pageSize = c.pageSize ?? 10
  // Tandas mostradas (la primera más cada “Ver más”): sigue al tamaño de tanda si se cambia.
  const [pages, setPages] = useState(1)
  const { items, more } = sectionListNotes(subject, notes, c, pageSize * pages)
  const cards = c.listStyle === 'tarjetas'
  // Columnas según la pantalla y el ancho de la columna de la plantilla.
  const colsAt = (v: Breakpoint, w: number) => Math.max(1, Math.min(c.cardColumns ?? 3, v === 'mobile' ? 1 : v === 'tablet' ? 2 : w >= 9 ? 4 : w >= 6 ? 3 : w >= 4 ? 2 : 1))
  const auto = bp === 'auto'
  const cols = colsAt(auto ? 'desktop' : bp, span)
  const { isPublic } = useSiteSurface()
  const noteHref = useNoteHref()
  const noteLink = (n: Note) => (mode !== 'site' ? undefined : isPublic ? noteHref(n) : `/contenidos/${n.id}/vista-previa`)
  return (
    <section aria-label={c.title || `Noticias de ${subject.category.name}`} data-testid={`section-list-${el.id}`} data-count={items.length}>
      {c.title && <h2 className="mb-3 border-b-2 border-site-text pb-1 font-site-heading text-xs font-bold tracking-wider uppercase">{c.title}</h2>}
      {items.length === 0 ? (
        <p className="rounded border border-dashed border-site-border px-3 py-4 text-center font-site-meta text-xs text-site-text-secondary" data-testid="section-list-empty">
          Todavía no hay noticias publicadas en esta sección.
        </p>
      ) : (
        <ul
          className={cards ? `grid gap-4 ${auto ? 'rb-gtc' : CARD_COLS[cols]}` : 'flex flex-col divide-y divide-site-border'}
          style={cards && auto ? rbVars('gtc', perViewport((v) => `repeat(${colsAt(v, spans?.[v] ?? span)}, minmax(0, 1fr))`)) : undefined}
        >
          {items.map((n) => {
            const p = promoView(n)
            const to = noteLink(n)
            const title = to ? (
              <Link to={to} className="hover:underline">
                {p.title || 'Sin título'}
              </Link>
            ) : (
              p.title || 'Sin título'
            )
            const meta = (c.showDate || c.showAuthor) && (
              <p className="mt-1 font-site-meta text-xs text-site-text-secondary">
                {c.showAuthor && n.author}
                {c.showAuthor && c.showDate && ' · '}
                {c.showDate && formatDateTime(n.date)}
              </p>
            )
            const mediaContent =
              c.showThumb && (p.image || p.video) ? <PromoMedia image={p.image} imageAlt={p.imageAlt} video={p.video} clip={p.clip} mode="poster" title={p.title} className={cards ? 'mb-2 aspect-video w-full rounded' : 'aspect-video w-32 shrink-0 rounded sm:w-44'} /> : null
            const media = mediaContent ? (
              to ? (
                <Link to={to} className={cards ? 'block' : 'shrink-0'} aria-label={`Abrir ${p.title || 'nota'}`}>
                  {mediaContent}
                </Link>
              ) : (
                mediaContent
              )
            ) : null
            return (
              <li key={n.id} className={cards ? 'min-w-0' : 'flex items-start gap-3 py-3 first:pt-0'} data-testid={`section-item-${n.id}`}>
                {media}
                <div className="min-w-0 flex-1">
                  {p.volanta && <p className="font-site-meta text-xs font-semibold text-site-accent">{p.volanta}</p>}
                  <h3 className="font-site-heading text-lg leading-snug font-bold text-site-text" style={promoTitleStyle(p.titleSize)}>{title}</h3>
                  {c.showSummary && p.copete && <p className="mt-1 line-clamp-3 font-site-summary text-sm text-site-text-secondary">{p.copete}</p>}
                  {meta}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {c.loadMore && more && (
        <div className="mt-4 text-center">
          <button type="button" onClick={() => setPages((n) => n + 1)} className="rounded-full px-4 py-2 font-site-meta text-sm font-semibold text-site-text ring-1 ring-site-border hover:bg-site-card" data-testid={`section-more-${el.id}`}>
            Ver más
          </button>
        </div>
      )}
    </section>
  )
}
