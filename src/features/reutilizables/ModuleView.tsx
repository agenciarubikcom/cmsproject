// Cómo se ve un módulo reutilizable en el sitio (ADR 0019). Un solo componente para Portada, las
// plantillas de notas y la vista previa del generador, con los tokens del sitio (`*-site-*`):
// tarjetas, o la grilla de 12 columnas con el marco de los bloques en grilla (BlockFrame + BlockGridView).
// Las noticias las elige `selectNotes` (no hay otro motor) y nunca se ejecuta HTML.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useNoteHref, useSiteSurface } from '../general/site/surface'
import { PromoMedia, type VideoMode } from '../contenidos/PromoMedia'
import { BlockFrame } from '../portada/BlockFrame'
import { GridCellsView, GridTile, type GridCellEntry } from '../portada/BlockGridView'
import { PublicHtmlSlot } from './PublicHtmlSlot'
import { HtmlSlotView, ImageSlotView, VideoSlotView } from './SlotContentView'
import { isNewsSlot } from './grid'
import { usePortada } from '../portada/portadaStoreContext'
import type { Breakpoint } from '../portada/types'
import { displayCopete, displayMedia, displayTitle, displayTitleStyle, formatDate, hasMedia, type ResolvedItem } from '../portada/selectors'
import type { ResolvedModule } from './types'
import type { ModuleResponsive } from './responsive'
import { perViewport, rbVars, type PerViewport } from '../general/site/responsive'

const GRID: Record<number, string> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' }
const RATIO: Record<ResolvedModule['imageRatio'], string> = { '16/9': 'aspect-video', '4/3': 'aspect-[4/3]', '1/1': 'aspect-square' }

export function ModuleView({
  resolved,
  items,
  videoMode = 'loop',
  empty,
  testId,
  breakpoint,
  responsive,
  placementId,
  fullWidth,
  density,
  surface: surfaceProp,
}: {
  resolved: ResolvedModule
  items: ResolvedItem[]
  videoMode?: VideoMode
  /** Qué mostrar sin noticias (el sitio no muestra nada; los editores, un aviso). */
  empty?: ReactNode
  testId?: string
  /** Grilla: fuerza un tamaño (vista previa del generador). Si no, el que eligió el lugar. */
  breakpoint?: Breakpoint
  /** Sitio público: columnas y grilla de cada tamaño de pantalla, elegidos por CSS (`moduleResponsive`). */
  responsive?: ModuleResponsive
  /** Grilla: colocación (para registrar los clics del sponsor). */
  placementId?: string
  /** Grilla: en qué tamaños el lugar ocupa todo el ancho de la página (su fondo puede llegar a los bordes, ADR 0034). */
  fullWidth?: PerViewport<boolean>
  /** Grilla: versión reducida (Modo Contenido compacto). */
  density?: 'normal' | 'compacta'
  /**
   * Dónde se dibuja. 'panel' (todo el CMS, incluida la vista previa): el HTML de una posición se ve
   * como marcador y nunca se ejecuta. 'public': solo para el sitio publicado (iframe sandbox).
   * Sin indicarlo, el de la superficie (`SiteSurfaceContext`), que en el panel es siempre 'panel'.
   */
  surface?: 'panel' | 'public'
}) {
  const { isPublic } = useSiteSurface()
  const noteHref = useNoteHref()
  const surface = surfaceProp ?? (isPublic ? 'public' : 'panel')
  const hasOther = Boolean(resolved.grid?.slots.some((s) => !isNewsSlot(s)))
  if (items.length === 0 && !hasOther && !empty) return null
  if (resolved.grid)
    return (
      <GridModuleView
        resolved={resolved}
        items={items}
        videoMode={videoMode}
        empty={empty}
        testId={testId}
        breakpoint={responsive ? 'auto' : (breakpoint ?? resolved.grid.breakpoint ?? 'desktop')}
        layouts={responsive?.grid}
        placementId={placementId}
        fullWidth={fullWidth}
        density={density}
        surface={surface}
      />
    )
  return (
    <section data-testid={testId} data-module={resolved.moduleId} data-columns={resolved.columns}>
      {resolved.showTitle && <h3 className="mb-3 border-b-2 border-site-text pb-1 font-site-heading text-xs font-bold tracking-wider uppercase">{resolved.title}</h3>}
      {items.length === 0 ? (
        empty
      ) : (
        <div
          className={`grid gap-4 ${responsive ? 'rb-gtc' : (GRID[resolved.columns] ?? 'grid-cols-3')}`}
          style={responsive ? rbVars('gtc', perViewport((bp) => `repeat(${responsive.columns[bp]}, minmax(0, 1fr))`)) : undefined}
          data-testid={testId ? `${testId}-items` : undefined}
        >
          {items.map((r) => (
            <article key={r.note.id} className={`min-w-0 ${resolved.framed ? 'rounded border border-site-border p-2' : ''}`}>
              {resolved.showImage && hasMedia(r) && <PromoMedia {...displayMedia(r)} mode={videoMode} className={`mb-2 w-full rounded ${RATIO[resolved.imageRatio]}`} title={displayTitle(r)} />}
              <h4 className="font-site-heading text-lg leading-snug font-bold" style={displayTitleStyle(r)}>
                {surface === 'public' ? (
                  <Link to={noteHref(r.note)} className="hover:underline">
                    {displayTitle(r)}
                  </Link>
                ) : (
                  displayTitle(r)
                )}
              </h4>
              {resolved.showCopete && displayCopete(r) && <p className="mt-1 font-site-summary text-sm text-site-text-secondary">{displayCopete(r)}</p>}
              {(resolved.showAuthor || resolved.showDate) && (
                <p className="mt-1 text-2xs text-site-text-secondary">
                  {resolved.showAuthor && r.note.author}
                  {resolved.showAuthor && resolved.showDate && ' · '}
                  {resolved.showDate && formatDate(r.note.date)}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

function GridModuleView({
  resolved,
  items,
  videoMode,
  empty,
  testId,
  breakpoint,
  layouts,
  placementId,
  fullWidth,
  density = 'normal',
  surface,
}: {
  resolved: ResolvedModule
  items: ResolvedItem[]
  videoMode: VideoMode
  empty?: ReactNode
  testId?: string
  breakpoint: Breakpoint | 'auto'
  layouts?: Record<Breakpoint, Breakpoint>
  placementId?: string
  fullWidth?: PerViewport<boolean>
  density?: 'normal' | 'compacta'
  surface: 'panel' | 'public'
}) {
  const { data } = usePortada()
  const noteHref = useNoteHref()
  const grid = resolved.grid!
  const news = new Map(items.map((r) => [r.item.id, r]))
  // Cada posición con lo suyo: noticia (si la hay), imagen, video o HTML (marcador en el panel).
  const entries: GridCellEntry[] = grid.slots.flatMap((s) => {
    const kind = s.kind ?? 'noticia'
    if (kind === 'noticia') {
      const r = news.get(s.id)
      const tile = r ? <GridTile r={r} layout={s.layout} density={density} videoMode={videoMode} /> : null
      // En el sitio público, la tarjeta lleva a su noticia.
      const node = r && surface === 'public' ? <Link to={noteHref(r.note)} aria-label={displayTitle(r)} className="block size-full rounded hover:opacity-90 focus-visible:outline-2 focus-visible:outline-site-accent">{tile}</Link> : tile
      return r ? [{ item: { id: s.id, layout: s.layout, noteId: r.note.id }, node }] : []
    }
    const node =
      kind === 'imagen' ? <ImageSlotView image={s.image} doc={data} /> : kind === 'video' ? <VideoSlotView video={s.video} /> : surface === 'public' && s.html ? <PublicHtmlSlot html={s.html} /> : <HtmlSlotView html={s.html} />
    return [{ item: { id: s.id, layout: s.layout, noteId: '' }, node }]
  })
  return (
    <section data-testid={testId} data-module={resolved.moduleId} data-presentation="grid" data-breakpoint={breakpoint}>
      <BlockFrame design={grid.design} objectId={placementId ?? resolved.moduleId} objectName={resolved.title} pageId="modulo" doc={data} breakpoint={breakpoint} compact={density === 'compacta'} fullWidth={fullWidth} testId={testId ? `${testId}-frame` : undefined}>
        {entries.length === 0 ? empty : <GridCellsView entries={entries} config={grid.config} breakpoint={breakpoint} layouts={layouts} density={density} rowHeight={density === 'compacta' ? 22 : 44} />}
      </BlockFrame>
    </section>
  )
}
