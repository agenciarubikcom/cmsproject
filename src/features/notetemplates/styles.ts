// Cascada de estilos de las plantillas de notas (ADR 0010):
//   valores base (General y del sistema) → plantilla → región → elemento.
// Un valor vacío hereda del nivel anterior. Todo llega al render como variables CSS controladas o
// propiedades tipadas: nunca se genera CSS a partir de texto libre.
import type { CSSProperties } from 'react'
import { AA_NORMAL, contrastRatio, HEX } from '../../lib/color'
import { fontStack } from '../general/theme'
import type { SiteSettings } from '../general/types'
import type { BlockDesign } from '../portada/types'
import { ELEMENT_TYPES } from './catalog'
import { isGridRegion, regionContainers } from './model'
import type { Breakpoint, ElementStyle, NoteTemplate, PageStyles, RegionStyle } from './types'

export type StyleSource = 'General' | 'Sistema' | 'Plantilla' | 'Región'

export type ResolvedPage = { [K in keyof Required<PageStyles>]: { value: Required<PageStyles>[K]; from: StyleSource } }

/** Valores base: los de General cuando existen; si no, del sistema (fijos y documentados). */
export function baseStyles(settings: SiteSettings): ResolvedPage {
  const p = settings.theme.mode === 'oscuro' ? settings.theme.dark : settings.theme.light
  const t = settings.typography
  const l = settings.layout
  const g = <T,>(value: T) => ({ value, from: 'General' as const })
  const sys = <T,>(value: T) => ({ value, from: 'Sistema' as const })
  return {
    pageBg: g(p.background),
    containerBg: g(p.background),
    text: g(p.text),
    textSecondary: g(p.textSecondary),
    link: g(p.link),
    border: g(p.border),
    accent: g(p.accent),
    headingFont: g(t.families.headings),
    bodyFont: g(t.families.body),
    summaryFont: g(t.families.summary),
    metaFont: g(t.families.meta),
    titleSize: g(Math.round(t.baseSize * t.headingScale ** 3)),
    titleWeight: g(t.headingWeight),
    titleLineHeight: sys(1.25),
    summarySize: sys(18),
    summaryLineHeight: sys(1.6),
    bodySize: g(t.baseSize),
    bodyLineHeight: g(t.lineHeight),
    metaSize: sys(12),
    readingWidth: g(l.articleMax),
    // Por defecto, las notas y las secciones miden lo mismo que el contenedor del sitio (el resto de las
    // páginas): así todas las páginas quedan alineadas salvo que una plantilla elija otro ancho (ADR 0034).
    contentMaxWidth: g(l.containerMax),
    columnGap: g(l.columnGap),
    outerMargin: g(l.sideMargin),
    regionGap: sys(24),
    elementGap: sys(16),
    titleAlign: sys('left'),
  }
}

/** Valores efectivos de la página: los de la plantilla o, si están vacíos, los base. */
export function resolvePage(styles: PageStyles, settings: SiteSettings): ResolvedPage {
  const base = baseStyles(settings)
  const out = { ...base } as Record<string, { value: unknown; from: StyleSource }>
  for (const [k, v] of Object.entries(styles)) if (v !== undefined) out[k] = { value: v, from: 'Plantilla' }
  return out as ResolvedPage
}

/** Colores efectivos en una región (para heredar y para el contraste). */
export function resolveRegionColors(page: ResolvedPage, region: RegionStyle) {
  return {
    bg: region.bg ? { value: region.bg, from: 'Región' as StyleSource } : page.containerBg,
    text: region.text ? { value: region.text, from: 'Región' as StyleSource } : page.text,
    textSecondary: region.textSecondary ? { value: region.textSecondary, from: 'Región' as StyleSource } : page.textSecondary,
  }
}

// ---------------------------------------------------------------------------
// Responsive: regla única para los tamaños de letra grandes.
// ---------------------------------------------------------------------------

/** En tablet y móvil los tamaños grandes se reducen con una regla fija (ver ADR 0010). */
export function scaleFont(px: number, bp: Breakpoint): number {
  if (bp === 'desktop' || px <= 20) return px
  return Math.round(Math.max(bp === 'mobile' ? 20 : 18, px * (bp === 'mobile' ? 0.8 : 0.9)))
}

// ---------------------------------------------------------------------------
// Variables y estilos en línea
// ---------------------------------------------------------------------------

const safe = (c: string | undefined) => (c && HEX.test(c) ? c : undefined)
const px = (n: number) => `${n}px`

/** Variables de la página (se aplican al contenedor). Solo las que la plantilla define, más las de tamaño. */
export function pageVars(page: ResolvedPage, styles: PageStyles, settings: SiteSettings, bp: Breakpoint): CSSProperties {
  const v: Record<string, string> = {}
  const set = (name: string, value: string | undefined) => {
    if (value !== undefined) v[name] = value
  }
  set('--site-bg', safe(styles.containerBg))
  set('--site-text', safe(styles.text))
  set('--site-text-secondary', safe(styles.textSecondary))
  set('--site-link', safe(styles.link))
  set('--site-border', safe(styles.border))
  set('--site-accent', safe(styles.accent))
  if (styles.headingFont) set('--site-font-heading', fontStack(settings, styles.headingFont))
  if (styles.bodyFont) set('--site-font-body', fontStack(settings, styles.bodyFont))
  if (styles.summaryFont) set('--site-font-summary', fontStack(settings, styles.summaryFont))
  if (styles.metaFont) set('--site-font-meta', fontStack(settings, styles.metaFont))
  v['--nt-title-size'] = px(scaleFont(page.titleSize.value, bp))
  v['--nt-title-weight'] = String(page.titleWeight.value)
  v['--nt-title-lh'] = String(page.titleLineHeight.value)
  v['--nt-title-align'] = page.titleAlign.value
  v['--nt-summary-size'] = px(scaleFont(page.summarySize.value, bp))
  v['--nt-summary-lh'] = String(page.summaryLineHeight.value)
  v['--nt-body-size'] = px(page.bodySize.value)
  v['--nt-body-lh'] = String(page.bodyLineHeight.value)
  v['--nt-meta-size'] = px(page.metaSize.value)
  v['--nt-reading'] = px(page.readingWidth.value)
  v['--nt-element-gap'] = px(page.elementGap.value)
  return v as CSSProperties
}

export function regionVars(style: RegionStyle, page: ResolvedPage, bp: Breakpoint): CSSProperties {
  const v: Record<string, string> = {}
  if (safe(style.bg)) {
    v.background = style.bg as string
    v['--site-bg'] = style.bg as string
  }
  if (safe(style.text)) v['--site-text'] = style.text as string
  if (safe(style.textSecondary)) v['--site-text-secondary'] = style.textSecondary as string
  if (style.text) v.color = 'var(--site-text)'
  const padX = style.paddingX ?? 0
  v.paddingTop = px(style.paddingY ?? 0)
  v.paddingBottom = px(style.paddingY ?? 0)
  v.paddingLeft = px(bp === 'mobile' ? Math.min(padX, 16) : padX)
  v.paddingRight = v.paddingLeft
  v['--nt-element-gap'] = px(style.elementGap ?? page.elementGap.value)
  return v as CSSProperties
}

export function elementCss(style: ElementStyle, bp: Breakpoint): CSSProperties {
  const v: Record<string, string> = {}
  if (safe(style.bg)) {
    v.background = style.bg as string
    v['--site-bg'] = style.bg as string
  }
  if (safe(style.text)) {
    v['--site-text'] = style.text as string
    v.color = style.text as string
  }
  if (style.fontSize !== undefined) v.fontSize = px(scaleFont(style.fontSize, bp))
  if (style.fontWeight !== undefined) v.fontWeight = String(style.fontWeight)
  if (style.lineHeight !== undefined) v.lineHeight = String(style.lineHeight)
  if (style.align) v.textAlign = style.align
  if (style.marginTop !== undefined) v.marginTop = px(style.marginTop)
  if (style.marginBottom !== undefined) v.marginBottom = px(style.marginBottom)
  if (style.padding !== undefined) v.padding = px(style.padding)
  if (style.borderWidth !== undefined && style.borderWidth > 0) {
    v.borderStyle = 'solid'
    v.borderWidth = px(style.borderWidth)
    v.borderColor = safe(style.borderColor) ?? 'var(--site-border)'
  } else if (safe(style.borderColor)) {
    v.borderColor = style.borderColor as string
  }
  if (style.radius !== undefined) v.borderRadius = px(style.radius)
  return v as CSSProperties
}

// ---------------------------------------------------------------------------
// Contraste
// ---------------------------------------------------------------------------

export interface ContrastIssue {
  where: string
  /** Id de la región o del elemento (para seleccionarlo desde el aviso). */
  targetId?: string
  ratio: number
}

/** Pares texto/fondo con contraste menor a 4,5:1 (AA para texto normal). Solo avisa: no impide guardar. */
export function contrastIssues(t: NoteTemplate, settings: SiteSettings): ContrastIssue[] {
  const page = resolvePage(t.styles, settings)
  const out: ContrastIssue[] = []
  const check = (fg: string, bg: string, where: string, targetId?: string) => {
    if (!HEX.test(fg) || !HEX.test(bg)) return
    const ratio = contrastRatio(fg, bg)
    if (ratio < AA_NORMAL) out.push({ where, targetId, ratio: Math.round(ratio * 100) / 100 })
  }
  check(page.text.value, page.containerBg.value, 'Texto principal sobre el fondo del contenedor')
  check(page.textSecondary.value, page.containerBg.value, 'Texto secundario sobre el fondo del contenedor')
  check(page.link.value, page.containerBg.value, 'Enlaces sobre el fondo del contenedor')
  for (const r of t.regions) {
    const c = isGridRegion(r) && r.grid ? resolveBlockRegionColors(r.grid.design, page.containerBg.value, page.text.value, page.textSecondary.value) : resolveRegionColors(page, r.style)
    if (!isGridRegion(r) && (r.style.bg || r.style.text)) check(c.text.value, c.bg.value, `Región “${r.name}”: texto sobre su fondo`, r.id)
    if (!isGridRegion(r) && (r.style.bg || r.style.textSecondary)) check(c.textSecondary.value, c.bg.value, `Región “${r.name}”: texto secundario sobre su fondo`, r.id)
    for (const col of regionContainers(r))
      for (const e of col.elements) {
        if (!e.style.bg && !e.style.text) continue
        check(e.style.text ?? c.text.value, e.style.bg ?? c.bg.value, `${ELEMENT_TYPES[e.type].label} (en “${r.name}”): texto sobre su fondo`, e.id)
      }
  }
  return out
}

function resolveBlockRegionColors(design: BlockDesign, pageBg: string, pageText: string, pageTextSecondary: string) {
  const background = HEX.test(design.appearance.backgroundColor) ? design.appearance.backgroundColor : pageBg
  const text =
    design.appearance.textColorMode === 'manual' && HEX.test(design.appearance.textColor)
      ? design.appearance.textColor
      : design.appearance.textColorMode === 'claro'
        ? '#ffffff'
        : design.appearance.textColorMode === 'oscuro'
          ? '#111111'
          : pageText
  return {
    bg: { value: background, from: 'Región' as StyleSource },
    text: { value: text, from: 'Región' as StyleSource },
    textSecondary: { value: pageTextSecondary, from: 'Región' as StyleSource },
  }
}
