// Marco visual de un bloque en grilla: fondo, colores, borde, espaciado, encabezado (título y/o
// logo) y sponsor. Envuelve la grilla de noticias sin tocarla: el encabezado y el sponsor no son
// noticias ni ocupan columnas de la distribución (ADR 0007).
import { Fragment, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { bleedClasses, hideClasses, VIEWPORTS, type PerViewport } from '../general/site/responsive'
import { headerHasLogo, headerHasTitle, resolveBlockColors, resolveHeaderColors, resolveLink, sponsorVisible, TITLE_SIZES, visibleSponsors, type LinkContext, type ResolvedLink } from './blockDesign'
import { trackSponsorClick } from './sponsorTracking'
import type { BlockDesign, BlockImage, Breakpoint, HAlign } from './types'
import { MediaImg } from '../../components/ui/MediaImg'

const JUSTIFY: Record<HAlign, CSSProperties['justifyContent']> = {
  izquierda: 'flex-start',
  centro: 'center',
  derecha: 'flex-end',
}
const TEXT_ALIGN: Record<HAlign, CSSProperties['textAlign']> = {
  izquierda: 'left',
  centro: 'center',
  derecha: 'right',
}
const ITEMS = {
  arriba: 'flex-start',
  centro: 'center',
  abajo: 'flex-end',
} as const

interface BlockFrameProps {
  design: BlockDesign
  objectId: string
  objectName: string
  pageId: string
  /** Páginas del documento (para resolver los enlaces internos). */
  doc: LinkContext
  /** Tamaño de pantalla, o 'auto' en el sitio público (lo elige CSS, ver general/site/responsive). */
  breakpoint: Breakpoint | 'auto'
  children: ReactNode
  /** Versión reducida para Modo Contenido. */
  compact?: boolean
  /** Fondo del tema del sitio (solo para el aviso de contraste; no cambia el render). */
  siteBackground?: string
  /**
   * Si es false (vistas previas del CMS), los enlaces no navegan: se muestran con su destino y el
   * clic del sponsor igual se registra (evento de medición).
   */
  navigable?: boolean
  /** Recorta el contenido a las esquinas redondeadas (desactivado en el editor, por Gridstack). */
  clip?: boolean
  /**
   * En qué tamaños de pantalla el bloque ocupa todo el ancho de la página: ahí, con su opción, el fondo llega
   * a los bordes (ADR 0034). Una columna angosta lo ocupa solo en tablet y en celular, donde se apila.
   */
  fullWidth?: PerViewport<boolean>
  testId?: string
}

function Logo({ image, scale, testId }: { image: BlockImage; scale: number; testId: string }) {
  return (
    <MediaImg
      src={image.src}
      alt={image.alt}
      draggable={false}
      data-testid={testId}
      // Conserva la proporción: nunca supera el ancho ni el alto configurados (ni el ancho disponible).
      style={{
        maxWidth: `min(${Math.round(image.maxWidth * scale)}px, 100%)`,
        maxHeight: Math.round(image.maxHeight * scale),
        width: 'auto',
        height: 'auto',
      }}
      className="block shrink-0 object-contain"
    />
  )
}

function MaybeLink({ link, children, className, testId, onActivate, navigable, label }: { link: ResolvedLink | null; children: ReactNode; className?: string; testId: string; onActivate?: () => void; navigable: boolean; label?: string }) {
  if (!link) return <>{children}</>
  const onClick = (e: MouseEvent) => {
    onActivate?.()
    if (!navigable) e.preventDefault()
  }
  return (
    <a
      href={link.href}
      target={link.newTab ? '_blank' : undefined}
      rel={link.rel}
      onClick={onClick}
      aria-label={label}
      title={navigable ? undefined : `Destino: ${link.href}${link.newTab ? ' (pestaña nueva)' : ''}`}
      data-testid={testId}
      className={`min-w-0 rounded-sm text-inherit no-underline decoration-from-font underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current ${className ?? ''}`}
    >
      {children}
    </a>
  )
}

/** Bloque en grilla con su diseño. `children` es la grilla de noticias (vista o editor Gridstack). */
export function BlockFrame({ design, objectId, objectName, pageId, doc, breakpoint, children, compact = false, siteBackground, navigable = false, clip = true, fullWidth, testId }: BlockFrameProps) {
  const { appearance: a, header: h, sponsor: s } = design
  const colors = resolveBlockColors(a, siteBackground)
  const hc = resolveHeaderColors(design, colors)
  const scale = compact ? 0.6 : 1

  const showTitle = headerHasTitle(h)
  const showLogo = headerHasLogo(h) && Boolean(h.logo.src)
  const hasBrand = h.type !== 'ninguno' && (showTitle || showLogo)
  const headerLink = h.type !== 'ninguno' ? resolveLink(h.link, doc) : null
  const titleText = h.title.text.trim() || objectName

  // Lo que cambia en el celular (sponsor en su fila, título y logo apilados) y si el sponsor se ve en
  // cada tamaño: el encabezado se arma por tamaño de pantalla.
  const headerFor = (bp: Breakpoint) => {
    const mobile = bp === 'mobile'
    const sponsorOn = sponsorVisible(s, bp)
    const sponsors = sponsorOn ? visibleSponsors(s) : []
    // En móvil el sponsor lateral pasa a una fila propia, para que nunca se solape con el título.
    const sponsorInHeader = sponsorOn && hasBrand && (s.position === 'derecha' || s.position === 'izquierda') && !mobile
    const sponsorRow = sponsorOn && !sponsorInHeader

    const titleColor = hc.title ?? undefined
    const title = showTitle && (
      <h3
        data-testid="block-title"
        className={`min-w-0 leading-tight ${compact ? '' : 'break-words'} ${h.title.uppercase ? 'tracking-wider uppercase' : ''} ${titleColor ? '' : 'text-site-text'}`}
        style={{
          fontSize: Math.max(10, Math.round(TITLE_SIZES[h.title.size].px * (compact ? 0.85 : 1))),
          fontWeight: h.title.weight,
          color: titleColor,
          textAlign: TEXT_ALIGN[h.alignment],
        }}
      >
        {h.linkTarget !== 'logo' && headerLink && !(h.linkTarget === 'ambos' && showLogo) ? (
          <MaybeLink link={headerLink} testId="block-header-link" navigable={navigable}>
            {titleText}
          </MaybeLink>
        ) : (
          titleText
        )}
      </h3>
    )
    const logo =
      showLogo &&
      (h.linkTarget === 'logo' && headerLink ? (
        <MaybeLink link={headerLink} testId="block-header-link" navigable={navigable} label={h.logo.alt || titleText}>
          <Logo image={h.logo} scale={scale} testId="block-logo" />
        </MaybeLink>
      ) : (
        <Logo image={h.logo} scale={scale} testId="block-logo" />
      ))
    const parts = h.logoPosition === 'antes' ? [logo, title] : [title, logo]
    const both = Boolean(title && logo)
    const stack = both && mobile && h.stackOnMobile
    const brandInner = (
      <div
        className="flex min-w-0 flex-wrap"
        style={{
          flexDirection: stack ? 'column' : 'row',
          alignItems: stack ? (h.alignment === 'centro' ? 'center' : h.alignment === 'derecha' ? 'flex-end' : 'flex-start') : ITEMS[h.verticalAlign],
          justifyContent: both && h.distribution === 'extremos' && !stack ? 'space-between' : JUSTIFY[h.alignment],
          gap: Math.round(h.gap * scale),
          flex: '1 1 auto',
        }}
      >
        {parts.map((p, i) =>
          p ? (
            <span key={i} className="contents">
              {p}
            </span>
          ) : null,
        )}
      </div>
    )
    // Con título y logo, un único enlace envuelve a los dos (en vez de dos enlaces al mismo destino).
    const brand =
      headerLink && h.linkTarget === 'ambos' && showLogo ? (
        <MaybeLink link={headerLink} testId="block-header-link" navigable={navigable} className="flex flex-1" label={showTitle ? undefined : h.logo.alt || titleText}>
          {brandInner}
        </MaybeLink>
      ) : (
        brandInner
      )

    // Grupo de sponsors: texto común y un logo por sponsor, cada uno con su propio enlace (si tiene destino).
    const sponsorEl = sponsorOn && (
      <div
        role="group"
        aria-label={s.label.trim() || 'Sponsors'}
        // En su propia fila ocupa todo el ancho, así los logos bajan de línea en vez de desbordar.
        className={`${sponsorInHeader ? 'inline-flex max-w-full' : 'flex w-full'} min-w-0 flex-wrap items-center gap-x-2 gap-y-1`}
        style={{
          justifyContent: sponsorInHeader ? undefined : JUSTIFY[s.alignment],
        }}
        data-testid="block-sponsor"
        data-count={sponsors.length}
      >
        {s.label.trim() && (
          <span
            className={`font-site-meta leading-tight ${compact ? 'text-[9px]' : 'text-[11px]'}`}
            style={{
              color: (sponsorInHeader ? hc.secondary : colors.textSecondary) ?? 'var(--site-text-secondary)',
            }}
          >
            {s.label}
          </span>
        )}
        <ul
          className="m-0 flex max-w-full min-w-0 list-none flex-wrap items-center p-0"
          style={{
            gap: compact ? 6 : 12,
            justifyContent: sponsorInHeader ? undefined : JUSTIFY[s.alignment],
          }}
          data-testid="block-sponsor-list"
        >
          {sponsors.map((it, index) => {
            const link = resolveLink(it.link, doc, { sponsored: true })
            return (
              <li key={it.id} className="inline-flex max-w-full shrink-0" data-testid="block-sponsor-item" data-sponsor={it.name}>
                <MaybeLink
                  link={link}
                  testId="block-sponsor-link"
                  navigable={navigable}
                  className="inline-flex"
                  onActivate={() =>
                    link &&
                    trackSponsorClick({
                      sponsor: it.name,
                      sponsorId: it.id,
                      position: index + 1,
                      pageId,
                      objectId,
                      href: link.href,
                      context: navigable ? 'site' : 'preview',
                    })
                  }
                >
                  <Logo image={it.logo} scale={scale} testId="block-sponsor-logo" />
                </MaybeLink>
              </li>
            )
          })}
        </ul>
      </div>
    )

    const headerStyle: CSSProperties = {
      alignItems: ITEMS[h.verticalAlign],
      gap: Math.round(h.gap * scale),
      minHeight: h.minHeight ? Math.round(h.minHeight * scale) : undefined,
      paddingTop: Math.round(h.paddingY * scale * (h.backgroundMode === 'personalizado' ? 1 : 0)),
      paddingBottom: Math.round(h.paddingY * scale),
      paddingInline: h.backgroundMode === 'personalizado' ? Math.round(8 * scale) : undefined,
      background: h.backgroundMode === 'personalizado' ? (hc.background ?? undefined) : h.backgroundMode === 'transparente' ? 'transparent' : undefined,
      borderBottom: h.separator ? `2px solid ${titleColor ?? 'var(--site-text)'}` : undefined,
      marginBottom: compact ? 4 : 8,
    }
    return (
      <>
        {(hasBrand || sponsorInHeader) && (
          <header className="flex flex-wrap" style={headerStyle} data-testid="block-header">
            {sponsorInHeader && s.position === 'izquierda' && <div className="shrink-0">{sponsorEl}</div>}
            {brand}
            {sponsorInHeader && s.position === 'derecha' && <div className="ml-auto shrink-0">{sponsorEl}</div>}
          </header>
        )}
        {sponsorRow && (
          <div
            className="flex min-w-0"
            style={{
              justifyContent: JUSTIFY[s.alignment],
              marginBottom: compact ? 4 : 8,
            }}
            data-testid="block-sponsor-row"
          >
            {sponsorEl}
          </div>
        )}
      </>
    )
  }
  const frameStyle: CSSProperties = {
    ...(colors.vars as CSSProperties),
    background: colors.background ?? undefined,
    color: colors.text ?? undefined,
    border: a.borderColor ? `1px solid ${a.borderColor}` : undefined,
    borderRadius: a.borderRadius ? Math.round(a.borderRadius * (compact ? 0.5 : 1)) : undefined,
    padding: a.padding ? Math.round(a.padding * (compact ? 0.5 : 1)) : undefined,
    marginTop: a.marginTop && !compact ? a.marginTop : undefined,
    marginBottom: a.marginBottom && !compact ? a.marginBottom : undefined,
    overflow: clip && a.borderRadius ? 'clip' : undefined,
  }
  const bleed = fullWidth && a.fullBleed && colors.background ? bleedClasses(fullWidth) : ''
  if (bleed) (frameStyle as Record<string, unknown>)['--bleed'] = colors.background

  // Un encabezado por cada forma distinta que toma según el tamaño (casi siempre, una sola).
  const views = breakpoint === 'auto' ? VIEWPORTS : [breakpoint]
  const variants = new Map<string, Breakpoint[]>()
  for (const bp of views) {
    const on = sponsorVisible(s, bp)
    const key = JSON.stringify([on, on && hasBrand && (s.position === 'derecha' || s.position === 'izquierda') && bp !== 'mobile', bp === 'mobile' && h.stackOnMobile])
    variants.set(key, [...(variants.get(key) ?? []), bp])
  }

  return (
    <section
      className={bleed || undefined}
      data-testid={testId ?? `block-frame-${objectId}`}
      data-block-bg={colors.background ?? 'transparente'}
      data-block-text={colors.text ?? 'tema'}
      aria-label={hasBrand ? undefined : objectName}
      style={frameStyle}
    >
      {[...variants.values()].map((bps) =>
        variants.size === 1 ? (
          <Fragment key={bps[0]}>{headerFor(bps[0])}</Fragment>
        ) : (
          <div key={bps[0]} className={hideClasses((bp) => bps.includes(bp))}>
            {headerFor(bps[0])}
          </div>
        ),
      )}
      {children}
    </section>
  )
}
