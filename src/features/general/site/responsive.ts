// Tamaño de pantalla por CSS en el sitio público (ADR 0026, etapa 3). El servidor no conoce la pantalla
// (y con una caché como Cloudflare, la misma página va a todos): en lugar de dibujar escritorio y
// corregir al montar (un salto en el celular), las piezas del sitio dibujan una sola vez con el modo
// `'auto'` y dejan en variables CSS lo que cambia en cada tamaño; estas reglas eligen con media
// queries, con los breakpoints de General. El panel y sus vistas previas siguen pasando un tamaño fijo.
import type { SiteLayout } from '../types'
import type { SiteBreakpoint } from '../useSiteBreakpoint'

/** Un tamaño fijo (panel, vistas previas) o `'auto'`: el que corresponda a la pantalla (sitio público). */
export type ViewBreakpoint = SiteBreakpoint | 'auto'

export const VIEWPORTS: readonly SiteBreakpoint[] = ['desktop', 'tablet', 'mobile']

const SUFFIX: Record<SiteBreakpoint, string> = { desktop: 'd', tablet: 't', mobile: 'm' }

/** Valor de cada tamaño de pantalla. */
export type PerViewport<T> = Record<SiteBreakpoint, T>

export const perViewport = <T,>(f: (bp: SiteBreakpoint) => T): PerViewport<T> => ({ desktop: f('desktop'), tablet: f('tablet'), mobile: f('mobile') })

/** Media query de cada tamaño, con los breakpoints de General (mismos cortes que useSiteBreakpoint). */
export function mediaQuery(bp: SiteBreakpoint, b: SiteLayout['breakpoints']): string {
  if (bp === 'desktop') return `(min-width: ${b.desktop}px)`
  if (bp === 'tablet') return `(min-width: ${b.tablet}px) and (max-width: ${b.desktop - 0.02}px)`
  return `(max-width: ${b.tablet - 0.02}px)`
}

/**
 * Variables de una propiedad para los tres tamaños (`--gc-d`, `--gc-t`, `--gc-m`). La pieza agrega la
 * clase de esa propiedad (`rb-gc`…) y la regla de cada media query usa la que corresponde.
 */
export function rbVars(name: RbVar, values: PerViewport<string | number>): Record<string, string> {
  return Object.fromEntries(VIEWPORTS.map((bp) => [`--${name}-${SUFFIX[bp]}`, String(values[bp])]))
}

/** Propiedades que cambian con el tamaño: clase `rb-<nombre>` → propiedad CSS que toma la variable. */
const PROPS = {
  gc: 'grid-column',
  gr: 'grid-row',
  gtc: 'grid-template-columns',
  pi: 'padding-inline',
  ord: 'order',
  fs: 'font-size',
} as const
/** Variables (no propiedades) que cambian con el tamaño: clase `rb-<nombre>` → variable que define. */
const VARS = { nts: '--nt-title-size', nss: '--nt-summary-size' } as const

export type RbVar = keyof typeof PROPS | keyof typeof VARS

/** Clases para ocultar en un tamaño (`rb-hide-mobile`…) a partir de en cuáles no se ve. */
export function hideClasses(visible: (bp: SiteBreakpoint) => boolean): string {
  return VIEWPORTS.filter((bp) => !visible(bp))
    .map((bp) => `rb-hide-${bp}`)
    .join(' ')
}

/**
 * Clases para que el fondo llegue a los bordes de la pantalla (ADR 0034) en los tamaños en que el bloque
 * ocupa todo el ancho: `site-bleed` si es en todos; si no, `rb-bleed-<tamaño>` en cada uno.
 */
export function bleedClasses(fullWidth: PerViewport<boolean>): string {
  if (VIEWPORTS.every((bp) => fullWidth[bp])) return 'site-bleed'
  return VIEWPORTS.filter((bp) => fullWidth[bp])
    .map((bp) => `rb-bleed-${bp}`)
    .join(' ')
}

/** Clase para mostrar algo solo en un tamaño. */
export const onlyClass = (bp: SiteBreakpoint) => VIEWPORTS.filter((x) => x !== bp).map((x) => `rb-hide-${x}`).join(' ')

/** Las reglas de todo lo anterior y de las celdas de las grillas (`.block-tile`), con los cortes de General. */
export function responsiveCss(b: SiteLayout['breakpoints']): string {
  return VIEWPORTS.map((bp) => {
    const s = SUFFIX[bp]
    const rules = [
      `.rb-hide-${bp}{display:none!important}`,
      ...Object.entries(PROPS).map(([k, prop]) => `.rb-${k}{${prop}:var(--${k}-${s})}`),
      ...Object.entries(VARS).map(([k, v]) => `.rb-${k}{${v}:var(--${k}-${s})}`),
      `.block-tile{grid-column:calc(var(--${s}-x) + 1) / span var(--${s}-w);grid-row:calc(var(--${s}-y) + 1) / span var(--${s}-h)}`,
      // Fondo a todo el ancho solo en este tamaño (ADR 0034): un bloque de una columna angosta que se apila.
      `.site-root .rb-bleed-${bp}{box-shadow:0 0 0 100vmax var(--bleed);clip-path:inset(0 -100vmax)}`,
    ]
    return `@media ${mediaQuery(bp, b)}{${rules.join('')}}`
  }).join('\n')
}
