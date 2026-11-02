// Vistas del sitio público (ADR 0025 y 0026). Dibujan con las mismas piezas que las vistas previas del
// panel: SiteLayout (Portada), NoteTemplateView (plantillas de notas y de secciones), SiteMenuHeader y
// SiteFooter. Los metadatos de cada página los arma el `meta` de su ruta (en el servidor).
// El tamaño de pantalla lo elige CSS (`'auto'`, general/site/responsive.ts): el servidor dibuja una sola
// página para todas las pantallas, sin salto al hidratar.
import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useContenidos } from '../features/contenidos/contenidosStoreContext'
import type { NoteContent, PaywallReason } from '../features/contenidos/paywall'
import type { NoteAccessType } from '../features/contenidos/types'
import { hiddenTemplateElements } from '../features/contenidos/selectors'
import { CustomCode } from '../features/general/CustomCode'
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
import { getPortalPages, getTemplate } from '../features/portada/selectors'
import { SiteLayout } from '../features/portada/SiteBlocks'
import { useTaxonomy } from '../features/taxonomy/taxonomyStoreContext'

/**
 * Marco del sitio: fondo, ancho del contenedor y tipografía del cuerpo, con los tokens de General.
 * `background` es el fondo de la página de una plantilla de nota o de sección («Fondo de la página»):
 * va acá, a todo el ancho de la ventana, y no solo dentro del contenedor.
 */
export function SiteFrame({ background, children, constrained = true }: { background?: string; children: ReactNode; constrained?: boolean }) {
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
    <div className="site-root min-h-dvh bg-site-bg font-site-body text-site-text" style={background ? { background, overflowX: 'clip' } : { overflowX: 'clip' }}>
      {constrained ? <div className="mx-auto" style={{ maxWidth: 'var(--site-container)' }}>{children}</div> : children}
    </div>
  )
}

/** Una página de Portada (la Home o cualquier otra). La ruta ya comprobó que existe. */
export function PortadaView({ slug }: { slug: string }) {
  const { data } = usePortada()
  const { saved: settings } = useSettings()
  const page = getPortalPages(data).find((p) => p.slug === slug)
  if (!page) return <NotFoundView />
  // La cabecera y el pie se ven siempre, salvo que el template de la página los deshabilite.
  const template = getTemplate(data, page.templateId)
  return (
    <SiteFrame constrained={false}>
      <CustomCode settings={settings} scope="portadas" />
      {template?.showHeader !== false && <SiteMenuHeader pageType={pageTypeOf(page)} page={page} settings={settings} />}
      <main className="mx-auto py-6" style={{ maxWidth: 'var(--site-container)', paddingInline: 'var(--site-margin)' }} data-testid="site-page" data-page={page.slug}>
        <SiteLayout container={page} bp="auto" siteBackground={settings.theme.light.background} />
      </main>
      {template?.showFooter !== false && <SiteFooter settings={settings} />}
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
    <SiteFrame background={resolvePage(choice.template.styles, settings).pageBg.value} constrained={false}>
      <CustomCode settings={settings} scope="secciones" />
      <NoteTemplateView key={subject.category.id} template={choice.template} section={subject} notes={notes} settings={settings} breakpoint="auto" testId="site-section" />
    </SiteFrame>
  )
}

/**
 * La página de una noticia publicada con su plantilla. `content` es lo que entrega el paywall de la API
 * (§8.4): con acceso, el cuerpo y sus bloques completos; sin acceso, su vista previa ya recortada en el
 * servidor, más el aviso del muro. Si la API no responde, la nota se dibuja solo con sus metadatos.
 */
export function NoteView({ slug, content }: { slug: string; content: NoteContent | null }) {
  const { notes } = useContenidos()
  const { templateFor } = useNoteTemplates()
  const { saved: settings } = useSettings()
  const stored = notes.find((n) => n.slug === slug)
  if (!stored) return <NotFoundView />
  const note = content
    ? { ...stored, body: content.body, embeds: content.embeds, ...(content.liveblog ? { liveblog: content.liveblog } : {}) }
    : stored
  const template = templateFor(note.templateId)
  return (
    <SiteFrame background={resolvePage(template.styles, settings).pageBg.value} constrained={false}>
      <CustomCode settings={settings} scope="notas" />
      <article data-testid="site-note" data-note={note.id}>
        <NoteTemplateView key={note.id} template={template} note={note} notes={notes} settings={settings} breakpoint="auto" hiddenElements={new Set(hiddenTemplateElements(note))} />
      </article>
      {content && !content.granted && <PaywallNotice access={content.access} reason={content.reason} message={content.message} />}
    </SiteFrame>
  )
}

/**
 * El aviso del muro (§8.5): se dibuja debajo de la vista previa cuando la nota exige registrarse o
 * suscribirse. Dice qué hace falta y ofrece el paso siguiente: iniciar sesión y/o ver los planes. Si la
 * nota trae un mensaje propio (§8.2), reemplaza al texto genérico.
 */
function PaywallNotice({ access, reason, message }: { access: NoteAccessType; reason: PaywallReason; message: string }) {
  const exclusiva = access === 'subscription'
  const heading = exclusiva ? 'Esta nota es para suscriptores' : 'Esta nota es para lectores registrados'
  const text =
    reason === 'sesion'
      ? exclusiva
        ? 'Iniciá sesión si ya tenés cuenta o sumate a un plan para seguir leyendo.'
        : 'Iniciá sesión con tu cuenta para seguir leyendo.'
      : 'Sumate a un plan para seguir leyendo la cobertura completa.'
  return (
    <aside className="mt-8 border-t border-site-border pt-6 pb-10" style={{ paddingInline: 'var(--site-margin)' }} data-testid="paywall">
      <div className="mx-auto max-w-prose">
        <h2 className="font-site-heading text-xl font-bold text-site-text" data-testid="paywall-title">
          {heading}
        </h2>
        <p className="mt-2 font-site-summary text-site-text-secondary">{message || text}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          {reason === 'sesion' && (
            <Link to="/cuenta/entrar" className="rounded border border-site-border px-4 py-2 font-site-meta text-sm font-semibold text-site-text hover:border-site-primary" data-testid="paywall-login">
              Iniciar sesión
            </Link>
          )}
          {exclusiva && (
            <Link to="/suscripcion" className="rounded bg-site-primary px-4 py-2 font-site-meta text-sm font-semibold text-site-bg" data-testid="paywall-plans">
              Ver planes
            </Link>
          )}
        </div>
      </div>
    </aside>
  )
}

/** Lo que no existe o no está publicado (la ruta responde 404), o un error del servidor. */
export function NotFoundView({ unavailable = false }: { unavailable?: boolean }) {
  const { saved: settings } = useSettings()
  return (
    <SiteFrame constrained={false}>
      <SiteMenuHeader pageType="pagina" settings={settings} />
      <main className="mx-auto py-16 text-center" style={{ maxWidth: 'var(--site-container)', paddingInline: 'var(--site-margin)' }} data-testid="site-not-found">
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
