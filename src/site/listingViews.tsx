// Listados del sitio público (ADR 0030 y 0035). Las páginas de un tag y de un autor se dibujan con su
// plantilla de Diseño de secciones, como una sección. La búsqueda, con un listado simple: el aspecto del
// sitio (tokens `*-site-*` de General), la cabecera y el pie de siempre y paginación con enlaces (`?pagina=`).
import type { ReactNode } from 'react'
import { Form, Link, useNavigate } from 'react-router'
import { useContenidos } from '../features/contenidos/contenidosStoreContext'
import { PromoMedia } from '../features/contenidos/PromoMedia'
import { promoView } from '../features/contenidos/promo'
import { formatDateTime } from '../features/contenidos/selectors'
import type { Note } from '../features/contenidos/types'
import { useSettings } from '../features/general/settingsStoreContext'
import { SiteFooter } from '../features/general/site/SiteChrome'
import { authorSlug, searchHref, useNoteHref } from '../features/general/site/surface'
import { listingTemplate } from '../features/notetemplates/model'
import { NoteTemplateView } from '../features/notetemplates/NoteTemplateView'
import { useNoteTemplates } from '../features/notetemplates/noteTemplatesStoreContext'
import { listingSubject, type ListingInfo } from '../features/notetemplates/section'
import { resolvePage } from '../features/notetemplates/styles'
import { SiteMenuHeader } from '../features/menus/SiteMenuHeader'
import { useTaxonomy } from '../features/taxonomy/taxonomyStoreContext'
import { useUsuarios } from '../features/usuarios/usuariosStoreContext'
import { MAX_SEARCH } from '../features/contenidos/search'
import { paginate } from './listings'
import { NotFoundView, SiteFrame } from './pages'

/** Una nota en un listado. */
function ListingItem({ note }: { note: Note }) {
  const noteHref = useNoteHref()
  const p = promoView(note)
  return (
    <li className="flex gap-4 py-4 first:pt-0" data-testid={`listing-item-${note.id}`}>
      {(p.image || p.video) && <PromoMedia image={p.image} imageAlt={p.imageAlt} video={p.video} clip={p.clip} mode="poster" title={p.title} className="aspect-video w-32 shrink-0 rounded sm:w-48" />}
      <div className="min-w-0">
        {note.section && <p className="font-site-meta text-xs font-bold tracking-wider text-site-accent uppercase">{note.section}</p>}
        <h2 className="font-site-heading text-xl leading-snug font-bold text-site-text">
          <Link to={noteHref(note)} className="hover:underline">
            {p.title || 'Sin título'}
          </Link>
        </h2>
        {p.copete && <p className="mt-1 line-clamp-3 font-site-summary text-sm text-site-text-secondary">{p.copete}</p>}
        <p className="mt-1 font-site-meta text-xs text-site-text-secondary">
          {note.author && `${note.author} · `}
          {formatDateTime(note.date)}
        </p>
      </div>
    </li>
  )
}

interface ListingProps {
  label: string
  title: string
  description?: string
  image?: ReactNode
  notes: Note[]
  page: number
  /** Dirección del listado sin la página. */
  base: string
  empty: string
  children?: ReactNode
  testId: string
}

function ListingPage({ label, title, description, image, notes, page, base, empty, children, testId }: ListingProps) {
  const { saved: settings } = useSettings()
  const list = paginate(notes, page)
  const pageHref = (n: number) => (n === 1 ? base : `${base}${base.includes('?') ? '&' : '?'}pagina=${n}`)
  return (
    <SiteFrame constrained={false}>
      <SiteMenuHeader pageType="pagina" settings={settings} />
      <main className="mx-auto py-8" style={{ maxWidth: 'var(--site-container)', paddingInline: 'var(--site-margin)' }} data-testid={testId}>
        <header className="mb-6 flex gap-4 border-b-2 border-site-text pb-4">
          {image}
          <div className="min-w-0">
            <p className="font-site-meta text-xs font-bold tracking-wider text-site-accent uppercase">{label}</p>
            <h1 className="font-site-heading text-3xl font-bold text-site-text">{title}</h1>
            {description && <p className="mt-2 max-w-prose font-site-summary text-site-text-secondary">{description}</p>}
          </div>
        </header>
        {children}
        {list.items.length === 0 ? (
          <p className="py-8 text-center font-site-meta text-sm text-site-text-secondary" data-testid="listing-empty">
            {empty}
          </p>
        ) : (
          <ol className="flex flex-col divide-y divide-site-border" data-total={list.total}>
            {list.items.map((n) => (
              <ListingItem key={n.id} note={n} />
            ))}
          </ol>
        )}
        {list.pages > 1 && (
          <nav aria-label="Paginación" className="mt-6 flex items-center justify-between font-site-meta text-sm" data-testid="listing-pages">
            {page > 1 ? (
              <Link to={pageHref(page - 1)} rel="prev" className="font-semibold text-site-link hover:underline">
                ← Más recientes
              </Link>
            ) : (
              <span />
            )}
            <span className="text-site-text-secondary">
              Página {page} de {list.pages}
            </span>
            {page < list.pages ? (
              <Link to={pageHref(page + 1)} rel="next" className="font-semibold text-site-link hover:underline">
                Anteriores →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </main>
      <SiteFooter settings={settings} />
    </SiteFrame>
  )
}

/**
 * Página de un tag o de un autor con su plantilla de Diseño de secciones (ADR 0035): encabezado, listado,
 * módulos, banners, cabecera y pie, como una sección. El listado filtra por el tag o por la firma.
 */
function ListingTemplatePage({ kind, info, testId }: { kind: 'tag' | 'autor'; info: ListingInfo; testId: string }) {
  const { notes } = useContenidos()
  const data = useNoteTemplates()
  const { saved: settings } = useSettings()
  const template = listingTemplate(kind, data)
  if (!template) return <NotFoundView />
  return (
    <SiteFrame background={resolvePage(template.styles, settings).pageBg.value} constrained={false}>
      <NoteTemplateView key={`${kind}-${info.id}`} template={template} section={listingSubject(kind, info)} notes={notes} settings={settings} breakpoint="auto" testId={testId} />
    </SiteFrame>
  )
}

/** Las notas de un tag. La ruta ya comprobó que existe y tiene notas. */
export function TagView({ slug }: { slug: string }) {
  const { tags } = useTaxonomy()
  const tag = tags.find((t) => t.slug === slug && t.active)
  if (!tag) return <NotFoundView />
  return <ListingTemplatePage kind="tag" info={{ id: tag.id, name: tag.name, slug: tag.slug, description: tag.description, image: tag.image, imageAlt: tag.imageAlt }} testId="site-tag" />
}

/** Las notas firmadas por un autor. */
export function AuthorView({ slug }: { slug: string }) {
  const { users } = useUsuarios()
  const author = users.find((u) => authorSlug(u, users) === slug)
  if (!author) return <NotFoundView />
  return <ListingTemplatePage kind="autor" info={{ id: author.id, name: author.name, slug, description: author.bio, image: author.photo, imageAlt: author.photoAlt || `Foto de ${author.name}` }} testId="site-author" />
}

/** Resultados de una búsqueda: `ids` los calculó el servidor (con el cuerpo de las notas, que no viaja). */
export function SearchView({ q, ids, page }: { q: string; ids: string[]; page: number }) {
  const { notes } = useContenidos()
  const navigate = useNavigate()
  const byId = new Map(notes.map((n) => [n.id, n]))
  const found = ids.map((id) => byId.get(id)).filter((n): n is Note => Boolean(n))
  return (
    <ListingPage
      label="Búsqueda"
      title={q ? `Resultados para «${q}»` : 'Buscar en el sitio'}
      description={q ? `${found.length} ${found.length === 1 ? 'noticia encontrada' : 'noticias encontradas'}.` : undefined}
      notes={found}
      page={page}
      base={searchHref(q)}
      empty={q ? 'No encontramos noticias con esas palabras. Probá con otras.' : 'Escribí qué querés buscar.'}
      testId="site-search"
    >
      <Form
        method="get"
        action="/buscar"
        role="search"
        className="mb-6 flex gap-2"
        onSubmit={(e) => {
          // Sin palabras, nada que buscar: el buscador vacío.
          const value = new FormData(e.currentTarget).get('q')
          if (typeof value !== 'string' || !value.trim()) {
            e.preventDefault()
            void navigate('/buscar')
          }
        }}
      >
        <label htmlFor="site-search-q" className="sr-only">
          Buscar
        </label>
        <input id="site-search-q" name="q" type="search" defaultValue={q} maxLength={MAX_SEARCH} placeholder="Buscar noticias" className="min-w-0 flex-1 rounded border border-site-border bg-site-bg px-3 py-2 font-site-body text-site-text" />
        <button type="submit" className="rounded bg-site-primary px-4 py-2 font-site-meta text-sm font-semibold text-site-bg">
          Buscar
        </button>
      </Form>
    </ListingPage>
  )
}
