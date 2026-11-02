import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useSiteSurface } from '../general/site/surface'
import { effectiveLayout } from './blockLayout'
import { PromoMedia, type VideoMode } from '../contenidos/PromoMedia'
import { displayCopete, displayKicker, displayMedia, displayTitle, displayTitleStyle, hasMedia, type ResolvedItem } from './selectors'
import type { BlockLayoutConfig, Breakpoint, GridCell, PortadaItem, TileLayout } from './types'

const ASPECT_CLASS: Record<TileLayout['aspect'], string> = {
  libre: 'min-h-0 flex-1',
  '16:9': 'aspect-video',
  '4:3': 'aspect-[4/3]',
  '1:1': 'aspect-square',
}

/** Tarjeta de una noticia en un bloque en grilla. Solo cambia la presentación, nunca la noticia. */
export function GridTile({ r, layout, density = 'normal', videoMode = 'loop' }: { r: ResolvedItem; layout: TileLayout; density?: 'normal' | 'compacta'; videoMode?: VideoMode }) {
  const { show } = layout
  const hasImage = show.image && hasMedia(r) && layout.variant !== 'solo-texto'
  const variant = hasImage ? layout.variant : 'solo-texto'
  const compact = density === 'compacta'
  // Imagen o video de la promo (o de la nota).
  const media = (className: string) => <PromoMedia {...displayMedia(r)} mode={videoMode} className={className} title={displayTitle(r)} />
  const titleClass = compact ? 'font-site-heading text-[11px] leading-tight font-semibold' : 'font-site-heading text-base leading-snug font-bold'
  // El tamaño elegido en la promo; la vista compacta de Modo Contenido usa siempre el más chico.
  const titleStyle = compact ? undefined : displayTitleStyle(r)
  const text = (onImage: boolean) => (
    <div className={`min-w-0 ${compact ? 'p-1.5' : 'p-2.5'}`}>
      {show.section && <p className={`font-site-meta text-[10px] font-bold ${onImage ? 'text-white/90' : 'text-site-accent'}`}>{displayKicker(r)}</p>}
      {show.title && (
        <h4 className={`${titleClass} ${onImage ? 'text-white' : 'text-site-text'} line-clamp-3`} style={titleStyle}>
          {displayTitle(r)}
        </h4>
      )}
      {show.copete && !compact && <p className={`mt-1 line-clamp-3 font-site-summary text-xs ${onImage ? 'text-white/90' : 'text-site-text-secondary'}`}>{displayCopete(r)}</p>}
    </div>
  )

  if (variant === 'superpuesta') {
    return (
      <article className="relative h-full overflow-hidden rounded bg-site-secondary">
        {media('absolute inset-0 size-full')}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-black/85 via-black/55 to-transparent pt-6">{text(true)}</div>
      </article>
    )
  }
  if (variant === 'imagen-izquierda') {
    return (
      <article className="flex h-full overflow-hidden rounded bg-site-card ring-1 ring-site-border">
        {media(`w-2/5 shrink-0 ${layout.aspect === 'libre' ? 'h-full' : `self-start ${ASPECT_CLASS[layout.aspect]}`}`)}
        {text(false)}
      </article>
    )
  }
  if (variant === 'imagen-arriba') {
    return (
      <article className="flex h-full flex-col overflow-hidden rounded bg-site-card ring-1 ring-site-border">
        {media(`w-full shrink-0 ${ASPECT_CLASS[layout.aspect]}`)}
        {text(false)}
      </article>
    )
  }
  return <article className="h-full overflow-hidden rounded border-t-2 border-site-primary bg-site-card ring-1 ring-site-border">{text(false)}</article>
}

function cellVars(prefix: string, c: GridCell | undefined): Record<string, number> {
  return c ? { [`--${prefix}-x`]: c.x, [`--${prefix}-y`]: c.y, [`--${prefix}-w`]: c.w, [`--${prefix}-h`]: c.h } : {}
}

interface BlockGridViewProps {
  items: ResolvedItem[]
  config: BlockLayoutConfig
  /** Fuerza un tamaño de pantalla; sin él (o con 'auto'), el tamaño se elige con media queries (sitio público). */
  breakpoint?: Breakpoint | 'auto'
  density?: 'normal' | 'compacta'
  /** Alto de una fila en píxeles. */
  rowHeight?: number
  /** Si se indica, cada tarjeta es un enlace (en Modo Contenido, al editor de la noticia). */
  tileLink?: (r: ResolvedItem) => { to: string; state?: unknown; label: string }
  /** Controles sobre cada tarjeta (en Modo Contenido: editar, cambiar, quitar). */
  tileActions?: (r: ResolvedItem) => ReactNode
  /** Videos de las promos: 'poster' en el editor, 'loop' en el sitio. */
  videoMode?: VideoMode
}

/** Una celda de la grilla: su elemento (id y layout) y qué dibujar adentro. */
export interface GridCellEntry {
  item: PortadaItem
  node: ReactNode
  /** Clases extra del contenedor de la celda (p. ej. `group/tile relative` para controles encima). */
  className?: string
}

/**
 * Grilla de 12 columnas (CSS grid) con cualquier contenido en sus celdas. En la vista previa usa las
 * celdas de escritorio, tablet y móvil con media queries (`.block-grid` en index.css); con
 * `breakpoint` se fuerza un tamaño. `layouts` dice qué distribución usa cada tamaño de pantalla (un módulo
 * angosto usa la de móvil también en escritorio, `gridBreakpoint`). La usan los bloques en grilla (noticias) y los módulos
 * reutilizables (noticias, imágenes, videos y HTML).
 */
export function GridCellsView({
  entries,
  config,
  breakpoint,
  layouts = { desktop: 'desktop', tablet: 'tablet', mobile: 'mobile' },
  density = 'normal',
  rowHeight = 44,
  clipCells = true,
  contentRows = false,
}: {
  entries: GridCellEntry[]
  config: BlockLayoutConfig
  breakpoint?: Breakpoint | 'auto'
  layouts?: Record<Breakpoint, Breakpoint>
  density?: 'normal' | 'compacta'
  rowHeight?: number
  clipCells?: boolean
  contentRows?: boolean
}) {
  const all = entries.map((e) => e.item)
  const cellsOf = { desktop: effectiveLayout(all, config, 'desktop').cells, tablet: effectiveLayout(all, config, 'tablet').cells, mobile: effectiveLayout(all, config, 'mobile').cells }
  const desktop = cellsOf[layouts.desktop]
  const tablet = cellsOf[layouts.tablet]
  const mobile = cellsOf[layouts.mobile]
  const forced = breakpoint && breakpoint !== 'auto' ? cellsOf[breakpoint] : null
  return (
    <div
      className="block-grid"
      style={{ '--block-row': `${rowHeight}px`, '--block-rows': contentRows ? `minmax(${rowHeight}px, auto)` : `${rowHeight}px`, '--block-gap': density === 'compacta' ? '6px' : '12px' } as CSSProperties}
      data-testid="block-grid"
    >
      {entries.map(({ item, node, className = '' }) => {
        const id = item.id ?? item.noteId
        const cell = forced?.get(id)
        const style = forced
          ? cell
            ? { gridColumn: `${cell.x + 1} / span ${cell.w}`, gridRow: `${cell.y + 1} / span ${cell.h}` }
            : {}
          : ({ ...cellVars('d', desktop.get(id)), ...cellVars('t', tablet.get(id)), ...cellVars('m', mobile.get(id)) } as CSSProperties)
        const baseClass = forced ? `min-w-0${clipCells ? ' overflow-hidden' : ''}` : clipCells ? 'block-tile' : 'block-cell'
        return (
          <div key={id} className={`${baseClass} ${className}`.trim()} style={style} data-testid={`tile-${id}`}>
            {node}
          </div>
        )
      })}
    </div>
  )
}

/** Bloque en grilla de noticias (tarjetas con `GridTile`), sobre `GridCellsView`. */
export function BlockGridView({ items, config, breakpoint, density = 'normal', rowHeight = 44, tileLink, tileActions, videoMode = 'loop' }: BlockGridViewProps) {
  const { isPublic } = useSiteSurface()
  const entries: GridCellEntry[] = items.flatMap((r) => {
    const layout = r.item.layout
    if (!layout) return []
    const tile = <GridTile r={r} layout={layout} density={density} videoMode={videoMode} />
    const link = tileLink?.(r)
    const node = (
      <>
        {link ? (
          <Link
            to={link.to}
            state={link.state}
            title={link.label}
            aria-label={link.label}
            draggable={false}
            className={
              isPublic
                ? 'block size-full rounded transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-site-accent'
                : 'block size-full rounded transition hover:opacity-90 hover:ring-2 hover:ring-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none'
            }
            data-testid={`grid-note-edit-${r.note.id}`}
          >
            {tile}
          </Link>
        ) : (
          tile
        )}
        {tileActions?.(r)}
      </>
    )
    return [{ item: { ...r.item, id: r.item.id ?? r.note.id }, node, className: tileActions ? 'group/tile relative' : '' }]
  })
  return <GridCellsView entries={entries} config={config} breakpoint={breakpoint} density={density} rowHeight={rowHeight} />
}
