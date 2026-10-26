// Vistas del sitio público (ADR 0025 y 0026). Dibujan con las mismas piezas que las vistas previas del
// panel: SiteLayout (Portada), NoteTemplateView (plantillas de notas y de secciones), SiteMenuHeader y
// SiteFooter. Los metadatos de cada página los arma el `meta` de su ruta (en el servidor).
// El tamaño de pantalla lo elige CSS (`'auto'`, general/site/responsive.ts): el servidor dibuja una sola
// página para todas las pantallas, sin salto al hidratar.
import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useContenidos } from '../features/contenidos/contenidosStoreContext'
import type { Note } from '../features/contenidos/types'
import { hiddenTemplateElements } from '../features/contenidos/selectors'
import { useSettings } from '../features/general/settingsStoreContext'
import { SiteFooter } from '../features/general/site/SiteChrome'
import { pageTypeOf } from '../features/menus/model'
import { SiteMenuHeader } from '../features/menus/SiteMenuHeader'
import { resolveSectionTemplate } from '../features/notetemplates/model'
import { resolvePage } from '../features/notetemplates/styles'
import { NoteTemplateView } from '../features/notetemplates/NoteTemplateView'
import { useNoteTemplates } from '../features/notetemplates/noteTemplatesStoreContext'
import { sectionSubject } from '../features/notetemplates/section'
import { usePortada } from '../features/portada/portadaStoreContext'
import { getPortalPages } from '../features/portada/selectors'
import { SiteLayout } from '../features/portada/SiteBlocks'
import { useTaxonomy } from '../features/taxonomy/taxonomyStoreContext'

/**
 * Marco del sitio: fondo, ancho del contenedor y tipografía del cuerpo, con los tokens de General.
 * `background` es el fondo de la página de una plantilla de nota o de sección («Fondo de la página»):
 * va acá, a todo el ancho de la ventana, y no solo dentro del contenedor.
 */
export function SiteFrame({ background, children }: { background?: string; children: ReactNode }) {
  // También en el <body> (lo que asoma al estirar el scroll más allá del borde). Solo en el navegador:
  // el HTML del servidor ya sale con el fondo en este marco, así que la hidratación coincide.
  useEffect(() => {
    if (!background) return
    document.body.style.background = background
    return () => {
      document.body.style.background = ''
    }
  }, [background])
  return (
    <div className="site-root min-h-dvh bg-site-bg font-site-body text-site-text" style={background ? { background } : undefined}>
      <div className="mx-auto" style={{ maxWidth: 'var(--site-container)' }}>
        {children}
      </div>
    </div>
  )
}

/** Una página de Portada (la Home o cualquier otra). La ruta ya comprobó que existe. */
export function PortadaView({ slug }: { slug: string }) {
  const { data } = usePortada()
  const { saved: settings } = useSettings()
  const page = getPortalPages(data).find((p) => p.slug === slug)
  if (!page) return <NotFoundView />
  return (
    <SiteFrame>
      <SiteMenuHeader pageType={pageTypeOf(page)} page={page} settings={settings} />
      <main className="py-6" style={{ paddingInline: 'var(--site-margin)' }} data-testid="site-page" data-page={page.slug}>
        <SiteLayout container={page} bp="auto" siteBackground={settings.theme.light.background} />
      </main>
      <SiteFooter settings={settings} />
    </SiteFrame>
  )
}

/** La página de una sección con su plantilla (propia, heredada o predeterminada). */
export function SectionView({ slug }: { slug: string }) {
  const { categories } = useTaxonomy()
  const { notes } = useContenidos()
  const { templates, defaultSectionId } = useNoteTemplates()
  const { saved: settings } = useSettings()
  const category = categories.find((c) => c.slug === slug && c.active)
  const subject = category ? sectionSubject(category.id, categories) : null
  const choice = category && subject ? resolveSectionTemplate(category.id, categories, templates, defaultSectionId) : null
  if (!subject || !choice) return <NotFoundView />
  return (
    <SiteFrame background={resolvePage(choice.template.styles, settings).pageBg.value}>
      <NoteTemplateView key={subject.category.id} template={choice.template} section={subject} notes={notes} settings={settings} breakpoint="auto" testId="site-section" />
    </SiteFrame>
  )
}

/**
 * La página de una noticia publicada con su plantilla. `content` es su cuerpo y sus bloques, que manda la
 * ruta de la nota (el resto del sitio llega sin ellos, datos por página).
 */
export function NoteView({ slug, content }: { slug: string; content?: Pick<Note, 'body' | 'embeds'> }) {
  const { notes } = useContenidos()
  const { templateFor } = useNoteTemplates()
  const { saved: settings } = useSettings()
  const stored = notes.find((n) => n.slug === slug)
  if (!stored) return <NotFoundView />
  const note = content ? { ...stored, ...content } : stored
  const template = templateFor(note.templateId)
  return (
    <SiteFrame background={resolvePage(template.styles, settings).pageBg.value}>
      <article data-testid="site-note" data-note={note.id}>
        <NoteTemplateView key={note.id} template={template} note={note} notes={notes} settings={settings} breakpoint="auto" hiddenElements={new Set(hiddenTemplateElements(note))} />
      </article>
    </SiteFrame>
  )
}

/** Lo que no existe o no está publicado (la ruta responde 404), o un error del servidor. */
export function NotFoundView({ unavailable = false }: { unavailable?: boolean }) {
  const { saved: settings } = useSettings()
  return (
    <SiteFrame>
      <SiteMenuHeader pageType="pagina" settings={settings} />
      <main className="py-16 text-center" style={{ paddingInline: 'var(--site-margin)' }} data-testid="site-not-found">
        <h1 className="font-site-heading text-3xl font-bold">{unavailable ? 'El sitio no está disponible en este momento' : 'No encontramos esta página'}</h1>
        <p className="mt-2 text-site-text-secondary">{unavailable ? 'Probá de nuevo en unos minutos.' : 'Puede que la dirección esté mal escrita o que el contenido ya no esté publicado.'}</p>
        <Link to="/" className="mt-6 inline-block font-semibold text-site-link hover:underline">
          Ir a la portada
        </Link>
      </main>
      <SiteFooter settings={settings} />
    </SiteFrame>
  )
}
