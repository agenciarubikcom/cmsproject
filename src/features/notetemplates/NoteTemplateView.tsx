// Una nota (o una sección, ADR 0020) dibujada con su plantilla (ADR 0010). Es el ÚNICO componente de
// presentación: lo usan la vista previa de la nota (Contenidos), la de la sección (Categorías), la
// vista previa del editor de plantillas y el lienzo del editor (que solo agrega marcos alrededor).
// Así no hay dos implementaciones visuales distintas.
import { Fragment, useState, type CSSProperties, type ReactNode } from 'react'
import { Check, Copy } from 'lucide-react'
import { ArticleBody } from '../contenidos/ArticleBody'
import { EmbedBanner, NoteEmbedView } from '../contenidos/NoteEmbedView'
import type { SelectionContext } from '../contenidos/selection'
import { defaultSelection } from '../contenidos/selection'
import { formatDateTime, plainText, readingMinutes, wordCount } from '../contenidos/selectors'
import { authorPhotoOverride } from '../contenidos/selectors'
import type { Note, NoteEmbed } from '../contenidos/types'
import { SiteFooter } from '../general/site/SiteChrome'
import { SiteMenuHeader } from '../menus/SiteMenuHeader'
import type { SiteSettings } from '../general/types'
import { ELEMENT_TYPES } from './catalog'
import { visibleAt, isGridRegion } from './model'
import { elementCss, pageVars, regionVars, resolvePage, scaleFont } from './styles'
import type { Breakpoint, ElementInstance, NoteTemplate, TemplateContainer, TemplateRegion } from './types'
import { MediaImg } from '../../components/ui/MediaImg'
import { Link } from 'react-router-dom'
import { authorHref, notePath, tagHref, useSiteSurface } from '../general/site/surface'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import { useUsuarios } from '../usuarios/usuariosStoreContext'
import { initialsOf } from '../usuarios/model'
import { SHARE_LABELS, shareUrls, ShareIcon, SHARE_TARGETS, type ShareTarget } from '../contenidos/shareLinks'
import { siteBase } from '../../site/seo'
import { NoteModule } from '../reutilizables/NoteModule'
import type { SectionSubject } from './section'
import { hideClasses, perViewport, rbVars, VIEWPORTS, type PerViewport, type ViewBreakpoint } from '../general/site/responsive'
import { SectionHeader, SectionList } from './SectionElements'
import { liveblogHumanDateTime, noteActivityAt } from '../contenidos/liveblog'
import { useNow } from '../../lib/useNow'
import { useMediaUrl } from '../../lib/mediaUrl'
import { usePortada } from '../portada/portadaStoreContext'
import { BlockFrame } from '../portada/BlockFrame'
import { GridCellsView, type GridCellEntry } from '../portada/BlockGridView'
import { effectiveLayout } from '../portada/blockLayout'
import { LAYOUT_ROW_HEIGHT } from '../portada/LayoutGrid'
import { regionStyle } from '../portada/regionLayout'

/** Marcos del editor (solo en el lienzo). Sin esto, la vista es la del lector. */
export interface TemplateEditorHooks {
  element: (el: ElementInstance, region: TemplateRegion, column: TemplateContainer, node: ReactNode, hiddenHere: boolean) => ReactNode
  column: (column: TemplateContainer, region: TemplateRegion, children: ReactNode) => ReactNode
  region: (region: TemplateRegion, node: ReactNode, hiddenHere: boolean) => ReactNode
}

interface Props {
  template: NoteTemplate
  /** Plantillas de nota: la nota que se muestra. */
  note?: Note
  /** Plantillas de sección (ADR 0020): la categoría que se muestra. */
  section?: SectionSubject
  notes: Note[]
  settings: SiteSettings
  /** Tamaño de pantalla, o 'auto' en el sitio público: lo que cambia va en variables y lo elige CSS (ADR 0026). */
  breakpoint: ViewBreakpoint
  /** 'site': como lo ve el lector (los elementos sin contenido no se muestran). 'template': marca lo que falta. */
  mode?: 'site' | 'template'
  editor?: TemplateEditorHooks
  testId?: string
  /** Ajustes de la nota: elementos de la plantilla que no se muestran en ella (no aplica en el editor). */
  hiddenElements?: ReadonlySet<string>
}

const ALIGN_MARGIN: Record<string, CSSProperties> = {
  left: {},
  center: { marginInline: 'auto' },
  right: { marginLeft: 'auto' },
}

function Empty({ el, text }: { el: ElementInstance; text: string }) {
  return (
    <p className="rounded border border-dashed border-site-border px-3 py-2 font-site-meta text-xs text-site-text-secondary" data-testid={`empty-${el.id}`}>
      {ELEMENT_TYPES[el.type].label}: {text}
    </p>
  )
}

function LiveblogBadge({ note, overlay = false }: { note: Note; overlay?: boolean }) {
  const now = useNow()
  if (note.contentType !== 'liveblog' || note.liveblog?.status !== 'live') return null
  const activityLabel = liveblogHumanDateTime(noteActivityAt(note), now)
  return (
    <span
      className={`${overlay ? 'absolute top-3 left-3 z-10 sm:top-4 sm:left-4' : 'mb-3'} inline-flex items-center gap-2 rounded-full px-3.5 py-2 font-site-meta text-sm font-bold leading-none text-white shadow-lg backdrop-blur-sm`}
      style={{ backgroundColor: '#cc001b' }}
    >
      <span className="relative flex size-3 items-center justify-center" aria-hidden>
        <span className="absolute size-3 rounded-full bg-white/30 animate-ping" />
        <span className="relative size-2 rounded-full border border-white/80 bg-white" />
      </span>
      <span className="tracking-wide uppercase">EN VIVO</span>
      <span aria-hidden className="text-white/65">
        |
      </span>
      <span className="font-medium normal-case">Actualizado {activityLabel}.</span>
    </span>
  )
}

/** Tags de la nota: en el sitio, cada uno lleva a su página (ADR 0030); en el panel, solo el nombre. */
function TagChips({ note }: { note: Note }) {
  const { isPublic } = useSiteSurface()
  const { tags } = useTaxonomy()
  return note.tagIds.map((id, i) => {
    const tag = tags.find((t) => t.id === id)
    const name = tag?.name ?? note.tags[i]
    if (!name) return null
    return (
      <li key={id}>
        {isPublic && tag?.active ? (
          <Link
            to={tagHref(tag)}
            className="inline-flex rounded-full bg-site-card px-3.5 py-1.5 font-site-meta text-sm font-medium text-site-text-secondary transition-colors hover:bg-site-border/50 hover:text-site-text"
          >
            {name}
          </Link>
        ) : (
          <span className="inline-flex rounded-full bg-site-card px-3.5 py-1.5 font-site-meta text-sm font-medium text-site-text-secondary">{name}</span>
        )}
      </li>
    )
  })
}

/** Firma de la nota: foto y/o nombre; en el sitio lleva a la página del autor (ADR 0030). */
function AuthorMeta({ note, showName, showPhoto }: { note: Note; showName: boolean; showPhoto: boolean }) {
  const { isPublic } = useSiteSurface()
  const { users } = useUsuarios()
  const name = note.author || 'Sin autor'
  const author = users.find((u) => u.id === note.authorId)
  const avatar = showPhoto ? (
    author?.photo ? (
      <MediaImg src={author.photo} alt={author.photoAlt || `Foto de ${name}`} sizes="28px" className="size-7 shrink-0 rounded-full object-cover ring-1 ring-site-border" />
    ) : (
      <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-site-card font-site-meta text-[11px] font-bold text-site-text ring-1 ring-site-border" aria-label={`Iniciales de ${name}`}>
        {initialsOf(name)}
      </span>
    )
  ) : null
  const label = showName ? <span className="font-semibold text-site-text">{name}</span> : null
  if (!avatar && !label) return null
  const content = (
    <span className="inline-flex items-center gap-2 align-middle">
      {avatar}
      {label}
    </span>
  )
  return isPublic && author ? (
    <Link to={authorHref(author, users)} className="hover:underline">
      {content}
    </Link>
  ) : (
    content
  )
}

/** Color de marca al pasar el mouse, por red (discretos en reposo, con su color al enfocar). */
const SHARE_HOVER: Record<ShareTarget, string> = {
  whatsapp: 'hover:border-[#25d366]/45 hover:text-[#25d366]',
  facebook: 'hover:border-[#1877f2]/45 hover:text-[#1877f2]',
  x: 'hover:border-site-border hover:text-site-text',
  telegram: 'hover:border-[#229ed9]/45 hover:text-[#229ed9]',
}

/** Iconos para compartir la nota (redes sociales) y copiar su enlace, con la dirección pública de la nota. */
function NoteShare({ el, note, settings }: { el: ElementInstance; note: Note; settings: SiteSettings }) {
  const { categories } = useTaxonomy()
  const [copied, setCopied] = useState(false)
  const c = el.config
  const url = `${siteBase(settings)}${notePath(note, categories)}`
  const urls = shareUrls(url, note.title)
  const enabled: Record<ShareTarget, boolean> = { whatsapp: Boolean(c.showWhatsapp), facebook: Boolean(c.showFacebook), x: Boolean(c.showX), telegram: Boolean(c.showTelegram) }
  const links = SHARE_TARGETS.filter((t) => enabled[t])
  const chip = 'inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-site-border text-site-text-secondary transition-all duration-300 ease-out'
  const copy = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      /* sin permiso de portapapeles: el enlace queda a la vista en el atributo title */
    }
  }
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      style={{ justifyContent: el.style.align === 'center' ? 'center' : el.style.align === 'right' ? 'flex-end' : undefined }}
      data-testid={`nt-share-${el.id}`}
    >
      {links.map((t) => (
        <a key={t} href={urls[t]} target="_blank" rel="noopener noreferrer" aria-label={`Compartir en ${SHARE_LABELS[t]}`} title={SHARE_LABELS[t]} className={`${chip} ${SHARE_HOVER[t]}`}>
          <ShareIcon target={t} />
        </a>
      ))}
      {c.showCopy && (
        <button type="button" onClick={() => void copy()} aria-label="Copiar enlace" title={copied ? 'Enlace copiado' : 'Copiar enlace'} className={`${chip} hover:border-site-accent/45 hover:text-site-accent`} data-testid={`nt-share-copy-${el.id}`}>
          {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
        </button>
      )}
    </div>
  )
}

/** Contenido de un elemento (null = no hay nada que mostrar en el sitio). */
function ElementContent({ el, note, section, notes, settings, mode, bp, span, spans }: { el: ElementInstance; note?: Note; section?: SectionSubject; notes: Note[]; settings: SiteSettings; mode: 'site' | 'template'; bp: ViewBreakpoint; span: number; spans: PerViewport<number> }): ReactNode {
  const c = el.config
  const empty = (text: string) => (mode === 'template' ? <Empty el={el} text={text} /> : null)
  // Elementos que comparten notas y secciones (cabecera, pie, banner, módulos, separadores).
  switch (el.type) {
    case 'cabecera-sitio':
      // Menú del tipo de página (Menús, ADR 0022): el de las notas o el de las secciones.
      // El nombre de la sección debajo del logo, solo si la plantilla lo pide (si no, logo y menú).
      return <SiteMenuHeader pageType={section ? 'seccion' : 'nota'} categoryId={section?.category.id} settings={settings} subtitle={c.showSection ? (note?.section ?? section?.category.name) : undefined} />
    case 'pie-sitio':
      return <SiteFooter settings={settings} />
    case 'banner':
      return c.positionId ? <EmbedBanner id={el.id} positionId={c.positionId} /> : empty('elegí una posición publicitaria')
    case 'modulo': {
      // Módulo reutilizable (ADR 0019): la colocación tiene el mismo id que el elemento. El contexto es
      // el de la página: en una nota, su sección, autor y tags (sin repetirla); en una sección, la categoría.
      const context: SelectionContext = note ? { categoryId: note.categoryId, author: note.authorId, tagIds: note.tagIds, excludeNoteIds: [note.id] } : { categoryId: section?.category.id }
      return <NoteModule elementId={el.id} moduleId={c.moduleId} context={context} notes={notes} mode={mode} bp={bp} span={span} spans={spans} />
    }
    case 'separador':
      return <hr style={{ border: 0, borderTop: `${el.style.borderWidth || 1}px solid ${el.style.borderColor ?? 'var(--site-border)'}` }} />
    case 'espacio':
      return <div style={{ height: c.height ?? 24 }} aria-hidden />
  }
  if (section) {
    if (el.type === 'seccion-encabezado') return <SectionHeader el={el} subject={section} mode={mode} />
    if (el.type === 'seccion-listado') return <SectionList el={el} subject={section} notes={notes} bp={bp} span={span} spans={spans} mode={mode} />
    return empty('no se usa en una sección')
  }
  if (!note) return empty('falta la nota')
  switch (el.type) {
    case 'volanta':
      return note.volanta ? <p className="font-site-meta text-sm font-semibold text-site-accent">{note.volanta}</p> : empty('esta nota no tiene volanta')
    case 'seccion':
      return note.section ? <p className="font-site-meta text-xs font-bold tracking-wider text-site-accent uppercase">{note.section}</p> : empty('sin sección')
    case 'titulo':
      return (
        <div style={{ textAlign: 'var(--nt-title-align)' as CSSProperties['textAlign'] }}>
          {!note.image && <LiveblogBadge note={note} />}
          <h1 className="font-site-heading text-site-text" style={{ fontSize: 'var(--nt-title-size)', fontWeight: 'var(--nt-title-weight)' as CSSProperties['fontWeight'], lineHeight: 'var(--nt-title-lh)', textAlign: 'var(--nt-title-align)' as CSSProperties['textAlign'], overflowWrap: 'anywhere' }}>
            {note.title || 'Sin título'}
          </h1>
        </div>
      )
    case 'bajada':
      return note.copete ? (
        <p className="font-site-summary text-site-text-secondary" style={{ fontSize: 'var(--nt-summary-size)', lineHeight: 'var(--nt-summary-lh)' }}>
          {note.copete}
        </p>
      ) : (
        empty('esta nota no tiene bajada')
      )
    case 'metadatos': {
      const words = wordCount(plainText(note.body))
      const parts: ReactNode[] = []
      const showAuthorName = c.showAuthorName !== false
      const photoOverride = authorPhotoOverride(note)
      const showAuthorPhoto = photoOverride === 'show' ? true : photoOverride === 'hide' ? false : Boolean(c.showAuthorPhoto)
      if (c.showAuthor && (showAuthorName || showAuthorPhoto)) parts.push(<AuthorMeta key="a" note={note} showName={showAuthorName} showPhoto={showAuthorPhoto} />)
      if (c.showDate)
        parts.push(
          <time key="d" dateTime={note.date}>
            {formatDateTime(note.date)}
          </time>,
        )
      if (c.showUpdated && note.updatedAt) parts.push(<span key="u">Actualizada: {formatDateTime(note.updatedAt)}</span>)
      if (c.showReading) parts.push(<span key="r">{readingMinutes(words)} min de lectura</span>)
      if (parts.length === 0) return empty('no muestra ningún dato')
      return (
        <p className={`font-site-meta text-site-text-secondary ${c.ruled ? 'border-y border-site-border py-2' : ''}`} style={{ fontSize: 'var(--nt-meta-size)' }} data-testid="nt-meta">
          {parts.map((p, i) => (
            <Fragment key={i}>
              {i > 0 && <span aria-hidden> · </span>}
              {p}
            </Fragment>
          ))}
        </p>
      )
    }
    case 'tags':
      return note.tags.length ? (
        <div className="space-y-3">

          <ul className="flex flex-wrap gap-2" style={{ justifyContent: el.style.align === 'center' ? 'center' : el.style.align === 'right' ? 'flex-end' : undefined }}>
            <TagChips note={note} />
          </ul>
        </div>
      ) : (
        empty('esta nota no tiene tags')
      )
    case 'redes': {
      const any = c.showWhatsapp || c.showFacebook || c.showX || c.showTelegram || c.showCopy
      return any ? <NoteShare el={el} note={note} settings={settings} /> : empty('elegí al menos una red')
    }
    case 'imagen': {
      if (!note.image) return empty('esta nota no tiene imagen')
      const ratio = c.imageRatio === 'original' ? undefined : c.imageRatio
      const narrow = c.imageWidth === 'lectura'
      return (
        <figure className="relative" style={narrow ? { maxWidth: 'var(--nt-reading)', ...ALIGN_MARGIN[el.style.align ?? 'left'] } : undefined}>
          <LiveblogBadge note={note} overlay />
          {/* La principal de la nota suele ser lo primero que se ve: se pide enseguida y con prioridad (ADR 0036). */}
          <MediaImg src={note.image} alt={note.imageAlt} loading="eager" fetchPriority="high" sizes="(max-width: 1440px) 100vw, 1440px" className="w-full object-cover" style={{ aspectRatio: ratio, borderRadius: el.style.radius !== undefined ? `${el.style.radius}px` : '4px' }} />
          {((c.showCaption && note.imageAlt) || (c.showCredit && note.imageCredit)) && (
            <figcaption className="mt-1.5 font-site-meta text-xs text-site-text-secondary">
              {c.showCaption && note.imageAlt}
              {c.showCredit && note.imageCredit && <span className="ml-1">({note.imageCredit})</span>}
            </figcaption>
          )}
        </figure>
      )
    }
    case 'cuerpo':
      return (
        <div style={{ maxWidth: 'var(--nt-reading)', ...ALIGN_MARGIN[el.style.align ?? 'left'] }}>
          <ArticleBody note={note} notes={notes} />
        </div>
      )
    case 'noticias': {
      const type = c.preset ?? 'relacionadas'
      const embed: NoteEmbed = { id: el.id, type, title: c.title ?? '', placement: 'parrafo', afterParagraph: 0, selection: c.selection ?? defaultSelection(), pinned: [], positionId: '' }
      return <NoteEmbedView embed={embed} note={note} notes={notes} />
    }
    default:
      return null
  }
}

/**
 * Con 'auto', los tamaños de letra (que se reducen en tablet y móvil, `scaleFont`) van por tamaño de
 * pantalla, cada uno con su clase; si no, los estilos de siempre.
 */
function elementLook(el: ElementInstance, bp: ViewBreakpoint): { style: CSSProperties; className: string } {
  if (bp !== 'auto') return { style: elementStyle(el, bp), className: '' }
  const s = el.style
  const css = elementStyle(el, 'desktop') as Record<string, string>
  const classes: string[] = []
  const scaled = (name: 'fs' | 'nts' | 'nss', size: number) => {
    Object.assign(css, rbVars(name, perViewport((v) => `${scaleFont(size, v)}px`)))
    classes.push(`rb-${name}`)
  }
  if (s.fontSize !== undefined) {
    delete css.fontSize
    scaled('fs', s.fontSize)
    if (el.type === 'titulo' || el.type === 'seccion-encabezado') {
      delete css['--nt-title-size']
      scaled('nts', s.fontSize)
    }
    if (el.type === 'bajada') {
      delete css['--nt-summary-size']
      scaled('nss', s.fontSize)
    }
  }
  return { style: css as CSSProperties, className: classes.join(' ') }
}

/** Estilos del elemento: los de su caja más, en título, bajada y cuerpo, las variables de tamaño. */
function elementStyle(el: ElementInstance, bp: Breakpoint): CSSProperties {
  const s = el.style
  const css = elementCss(s, bp) as Record<string, string>
  const px = (n: number) => `${n}px`
  if (el.type === 'titulo' || el.type === 'seccion-encabezado') {
    if (s.fontSize !== undefined) css['--nt-title-size'] = px(scaleFont(s.fontSize, bp))
    if (s.fontWeight !== undefined) css['--nt-title-weight'] = String(s.fontWeight)
    if (s.lineHeight !== undefined) css['--nt-title-lh'] = String(s.lineHeight)
    if (s.align) css['--nt-title-align'] = s.align
  }
  if (el.type === 'bajada') {
    if (s.fontSize !== undefined) css['--nt-summary-size'] = px(scaleFont(s.fontSize, bp))
    if (s.lineHeight !== undefined) css['--nt-summary-lh'] = String(s.lineHeight)
  }
  if (el.type === 'cuerpo') {
    if (s.fontSize !== undefined) css['--nt-body-size'] = px(s.fontSize)
    if (s.lineHeight !== undefined) css['--nt-body-lh'] = String(s.lineHeight)
    // En el cuerpo la alineación ubica la columna de lectura; el texto sigue alineado a la izquierda.
    delete css.textAlign
  }
  if (el.type === 'imagen' || el.type === 'separador') {
    delete css.borderRadius
    delete css.borderStyle
    delete css.borderWidth
    delete css.borderColor
  }
  if (el.type === 'metadatos') css['--nt-meta-size'] = s.fontSize !== undefined ? px(s.fontSize) : 'var(--nt-meta-size)'
  return css as CSSProperties
}

/**
 * Fondo efectivo de una región: si la plantilla pide usar la imagen principal de la nota, se combina
 * con un degradado vertical hasta el color de fondo de esa región (o el heredado del contenedor).
 */
function RegionBackground({ style, inheritedBg, note, children }: { style: TemplateRegion['style']; inheritedBg: string; note?: Note; children: (background: string | undefined) => ReactNode }) {
  const { src } = useMediaUrl(style.bgImageFrom === 'imagen-principal' ? note?.image : undefined)
  const bg = style.bg ?? inheritedBg
  const background = src ? `linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0) 45%, ${bg} 100%), url(${JSON.stringify(src)}) center / cover no-repeat ${bg}` : style.bgImageFrom ? bg : style.bg
  return <>{children(background)}</>
}

function GridRegionView({
  region,
  note,
  section,
  notes,
  settings,
  mode,
  bp,
  visible,
  hideClass,
  editor,
  pageId,
  objectName,
  siteBackground,
  doc,
  hiddenElements,
  showHeader,
  showFooter,
}: {
  region: TemplateRegion
  note?: Note
  section?: SectionSubject
  notes: Note[]
  settings: SiteSettings
  mode: 'site' | 'template'
  bp: ViewBreakpoint
  visible: (hidden: ElementInstance['hidden']) => boolean
  hideClass: (hidden: ElementInstance['hidden']) => string
  editor?: TemplateEditorHooks
  pageId: string
  objectName: string
  siteBackground?: string
  doc: ReturnType<typeof usePortada>['data']
  hiddenElements?: ReadonlySet<string>
  showHeader: boolean
  showFooter: boolean
}) {
  const grid = region.grid
  if (!grid) return null
  const items = grid.cells.map((cell) => ({ id: cell.id, noteId: cell.id, layout: cell.layout }))
  const cellsByBp = {
    desktop: effectiveLayout(items, grid.config, 'desktop').cells,
    tablet: effectiveLayout(items, grid.config, 'tablet').cells,
    mobile: effectiveLayout(items, grid.config, 'mobile').cells,
  }
  const entries: GridCellEntry[] = grid.cells.map((cell) => {
    const spans = perViewport((v) => cellsByBp[v].get(cell.id)?.w ?? 12)
    const span = bp === 'auto' ? cellsByBp.desktop.get(cell.id)?.w ?? 12 : cellsByBp[bp].get(cell.id)?.w ?? 12
    const children = cell.elements
      .filter((el) => {
        if (el.type === 'cabecera-sitio') return Boolean(editor) && showHeader
        if (el.type === 'pie-sitio') return Boolean(editor) && showFooter
        return Boolean(editor) || (visible(el.hidden) && !hiddenElements?.has(el.id))
      })
      .map((el) => {
        const hiddenEl = bp !== 'auto' && !visibleAt(el.hidden, bp)
        const content = <ElementContent el={el} note={note} section={section} notes={notes} settings={settings} mode={mode} bp={bp} span={span} spans={spans} />
        const look = elementLook(el, bp)
        const node = (
          <div style={look.style} data-testid={`nt-el-${el.id}`} data-type={el.type} className={`min-w-0 ${look.className} ${hideClass(el.hidden)}`}>
            {content}
          </div>
        )
        return <Fragment key={el.id}>{editor ? editor.element(el, region, cell, node, hiddenEl) : content === null ? null : node}</Fragment>
      })
    const list = (
      <div
        className="flex h-full min-w-0 flex-col"
        style={{ gap: 'var(--nt-element-gap)', justifyContent: region.style.bgImageFrom === 'imagen-principal' ? 'center' : undefined }}
        data-testid={`nt-col-${cell.id}`}
      >
        {children}
      </div>
    )
    return { item: { id: cell.id, noteId: cell.id, layout: cell.layout }, node: editor ? editor.column(cell, region, list) : list }
  })
  return (
    <BlockFrame
      design={grid.design}
      objectId={region.id}
      objectName={objectName}
      pageId={pageId}
      doc={doc}
      breakpoint={bp}
      siteBackground={siteBackground}
      clip={!editor}
      testId={`nt-grid-${region.id}`}
    >
      <GridCellsView entries={entries} config={grid.config} breakpoint={bp} rowHeight={LAYOUT_ROW_HEIGHT} clipCells={false} contentRows />
    </BlockFrame>
  )
}

export function NoteTemplateView({ template, note, section, notes, settings, breakpoint: bp, mode = 'site', editor, testId, hiddenElements }: Props) {
  const { data } = usePortada()
  const page = resolvePage(template.styles, settings)
  // 'auto' (sitio público): se dibuja una vez para todos los tamaños; lo que cambia va en variables CSS.
  const auto = bp === 'auto'
  const fixed: Breakpoint = auto ? 'desktop' : bp
  const visible = (hidden: ElementInstance['hidden']) => (auto ? VIEWPORTS.some((v) => visibleAt(hidden, v)) : visibleAt(hidden, bp))
  const hideClass = (hidden: ElementInstance['hidden']) => (auto ? hideClasses((v) => visibleAt(hidden, v)) : '')
  const outerOf = (v: Breakpoint) => (v === 'mobile' ? Math.min(page.outerMargin.value, 16) : page.outerMargin.value)
  const containerStyle: CSSProperties = auto
    ? { maxWidth: page.contentMaxWidth.value, marginInline: 'auto', ...rbVars('pi', perViewport((v) => `${outerOf(v)}px`)) }
    : { maxWidth: page.contentMaxWidth.value, marginInline: 'auto', paddingInline: outerOf(fixed) }
  const containerClass = auto ? 'rb-pi' : undefined
  const regions = template.regions.filter((r) => editor || visible(r.hidden))
  // La cabecera y el pie del sitio se dibujan siempre a todo el ancho (fuera de las regiones), salvo que el
  // diseño los deshabilite con `showHeader`/`showFooter`. Si están colocados como elemento, se usa su
  // configuración (p. ej. el nombre de la sección debajo del logo).
  const chrome = (() => {
    let header: ElementInstance | null = null
    let footer: ElementInstance | null = null
    for (const region of regions) {
      const containers = isGridRegion(region) ? (region.grid?.cells ?? []) : region.columns
      for (const container of containers) {
        for (const el of container.elements) {
          if (!header && el.type === 'cabecera-sitio') header = el
          if (!footer && el.type === 'pie-sitio') footer = el
        }
      }
    }
    return { header, footer }
  })()
  const vars = pageVars(page, template.styles, settings, fixed) as Record<string, string>
  if (auto) {
    delete vars['--nt-title-size']
    delete vars['--nt-summary-size']
    Object.assign(vars, rbVars('nts', perViewport((v) => `${scaleFont(page.titleSize.value, v)}px`)), rbVars('nss', perViewport((v) => `${scaleFont(page.summarySize.value, v)}px`)))
  }

  return (
    <div
      className={`site-root text-site-text ${auto ? 'rb-nts rb-nss' : ''}`}
      style={{ ...(vars as CSSProperties), background: page.pageBg.value, fontFamily: 'var(--site-font-body)', overflowX: 'clip' }}
      data-testid={testId ?? (section ? 'section-page' : 'note-page')}
      data-template={template.id}
      data-breakpoint={bp}
    >
      {/* La cabecera y el pie se dibujan siempre (fuera de las regiones, a todo el ancho) salvo que el
          diseño los deshabilite. En el editor se dibujan dentro de su región para poder editarlos. */}
      {template.showHeader && !editor && <SiteMenuHeader pageType={section ? 'seccion' : 'nota'} categoryId={section?.category.id} settings={settings} subtitle={chrome.header?.config.showSection ? (note?.section ?? section?.category.name) : undefined} />}
      {/* Estructura de regiones: grilla de 12 columnas como Portada (ADR 0005). En escritorio las
          regiones van lado a lado según su posición (x/y/span/h); por debajo de 1024 px se apilan en
          orden de lectura. La separación entre filas es la de regiones. */}
      <div className="grid grid-cols-12" style={{ columnGap: page.columnGap.value, rowGap: page.regionGap.value }}>
        {regions.map((region) => {
        const hiddenHere = !auto && !visibleAt(region.hidden, bp)
        const gridMode = isGridRegion(region) && region.grid
        const stackedAt = (v: Breakpoint) => v === 'mobile' || (v === 'tablet' && region.tablet === 'apiladas')
        const stacked = !auto && stackedAt(fixed)
        const cols = stacked && region.stackOrder === 'invertido' ? [...region.columns].reverse() : region.columns
        const full = region.style.contentWidth === 'completo'
        const rStyle = regionVars(region.style, page, fixed) as Record<string, string>
        if (auto) {
          // Margen lateral de la región: como mucho 16 px en móvil.
          const padX = region.style.paddingX ?? 0
          delete rStyle.paddingLeft
          delete rStyle.paddingRight
          Object.assign(rStyle, rbVars('pi', perViewport((v) => `${v === 'mobile' ? Math.min(padX, 16) : padX}px`)))
        }
        const columnsTemplate = region.columns.map((c) => `minmax(0, ${c.span}fr)`).join(' ')
        // Columnas lado a lado o apiladas (en el orden elegido) según el tamaño de pantalla.
        const layoutStyle: CSSProperties = auto
          ? { ...rbVars('gtc', perViewport((v) => (stackedAt(v) ? 'minmax(0, 1fr)' : columnsTemplate))), columnGap: page.columnGap.value, rowGap: 'var(--nt-element-gap)' }
          : stacked
            ? { gap: 'var(--nt-element-gap)' }
            : { gridTemplateColumns: columnsTemplate, columnGap: page.columnGap.value }
        const order = (i: number) => perViewport((v) => (stackedAt(v) && region.stackOrder === 'invertido' ? region.columns.length - 1 - i : i))
        // El fondo de la región va en la fila (a todo el ancho) o en su caja (dentro del contenedor).
        if (region.style.fullBleed) delete rStyle.background
        const body = gridMode ? (
          <GridRegionView
            region={region}
            note={note}
            section={section}
            notes={notes}
            settings={settings}
            mode={mode}
            bp={bp}
            visible={visible}
            hideClass={hideClass}
            editor={editor}
            pageId={template.id}
            objectName={region.name}
            siteBackground={settings.theme.light.background}
            doc={data}
            hiddenElements={hiddenElements}
            showHeader={template.showHeader}
            showFooter={template.showFooter}
          />
        ) : (
          <div className={auto ? 'grid rb-gtc' : stacked ? 'flex flex-col' : 'grid'} style={layoutStyle}>
            {cols.map((column, i) => {
              // La cabecera y el pie nunca se dibujan dentro de la región: en el sitio se extraen (van a todo
              // el ancho, arriba/abajo) y en el editor solo se ocultan si el diseño los deshabilitó.
              const items = column.elements.filter((el) => {
                if (el.type === 'cabecera-sitio') return Boolean(editor) && template.showHeader
                if (el.type === 'pie-sitio') return Boolean(editor) && template.showFooter
                return Boolean(editor) || (visible(el.hidden) && !hiddenElements?.has(el.id))
              })
              const spans = perViewport((v) => (stackedAt(v) ? 12 : column.span))
              const children = items.map((el) => {
                const hiddenEl = !auto && !visibleAt(el.hidden, bp)
                const content = <ElementContent el={el} note={note} section={section} notes={notes} settings={settings} mode={mode} bp={bp} span={stacked ? 12 : column.span} spans={spans} />
                const look = elementLook(el, bp)
                const node = (
                  <div style={look.style} data-testid={`nt-el-${el.id}`} data-type={el.type} className={`min-w-0 ${look.className} ${hideClass(el.hidden)}`}>
                    {content}
                  </div>
                )
                return <Fragment key={el.id}>{editor ? editor.element(el, region, column, node, hiddenEl) : content === null ? null : node}</Fragment>
              })
              const list = (
                <div className={`flex min-w-0 flex-col ${auto ? 'rb-ord' : ''}`} style={{ gap: 'var(--nt-element-gap)', ...(auto ? rbVars('ord', order(i)) : {}) }} data-testid={`nt-col-${column.id}`}>
                  {children}
                </div>
              )
              return <Fragment key={column.id}>{editor ? editor.column(column, region, list) : list}</Fragment>
            })}
          </div>
        )
        const row = (
          <RegionBackground style={region.style} inheritedBg={page.containerBg.value} note={note}>
            {(regionBackground) => {
              const hasBackgroundImage = region.style.bgImageFrom === 'imagen-principal' && Boolean(note?.image) && Boolean(regionBackground)
              if (regionBackground) delete rStyle.background
              const baseBg = region.style.bg ?? page.containerBg.value
              const heroHeight = 'clamp(220px, 34vw, 420px)'
              const bleedStyle = region.style.fullBleed ? ({ background: baseBg, '--bleed': baseBg, position: 'relative' } as CSSProperties) : undefined
              const containerSurface = baseBg
              const innerStyle = (gridMode ? { position: 'relative' as const } : full ? { ...rStyle, position: 'relative' as const, paddingLeft: 0, paddingRight: 0 } : { ...rStyle, position: 'relative' as const }) as CSSProperties
              const heroContentStyle = hasBackgroundImage
                ? ({
                    position: 'relative',
                    zIndex: 1,
                    minHeight: heroHeight,
                    display: 'flex',
                    alignItems: 'center',
                  } as CSSProperties)
                : ({ position: 'relative', zIndex: 1 } as CSSProperties)
              const regionShellStyle = (
                region.style.fullBleed
                  ? {
                      ...bleedStyle,
                      ...(regionBackground ? { background: regionBackground, '--bleed-bg': regionBackground } : {}),
                    }
                  : undefined
              ) as CSSProperties | undefined
              const centeredWrapStyle = {
                ...containerStyle,
                background: region.style.fullBleed ? undefined : regionBackground ? regionBackground : containerSurface,
              } as CSSProperties
              return (
                <div
                  style={regionShellStyle}
                  className={`${region.style.fullBleed ? 'site-bleed' : ''} ${hideClass(region.hidden)}`.trim() || undefined}
                  data-testid={`nt-region-${region.id}`}
                  data-region-name={region.name}
                >
                  <div className={containerClass} style={centeredWrapStyle}>
                    <div className={!gridMode && auto && !full ? 'rb-pi' : undefined} style={innerStyle}>
                      <div style={heroContentStyle}>
                        <div className="w-full">{body}</div>
                      </div>
                    </div>
                  </div>
                </div>
              )
            }}
          </RegionBackground>
        )
        // Cada región ocupa su lugar en la grilla de 12 columnas (x/y/span/h, como Portada). En el sitio
        // público la posición va en variables y la elige CSS: lado a lado en escritorio y apilada por
        // debajo de 1024 px (ADR 0026). Con un tamaño fijo solo se usa la posición de escritorio.
        const cellStyle: CSSProperties = auto
          ? {
              ...rbVars('gc', { desktop: regionStyle(region).gridColumn, tablet: '1 / -1', mobile: '1 / -1' }),
              ...rbVars('gr', { desktop: regionStyle(region).gridRow, tablet: 'auto', mobile: 'auto' }),
            }
          : fixed === 'desktop'
            ? regionStyle(region)
            : { gridColumn: '1 / -1' }
        return (
          <div key={region.id} className={`min-w-0 ${auto ? 'rb-gc rb-gr' : ''}`.trim()} style={cellStyle} data-testid={`nt-cell-${region.id}`}>
            {editor ? editor.region(region, row, hiddenHere) : row}
          </div>
        )
      })}
      </div>
      {template.showFooter && !editor && <SiteFooter settings={settings} />}
    </div>
  )
}
