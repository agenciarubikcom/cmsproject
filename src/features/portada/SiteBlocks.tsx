// Cómo se ve cada bloque de Portada en el sitio. Lo usan la vista previa (PRT-005) y Modo Contenido
// (PRT-001), para que el editor se vea igual que el sitio. En el editor, cada noticia se envuelve
// con sus controles (arrastre, menú, enlace al editor) a través de `slots`; en la vista previa no.
import type { HTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useNoteHref, useSiteSurface } from '../general/site/surface'
import { BannerModule } from '../banners/BannerModule'
import { rbVars, type PerViewport, type ViewBreakpoint } from '../general/site/responsive'
import { getBlockConfig } from './blockLayout'
import { getBlockDesign } from './blockDesign'
import { BlockFrame } from './BlockFrame'
import { BlockGridView } from './BlockGridView'
import { usePortada } from './portadaStoreContext'
import { regionStyle, templateRegions } from './regionLayout'
import { displayCopete, displayKicker, displayMedia, displayTitle, displayTitleStyle, formatDate, getTemplate, hasMedia, resolveItems, type ResolvedItem } from './selectors'
import { PromoMedia, type VideoMode } from '../contenidos/PromoMedia'
import { PortadaModule } from '../reutilizables/PortadaModule'
import type { Page, PortadaData, PortadaObject } from './types'

/** Dirección en la que se ordenan las noticias de un bloque (para el indicador al arrastrar). */
export type ItemAxis = 'x' | 'y'

export interface SiteSlots {
  /** Envuelve cada noticia (en el editor: arrastre, menú y marcas). Debe devolver un único elemento. */
  wrap?: (r: ResolvedItem, index: number, node: ReactNode, axis: ItemAxis) => ReactNode
  /** Título de cada noticia (en el editor: enlace a su editor). */
  title?: (r: ResolvedItem) => ReactNode
  /** Atributos del contenedor directo de las noticias (en el editor: zona donde se sueltan). */
  listProps?: HTMLAttributes<HTMLElement> & { 'data-testid'?: string }
  /** Qué mostrar si el bloque no tiene noticias (la vista previa no muestra nada). */
  empty?: ReactNode
}

function Meta({ r, object }: { r: ResolvedItem; object: PortadaObject }) {
  if (!object.showAuthor && !object.showDate) return null
  return (
    <p className="mt-1 text-[11px] text-site-text-secondary">
      {object.showAuthor && r.note.author}
      {object.showAuthor && object.showDate && ' · '}
      {object.showDate && formatDate(r.note.date)}
    </p>
  )
}

/** Cuerpo de un bloque de noticias (destacado, listado, últimas, carrusel o grilla) con el aspecto del sitio. */
export function SiteObjectBody({
  object,
  items,
  page,
  bp,
  slots = {},
  siteBackground,
  tileLink,
  tileActions,
  videoMode = 'loop',
  fullWidth,
  testId,
}: {
  object: PortadaObject
  items: ResolvedItem[]
  page: Page
  /** 'auto' en el sitio público: el tamaño lo elige CSS (ADR 0026). */
  bp: ViewBreakpoint
  slots?: SiteSlots
  siteBackground?: string
  /** Enlace de cada noticia de una grilla (en el editor: a su editor). */
  tileLink?: (r: ResolvedItem) => { to: string; state?: unknown; label: string }
  /** Controles sobre cada noticia de una grilla (en el editor). */
  tileActions?: (r: ResolvedItem) => ReactNode
  /** Videos de las promos: en el editor, solo la imagen ('poster'); en el sitio, en loop. */
  videoMode?: VideoMode
  /** En qué tamaños ocupa todo el ancho de la página: ahí su fondo puede llegar a los bordes (ADR 0034). */
  fullWidth?: PerViewport<boolean>
  testId?: string
}) {
  const { data } = usePortada()
  const { isPublic } = useSiteSurface()
  const noteHref = useNoteHref()
  // En el sitio público, cada título lleva a su noticia; en el panel, lo que pase el editor (slots).
  const title = (r: ResolvedItem) =>
    slots.title ? (
      slots.title(r)
    ) : isPublic ? (
      <Link to={noteHref(r.note)} className="hover:underline">
        {displayTitle(r)}
      </Link>
    ) : (
      displayTitle(r)
    )
  const siteTileLink = isPublic ? (r: ResolvedItem) => ({ to: noteHref(r.note), label: displayTitle(r) }) : undefined
  const wrap = (r: ResolvedItem, i: number, node: ReactNode, axis: ItemAxis) => (slots.wrap ? slots.wrap(r, i, node, axis) : node)
  const list = slots.listProps ?? {}
  const empty = items.length === 0
  if (empty && !slots.empty) return null

  if (object.type === 'grilla') {
    // Layout de escritorio, tablet o móvil del bloque; el marco aplica fondo, colores, encabezado y sponsor.
    return (
      <div data-testid={testId}>
        {empty ? (
          <div {...list}>{slots.empty}</div>
        ) : (
          <div {...list}>
            <BlockFrame design={getBlockDesign(page, object.id)} objectId={object.id} objectName={object.name} pageId={page.id} doc={data} breakpoint={bp} siteBackground={siteBackground} fullWidth={fullWidth}>
              <BlockGridView items={items} config={getBlockConfig(page, object.id)} breakpoint={bp} tileLink={tileLink ?? siteTileLink} tileActions={tileActions} videoMode={videoMode} />
            </BlockFrame>
          </div>
        )}
      </div>
    )
  }

  const img = (r: ResolvedItem) => object.showImage && object.style !== 'solo-texto' && !r.item.hideAdjunto && hasMedia(r)
  // Imagen o video de la promo (o de la nota), con el tamaño y la forma de cada formato.
  const media = (r: ResolvedItem, className: string) => <PromoMedia {...displayMedia(r)} mode={videoMode} className={className} title={displayTitle(r)} />
  const copete = (r: ResolvedItem) => object.showCopete && !r.item.hideCopete
  const compact = object.style === 'compacto'
  const heading = <h3 className="mb-2 border-b-2 border-site-text pb-1 text-xs font-bold tracking-wider uppercase">{object.name}</h3>

  if (object.type === 'destacado') {
    return (
      <div {...list} data-testid={list['data-testid'] ?? testId}>
        {empty
          ? slots.empty
          : items.map((r, i) =>
              wrap(
                r,
                i,
                <article key={r.note.id} className="border-b border-site-border pb-5">
                  {img(r) && media(r, 'mb-3 aspect-video w-full rounded')}
                  <p className="text-[11px] font-bold tracking-wider text-site-accent uppercase">{displayKicker(r)}</p>
                  <h2 className="mt-1 font-site-heading text-3xl leading-tight font-bold text-site-text" style={displayTitleStyle(r)}>{title(r)}</h2>
                  {copete(r) && <p className="mt-2 font-site-summary text-base text-site-text-secondary">{displayCopete(r)}</p>}
                  <Meta r={r} object={object} />
                </article>,
                'y',
              ),
            )}
      </div>
    )
  }

  if (object.type === 'carrusel') {
    return (
      <section data-testid={testId}>
        {heading}
        <div {...list} className={`flex gap-3 overflow-x-auto pb-2 ${list.className ?? ''}`}>
          {empty
            ? slots.empty
            : items.map((r, i) =>
                wrap(
                  r,
                  i,
                  <article key={r.note.id} className="w-44 shrink-0">
                    {img(r) && media(r, 'mb-2 aspect-video w-full rounded')}
                    <h4 className="font-site-heading text-sm leading-snug font-bold" style={displayTitleStyle(r)}>{title(r)}</h4>
                  </article>,
                  'x',
                ),
              )}
        </div>
      </section>
    )
  }

  if (object.type === 'ultimas') {
    return (
      <section data-testid={testId}>
        {heading}
        <ol {...(list as HTMLAttributes<HTMLOListElement>)} className={`space-y-2 ${list.className ?? ''}`}>
          {empty
            ? slots.empty
            : items.map((r, i) =>
                wrap(
                  r,
                  i,
                  <li key={r.note.id} className="flex gap-2 border-b border-site-border pb-2">
                    <span className="font-site-heading text-xl leading-none font-bold text-site-text-secondary">{i + 1}</span>
                    <div>
                      <h4 className="font-site-heading text-sm leading-snug font-semibold" style={displayTitleStyle(r)}>{title(r)}</h4>
                      <Meta r={r} object={object} />
                    </div>
                  </li>,
                  'y',
                ),
              )}
        </ol>
      </section>
    )
  }

  return (
    <section data-testid={testId}>
      {heading}
      <div {...list} className={`${compact ? 'space-y-2' : 'grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4'} ${list.className ?? ''}`}>
        {empty
          ? slots.empty
          : items.map((r, i) =>
              wrap(
                r,
                i,
                <article key={r.note.id} className={compact ? 'flex gap-2 border-b border-site-border pb-2' : ''}>
                  {img(r) && media(r, compact ? 'h-12 w-16 shrink-0 rounded' : 'mb-2 aspect-video w-full rounded')}
                  <div>
                    <h4 className={`font-site-heading leading-snug font-bold ${compact ? 'text-sm' : 'text-lg'}`} style={displayTitleStyle(r)}>{title(r)}</h4>
                    {copete(r) && !compact && <p className="mt-1 font-site-summary text-sm text-site-text-secondary">{displayCopete(r)}</p>}
                    <Meta r={r} object={object} />
                  </div>
                </article>,
                compact ? 'y' : 'x',
              ),
            )}
      </div>
    </section>
  )
}

/** Lo que vería el lector: solo publicadas y nunca más que la cantidad configurada. */
function visibleItems(data: PortadaData, container: Page, object: PortadaObject) {
  return resolveItems(data, container, object, { site: true })
}

/** Regiones de una página, con el aspecto del sitio. */
export function SiteLayout({ container, bp, siteBackground }: { container: Page; bp: ViewBreakpoint; siteBackground?: string }) {
  const { data } = usePortada()
  const template = getTemplate(data, container.templateId)
  if (!template) return null
  // Separación entre columnas y entre módulos: valores globales de General (--site-gap, --site-module-gap).
  return (
    <div className="grid grid-cols-12" style={{ gap: 'var(--site-gap)' }}>
      {templateRegions(template).map((region) => (
        // Fuera de escritorio, las regiones se apilan en orden de lectura. En el sitio público ('auto'),
        // la columna y la fila de cada tamaño van en variables y las elige CSS.
        <div
          key={region.id}
          className={`flex min-w-0 flex-col ${bp === 'auto' ? 'rb-gc rb-gr' : ''}`}
          style={{
            ...(bp === 'auto'
              ? { ...rbVars('gc', { desktop: regionStyle(region).gridColumn, tablet: '1 / -1', mobile: '1 / -1' }), ...rbVars('gr', { desktop: regionStyle(region).gridRow, tablet: 'auto', mobile: 'auto' }) }
              : bp === 'desktop'
                ? regionStyle(region)
                : { gridColumn: '1 / -1' }),
            gap: 'var(--site-module-gap)',
          }}
        >
          {(template.regions[region.id] ?? [])
            .map((id) => data.objects[id])
            .filter(Boolean)
            .map((object) =>
              object.type === 'modulo' ? (
                // Módulo reutilizable (ADR 0019): definición compartida + ajustes de este lugar.
                <PortadaModule key={object.id} object={object} page={container} bp={bp} span={bp === 'desktop' ? region.span : 12} spans={{ desktop: region.span, tablet: 12, mobile: 12 }} fullWidth={{ desktop: region.span === 12, tablet: true, mobile: true }} />
              ) : object.type === 'banner' ? (
                // Publicidad: espacio reservado con el tamaño del dispositivo simulado; el código no se ejecuta.
                <BannerModule key={object.id} object={object} device={bp} mode="preview" />
              ) : (
                <SiteObjectBody key={object.id} object={object} items={visibleItems(data, container, object)} page={container} bp={bp} siteBackground={siteBackground} fullWidth={{ desktop: region.span === 12, tablet: true, mobile: true }} testId={object.type === 'grilla' ? `preview-grid-${object.id}` : undefined} />
              ),
            )}
        </div>
      ))}
    </div>
  )
}
