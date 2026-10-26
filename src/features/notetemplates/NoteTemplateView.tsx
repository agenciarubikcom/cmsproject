// Una nota (o una sección, ADR 0020) dibujada con su plantilla (ADR 0010). Es el ÚNICO componente de
// presentación: lo usan la vista previa de la nota (Contenidos), la de la sección (Categorías), la
// vista previa del editor de plantillas y el lienzo del editor (que solo agrega marcos alrededor).
// Así no hay dos implementaciones visuales distintas.
import { Fragment, type CSSProperties, type ReactNode } from 'react'
import { ArticleBody } from '../contenidos/ArticleBody'
import { EmbedBanner, NoteEmbedView } from '../contenidos/NoteEmbedView'
import type { SelectionContext } from '../contenidos/selection'
import { defaultSelection } from '../contenidos/selection'
import { formatDateTime, plainText, readingMinutes, wordCount } from '../contenidos/selectors'
import type { Note, NoteEmbed } from '../contenidos/types'
import { SiteFooter } from '../general/site/SiteChrome'
import { SiteMenuHeader } from '../menus/SiteMenuHeader'
import type { SiteSettings } from '../general/types'
import { ELEMENT_TYPES } from './catalog'
import { visibleAt } from './model'
import { elementCss, pageVars, regionVars, resolvePage, scaleFont } from './styles'
import type { Breakpoint, ElementInstance, NoteTemplate, TemplateColumn, TemplateRegion } from './types'
import { MediaImg } from '../../components/ui/MediaImg'
import { Link } from 'react-router-dom'
import { authorHref, tagHref, useSiteSurface } from '../general/site/surface'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import { useUsuarios } from '../usuarios/usuariosStoreContext'
import { NoteModule } from '../reutilizables/NoteModule'
import type { SectionSubject } from './section'
import { hideClasses, perViewport, rbVars, VIEWPORTS, type PerViewport, type ViewBreakpoint } from '../general/site/responsive'
import { SectionHeader, SectionList } from './SectionElements'

/** Marcos del editor (solo en el lienzo). Sin esto, la vista es la del lector. */
export interface TemplateEditorHooks {
  element: (el: ElementInstance, region: TemplateRegion, column: TemplateColumn, node: ReactNode, hiddenHere: boolean) => ReactNode
  column: (column: TemplateColumn, region: TemplateRegion, children: ReactNode) => ReactNode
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

/** Tags de la nota: en el sitio, cada uno lleva a su página (ADR 0030); en el panel, solo el nombre. */
function TagChips({ note, hash }: { note: Note; hash: boolean }) {
  const { isPublic } = useSiteSurface()
  const { tags } = useTaxonomy()
  const className = 'rounded-full bg-site-card px-2.5 py-0.5 font-site-meta text-xs font-medium text-site-text'
  return note.tagIds.map((id, i) => {
    const tag = tags.find((t) => t.id === id)
    const name = tag?.name ?? note.tags[i]
    if (!name) return null
    const label = `${hash ? '#' : ''}${name}`
    return (
      <li key={id} className={className}>
        {isPublic && tag?.active ? (
          <Link to={tagHref(tag)} className="hover:underline">
            {label}
          </Link>
        ) : (
          label
        )}
      </li>
    )
  })
}

/** Firma de la nota: en el sitio, lleva a la página del autor (ADR 0030); en el panel, solo el nombre. */
function AuthorName({ note }: { note: Note }) {
  const { isPublic } = useSiteSurface()
  const name = note.author || 'Sin autor'
  return <span className="font-semibold text-site-text">{isPublic ? <AuthorLink authorId={note.authorId} name={name} /> : name}</span>
}

function AuthorLink({ authorId, name }: { authorId: string; name: string }) {
  const { users } = useUsuarios()
  const author = users.find((u) => u.id === authorId)
  return author ? (
    <Link to={authorHref(author, users)} className="hover:underline">
      {name}
    </Link>
  ) : (
    name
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
        <h1 className="font-site-heading text-site-text" style={{ fontSize: 'var(--nt-title-size)', fontWeight: 'var(--nt-title-weight)' as CSSProperties['fontWeight'], lineHeight: 'var(--nt-title-lh)', textAlign: 'var(--nt-title-align)' as CSSProperties['textAlign'], overflowWrap: 'anywhere' }}>
          {note.title || 'Sin título'}
        </h1>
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
      if (c.showAuthor) parts.push(<AuthorName key="a" note={note} />)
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
        <ul className="flex flex-wrap gap-1.5" style={{ justifyContent: el.style.align === 'center' ? 'center' : el.style.align === 'right' ? 'flex-end' : undefined }}>
          <TagChips note={note} hash={Boolean(c.hashPrefix)} />
        </ul>
      ) : (
        empty('esta nota no tiene tags')
      )
    case 'imagen': {
      if (!note.image) return empty('esta nota no tiene imagen')
      const ratio = c.imageRatio === 'original' ? undefined : c.imageRatio
      const narrow = c.imageWidth === 'lectura'
      return (
        <figure style={narrow ? { maxWidth: 'var(--nt-reading)', ...ALIGN_MARGIN[el.style.align ?? 'left'] } : undefined}>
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

export function NoteTemplateView({ template, note, section, notes, settings, breakpoint: bp, mode = 'site', editor, testId, hiddenElements }: Props) {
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
  const vars = pageVars(page, template.styles, settings, fixed) as Record<string, string>
  if (auto) {
    delete vars['--nt-title-size']
    delete vars['--nt-summary-size']
    Object.assign(vars, rbVars('nts', perViewport((v) => `${scaleFont(page.titleSize.value, v)}px`)), rbVars('nss', perViewport((v) => `${scaleFont(page.summarySize.value, v)}px`)))
  }

  return (
    <div
      className={`text-site-text ${auto ? 'rb-nts rb-nss' : ''}`}
      style={{ ...(vars as CSSProperties), background: page.pageBg.value, fontFamily: 'var(--site-font-body)' }}
      data-testid={testId ?? (section ? 'section-page' : 'note-page')}
      data-template={template.id}
      data-breakpoint={bp}
    >
      {regions.map((region) => {
        const hiddenHere = !auto && !visibleAt(region.hidden, bp)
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
        const rowBg = region.style.fullBleed ? rStyle.background : undefined
        if (region.style.fullBleed) delete rStyle.background
        const body = (
          <div className={auto ? 'grid rb-gtc' : stacked ? 'flex flex-col' : 'grid'} style={layoutStyle}>
            {cols.map((column, i) => {
              const items = column.elements.filter((el) => editor || (visible(el.hidden) && !hiddenElements?.has(el.id)))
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
          <div
            style={rowBg ? ({ background: rowBg, '--bleed': rowBg } as CSSProperties) : undefined}
            className={`${rowBg ? 'site-bleed' : ''} ${hideClass(region.hidden)}`.trim() || undefined}
            data-testid={`nt-region-${region.id}`}
            data-region-name={region.name}
          >
            <div className={full ? undefined : containerClass} style={full ? { background: rowBg ? undefined : 'var(--site-bg)' } : { ...containerStyle, background: rowBg ? undefined : 'var(--site-bg)' }}>
              <div className={auto && !full ? 'rb-pi' : undefined} style={full ? { ...rStyle, paddingLeft: 0, paddingRight: 0 } : rStyle}>
                {body}
              </div>
            </div>
          </div>
        )
        // Separación entre regiones: en el color del contenedor. Después del pie del sitio, nada.
        const onlyChrome = region.columns.every((c) => c.elements.every((e) => e.type === 'pie-sitio')) && region.columns.some((c) => c.elements.length > 0)
        const gap = onlyChrome ? null : <div className={`${containerClass ?? ''} ${hideClass(region.hidden)}`.trim() || undefined} style={{ ...containerStyle, background: 'var(--site-bg)', height: page.regionGap.value }} aria-hidden />
        return (
          <Fragment key={region.id}>
            {editor ? editor.region(region, row, hiddenHere) : row}
            {gap}
          </Fragment>
        )
      })}
    </div>
  )
}
