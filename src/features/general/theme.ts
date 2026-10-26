// Traduce la configuración del sitio a variables CSS (--site-*). Las consume todo lo que
// representa al sitio público: vistas previas de Portada y de notas, tarjetas de bloques y las
// previsualizaciones de General. El panel del CMS mantiene sus propios tokens (ver ADR 0006).
import { SYSTEM_FONTS } from './defaults'
import { HEX } from './validation'
import type { FontRole, SitePalette, SiteSettings, SocialLink } from './types'

const PALETTE_VARS: Record<keyof SitePalette, string> = {
  primary: '--site-primary',
  secondary: '--site-secondary',
  accent: '--site-accent',
  background: '--site-bg',
  card: '--site-card',
  text: '--site-text',
  textSecondary: '--site-text-secondary',
  link: '--site-link',
  border: '--site-border',
  success: '--site-success',
  warning: '--site-warning',
  error: '--site-error',
}

const ROLE_VARS: Record<FontRole, string> = {
  headings: '--site-font-heading',
  body: '--site-font-body',
  navigation: '--site-font-nav',
  summary: '--site-font-summary',
  meta: '--site-font-meta',
}

/** Familia CSS de una fuente: del sistema, o externa con su respaldo. */
export function fontStack(settings: SiteSettings, id: string): string {
  if (SYSTEM_FONTS[id]) return SYSTEM_FONTS[id].stack
  const ext = settings.typography.externalFonts.find((f) => `ext:${f.id}` === id)
  if (!ext) return SYSTEM_FONTS['system-sans'].stack
  return `"${ext.family.replace(/["\\]/g, '')}", ${ext.fallback.replace(/[;{}<>]/g, '')}`
}

/** Solo colores HEX válidos llegan a la hoja de estilos (lo guardado podría estar alterado). */
const color = (v: string) => (HEX.test(v) ? v : 'initial')
const num = (n: number, fallback: number) => (Number.isFinite(n) ? n : fallback)

export function paletteVars(p: SitePalette): Record<string, string> {
  return Object.fromEntries((Object.keys(PALETTE_VARS) as Array<keyof SitePalette>).map((k) => [PALETTE_VARS[k], color(p[k])]))
}

/** Variables que no dependen del tema claro/oscuro: tipografía, layout y cabecera. */
export function baseVars(s: SiteSettings): Record<string, string> {
  const t = s.typography
  const px = (n: number) => `${Math.round(num(n, 0) * 100) / 100}px`
  return {
    ...Object.fromEntries((Object.keys(ROLE_VARS) as FontRole[]).map((r) => [ROLE_VARS[r], fontStack(s, t.families[r])])),
    '--site-font-size': px(t.baseSize),
    '--site-line-height': String(num(t.lineHeight, 1.6)),
    '--site-heading-weight': String(num(t.headingWeight, 700)),
    '--site-h3': px(t.baseSize * t.headingScale),
    '--site-h2': px(t.baseSize * t.headingScale ** 2),
    '--site-h1': px(t.baseSize * t.headingScale ** 3),
    '--site-container': px(s.layout.containerMax),
    '--site-article': px(s.layout.articleMax),
    '--site-margin': px(s.layout.sideMargin),
    '--site-gap': px(s.layout.columnGap),
    '--site-module-gap': px(s.layout.moduleSpacing),
    '--site-sidebar': px(s.layout.sidebarWidth),
    '--site-header-height': px(s.header.height),
    '--site-header-bg': color(s.header.background),
    '--site-nav-bg': color(s.header.navBackground),
    '--site-nav-text': color(s.header.navText),
  }
}

/** Todas las variables para un tema concreto (para aplicar en línea a una previsualización). */
export function themeVars(s: SiteSettings, theme: 'claro' | 'oscuro'): Record<string, string> {
  return { ...baseVars(s), ...paletteVars(theme === 'oscuro' ? s.theme.dark : s.theme.light) }
}

const block = (selector: string, vars: Record<string, string>) => `${selector}{${Object.entries(vars).map(([k, v]) => `${k}:${v};`).join('')}}`

/**
 * Hoja de estilos global del sitio. El tema “sistema” sigue la preferencia del navegador; los
 * atributos data-site-theme fuerzan un tema en una zona (previsualizaciones).
 */
export function buildThemeCss(s: SiteSettings): string {
  const light = paletteVars(s.theme.light)
  const dark = paletteVars(s.theme.dark)
  const root = block(':root', { ...baseVars(s), ...(s.theme.mode === 'oscuro' ? dark : light) })
  const system = s.theme.mode === 'sistema' ? `@media (prefers-color-scheme: dark){${block(':root', dark)}}` : ''
  return `${root}${system}${block('[data-site-theme="claro"]', light)}${block('[data-site-theme="oscuro"]', dark)}`
}

/** Fuentes externas activas y en uso (solo esas se descargan). */
export function activeExternalFonts(s: SiteSettings) {
  const used = new Set(Object.values(s.typography.families))
  return s.typography.externalFonts.filter((f) => f.enabled && used.has(`ext:${f.id}`) && /^https:\/\//.test(f.url))
}

/** Título de una página según la plantilla de título (%s = título, %sitio = nombre del sitio). */
export function applyTitleTemplate(s: SiteSettings, title: string): string {
  const t = title.trim()
  if (!t) return s.seo.defaultTitle
  return s.seo.titleTemplate.replace('%sitio', s.seo.shareSiteName || s.identity.name).replace('%s', t)
}

/** Texto de copyright con {año} y {medio} reemplazados. */
export function copyrightText(s: SiteSettings, year = new Date().getFullYear()): string {
  return s.footer.copyright.replace(/\{año\}/g, String(year)).replace(/\{medio\}/g, s.info.publicName || s.identity.name)
}

/** Redes visibles y con URL, en el orden configurado (los enlaces vacíos no se muestran). */
export function visibleSocial(settings: SiteSettings): SocialLink[] {
  return settings.social.filter((r) => r.visible && r.url.trim())
}
