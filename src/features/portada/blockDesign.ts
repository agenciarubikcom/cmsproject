// Diseño, encabezado y sponsor de los bloques en grilla. Funciones puras (sin React): valores
// predeterminados, normalización de datos guardados, enlaces seguros, validación y colores
// automáticos según el contraste WCAG. Ver docs/decisions/0007.
import { AA_NORMAL, bestTextColor, contrastRatio, ensureContrast, HEX, mix, NEAR_BLACK, WHITE } from '../../lib/color'
import { sanitizeStoredImage } from '../../lib/imageSafety'
import { normalizeLink } from '../contenidos/links'
import type { BlockAppearance, BlockDesign, BlockHeader, BlockImage, BlockLink, BlockSponsor, Breakpoint, CategoryRef, HAlign, Page, PortadaDoc, SponsorItem } from './types'

// ---------------------------------------------------------------------------
// Límites y valores predeterminados
// ---------------------------------------------------------------------------

export const DESIGN_LIMITS = {
  borderRadius: [0, 32],
  padding: [0, 48],
  margin: [0, 96],
  headerMinHeight: [0, 160],
  headerPaddingY: [0, 32],
  headerGap: [0, 48],
  logoWidth: [16, 400],
  logoHeight: [12, 200],
  titleLength: 80,
  sponsorName: 60,
  sponsorLabel: 40,
  /** Sponsors por bloque. */
  sponsors: 6,
  alt: 120,
} as const

/** Tamaños del título del encabezado, en píxeles. */
export const TITLE_SIZES: Record<BlockHeader['title']['size'], { label: string; px: number }> = {
  sm: { label: 'Pequeño', px: 12 },
  md: { label: 'Mediano', px: 16 },
  lg: { label: 'Grande', px: 20 },
  xl: { label: 'Muy grande', px: 26 },
}

const emptyLink = (): BlockLink => ({ kind: 'ninguno', pageId: '', categoryId: '', url: '', newTab: false })

export function defaultAppearance(): BlockAppearance {
  return {
    backgroundColor: '',
    textColorMode: 'auto',
    textColor: NEAR_BLACK,
    linkColorMode: 'auto',
    linkColor: '#0055aa',
    borderColor: '',
    borderRadius: 0,
    padding: 0,
    marginTop: 0,
    marginBottom: 0,
    fullBleed: true,
  }
}

/** El encabezado predeterminado reproduce el título que ya tenían los bloques (nombre del objeto, en mayúsculas). */
export function defaultHeader(): BlockHeader {
  return {
    type: 'titulo',
    title: { text: '', visible: true, size: 'sm', weight: 700, uppercase: true, colorMode: 'auto', color: NEAR_BLACK },
    logo: { src: '', alt: '', maxWidth: 160, maxHeight: 40 },
    logoPosition: 'antes',
    link: emptyLink(),
    linkTarget: 'ambos',
    alignment: 'izquierda',
    verticalAlign: 'centro',
    distribution: 'juntos',
    minHeight: 0,
    paddingY: 4,
    gap: 12,
    separator: true,
    backgroundMode: 'heredado',
    backgroundColor: '#f2f2f2',
    stackOnMobile: false,
  }
}

export function defaultSponsorItem(id: string): SponsorItem {
  return { id, visible: true, name: '', logo: { src: '', alt: '', maxWidth: 120, maxHeight: 32 }, link: emptyLink() }
}

export function defaultSponsor(): BlockSponsor {
  return {
    enabled: false,
    label: 'Patrocinado por',
    items: [],
    position: 'derecha',
    alignment: 'derecha',
    devices: { desktop: true, tablet: true, mobile: true },
  }
}

export function defaultBlockDesign(): BlockDesign {
  return { appearance: defaultAppearance(), header: defaultHeader(), sponsor: defaultSponsor() }
}

// ---------------------------------------------------------------------------
// Normalización (datos viejos, incompletos o alterados a mano)
// ---------------------------------------------------------------------------

type Raw = Record<string, unknown>
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {})
const str = (v: unknown, fallback: string, max = 2000) => (typeof v === 'string' ? v.slice(0, max) : fallback)
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)
const num = (v: unknown, fallback: number, [min, max]: readonly [number, number]) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(max, Math.max(min, v))) : fallback)
const oneOf = <T extends string | number>(v: unknown, options: readonly T[], fallback: T): T => (options.includes(v as T) ? (v as T) : fallback)
/** HEX válido, '' si se admite vacío, o el valor predeterminado. */
const color = (v: unknown, fallback: string, allowEmpty = false) => (typeof v === 'string' && (HEX.test(v) || (allowEmpty && v === '')) ? v.toLowerCase() : fallback)

const ALIGN: HAlign[] = ['izquierda', 'centro', 'derecha']

export function normalizeLinkData(v: unknown): BlockLink {
  const r = obj(v)
  return {
    kind: oneOf(r.kind, ['ninguno', 'pagina', 'seccion', 'externo'] as const, 'ninguno'),
    pageId: str(r.pageId, ''),
    categoryId: str(r.categoryId, ''),
    url: str(r.url, '', 2048),
    newTab: bool(r.newTab, false),
  }
}

function normalizeImage(v: unknown, d: BlockImage): BlockImage {
  const r = obj(v)
  return {
    src: sanitizeStoredImage(r.src),
    alt: str(r.alt, d.alt, DESIGN_LIMITS.alt),
    maxWidth: num(r.maxWidth, d.maxWidth, DESIGN_LIMITS.logoWidth),
    maxHeight: num(r.maxHeight, d.maxHeight, DESIGN_LIMITS.logoHeight),
  }
}

function normalizeSponsorItem(v: unknown, fallbackId: string): SponsorItem {
  const r = obj(v)
  const d = defaultSponsorItem(fallbackId)
  return {
    id: typeof r.id === 'string' && /^[\w-]{1,64}$/.test(r.id) ? r.id : fallbackId,
    visible: bool(r.visible, true),
    name: str(r.name, '', DESIGN_LIMITS.sponsorName),
    logo: normalizeImage(r.logo, d.logo),
    link: normalizeLinkData(r.link),
  }
}

/**
 * Sponsors del grupo. Los datos anteriores tenían un único sponsor (name, logo y link en el propio
 * grupo): se convierten en un grupo con ese sponsor. Ids repetidos o faltantes se reemplazan.
 */
function normalizeSponsorItems(s: Raw): SponsorItem[] {
  const raw: unknown[] = Array.isArray(s.items)
    ? s.items
    : s.name !== undefined || s.logo !== undefined || s.link !== undefined
      ? [{ id: 'spn-1', visible: true, name: s.name, logo: s.logo, link: s.link }]
      : []
  const seen = new Set<string>()
  return raw.slice(0, DESIGN_LIMITS.sponsors).map((v, i) => {
    let item = normalizeSponsorItem(v, `spn-${i + 1}`)
    if (seen.has(item.id)) item = { ...item, id: `${item.id}-${i + 1}` }
    seen.add(item.id)
    return item
  })
}

/** Completa con los valores predeterminados todo lo que falte o tenga otro tipo. Nunca descarta lo válido. */
export function normalizeBlockDesign(raw: unknown): BlockDesign {
  const d = defaultBlockDesign()
  const r = obj(raw)
  const a = obj(r.appearance)
  const h = obj(r.header)
  const t = obj(h.title)
  const s = obj(r.sponsor)
  const dev = obj(s.devices)
  return {
    appearance: {
      backgroundColor: color(a.backgroundColor, '', true),
      textColorMode: oneOf(a.textColorMode, ['auto', 'claro', 'oscuro', 'manual'] as const, 'auto'),
      textColor: color(a.textColor, d.appearance.textColor),
      linkColorMode: oneOf(a.linkColorMode, ['auto', 'manual'] as const, 'auto'),
      linkColor: color(a.linkColor, d.appearance.linkColor),
      borderColor: color(a.borderColor, '', true),
      borderRadius: num(a.borderRadius, 0, DESIGN_LIMITS.borderRadius),
      padding: num(a.padding, 0, DESIGN_LIMITS.padding),
      marginTop: num(a.marginTop, 0, DESIGN_LIMITS.margin),
      marginBottom: num(a.marginBottom, 0, DESIGN_LIMITS.margin),
      fullBleed: a.fullBleed !== false,
    },
    header: {
      type: oneOf(h.type, ['titulo', 'logo', 'titulo-logo', 'ninguno'] as const, d.header.type),
      title: {
        text: str(t.text, '', DESIGN_LIMITS.titleLength),
        visible: bool(t.visible, true),
        size: oneOf(t.size, ['sm', 'md', 'lg', 'xl'] as const, d.header.title.size),
        weight: oneOf(t.weight, [400, 500, 600, 700, 800, 900] as const, d.header.title.weight),
        uppercase: bool(t.uppercase, d.header.title.uppercase),
        colorMode: oneOf(t.colorMode, ['auto', 'manual'] as const, 'auto'),
        color: color(t.color, d.header.title.color),
      },
      logo: normalizeImage(h.logo, d.header.logo),
      logoPosition: oneOf(h.logoPosition, ['antes', 'despues'] as const, 'antes'),
      link: normalizeLinkData(h.link),
      linkTarget: oneOf(h.linkTarget, ['titulo', 'logo', 'ambos'] as const, 'ambos'),
      alignment: oneOf(h.alignment, ALIGN, 'izquierda'),
      verticalAlign: oneOf(h.verticalAlign, ['arriba', 'centro', 'abajo'] as const, 'centro'),
      distribution: oneOf(h.distribution, ['juntos', 'extremos'] as const, 'juntos'),
      minHeight: num(h.minHeight, d.header.minHeight, DESIGN_LIMITS.headerMinHeight),
      paddingY: num(h.paddingY, d.header.paddingY, DESIGN_LIMITS.headerPaddingY),
      gap: num(h.gap, d.header.gap, DESIGN_LIMITS.headerGap),
      separator: bool(h.separator, d.header.separator),
      backgroundMode: oneOf(h.backgroundMode, ['heredado', 'transparente', 'personalizado'] as const, 'heredado'),
      backgroundColor: color(h.backgroundColor, d.header.backgroundColor),
      stackOnMobile: bool(h.stackOnMobile, false),
    },
    sponsor: {
      enabled: bool(s.enabled, false),
      label: str(s.label, d.sponsor.label, DESIGN_LIMITS.sponsorLabel),
      items: normalizeSponsorItems(s),
      position: oneOf(s.position, ['derecha', 'izquierda', 'debajo', 'oculto'] as const, 'derecha'),
      alignment: oneOf(s.alignment, ALIGN, d.sponsor.alignment),
      devices: { desktop: bool(dev.desktop, true), tablet: bool(dev.tablet, true), mobile: bool(dev.mobile, true) },
    },
  }
}

/** Diseño del bloque en una página (normalizado). Los bloques sin diseño guardado usan los valores predeterminados. */
export function getBlockDesign(page: Page, objectId: string): BlockDesign {
  return normalizeBlockDesign(page.blockDesigns?.[objectId])
}

// ---------------------------------------------------------------------------
// Enlaces
// ---------------------------------------------------------------------------

export interface ResolvedLink {
  href: string
  external: boolean
  newTab: boolean
  /** Atributo rel: noopener/noreferrer en pestaña nueva; sponsored en los sponsors. */
  rel?: string
}

const DANGEROUS_SCHEME = /^\s*(javascript|vbscript|data|file):/i

/** URL externa segura (solo http y https), normalizada; null si no es válida. */
export function safeExternalUrl(raw: string): string | null {
  if (DANGEROUS_SCHEME.test(raw)) return null
  const url = normalizeLink(raw)
  return url && /^https?:\/\//i.test(url) ? url : null
}

/**
 * Destino de un enlace como ruta del sitio público o URL externa. Devuelve null si no tiene
 * destino o si no es válido: en ese caso no se dibuja ningún enlace.
 */
/** Lo que hace falta para resolver enlaces: las páginas y (para “sección”) las categorías. */
export type LinkContext = Pick<PortadaDoc, 'pages'> & { categories?: CategoryRef[] }

export function resolveLink(link: BlockLink, doc: LinkContext, opts: { sponsored?: boolean } = {}): ResolvedLink | null {
  let href: string | null = null
  if (link.kind === 'pagina') {
    const page = doc.pages.find((p) => p.id === link.pageId && p.kind === 'page')
    href = page ? (page.slug === 'home' ? '/' : `/${page.slug}`) : null
  } else if (link.kind === 'seccion') {
    const category = doc.categories?.find((c) => c.id === link.categoryId)
    href = category ? `/seccion/${category.slug}` : null
  } else if (link.kind === 'externo') {
    href = safeExternalUrl(link.url)
  }
  if (!href) return null
  const external = link.kind === 'externo'
  const rel = [opts.sponsored ? 'sponsored' : '', link.newTab ? 'noopener noreferrer' : ''].filter(Boolean).join(' ') || undefined
  return { href, external, newTab: link.newTab, rel }
}

/** Motivo por el que un enlace no sirve, o null (lo usan también los módulos reutilizables). */
export function linkError(link: BlockLink, doc: LinkContext): string | null {
  if (link.kind === 'ninguno') return null
  if (link.kind === 'externo') {
    if (!link.url.trim()) return 'Ingresá la URL de destino o elegí “Sin enlace”.'
    if (DANGEROUS_SCHEME.test(link.url)) return 'Ese tipo de enlace no está permitido. Usá una dirección http o https.'
    return safeExternalUrl(link.url) ? null : 'La URL no es válida. Usá una dirección http o https completa.'
  }
  if (link.kind === 'pagina') return doc.pages.some((p) => p.id === link.pageId && p.kind === 'page') ? null : 'Elegí la página de destino.'
  // Sin la lista de categorías no se puede comprobar: se acepta un id cargado.
  if (!doc.categories) return link.categoryId ? null : 'Elegí la sección de destino.'
  return doc.categories.some((c) => c.id === link.categoryId) ? null : 'Elegí la sección de destino.'
}

// ---------------------------------------------------------------------------
// Validación
// ---------------------------------------------------------------------------

export type DesignErrors = Record<string, string>

export const headerHasTitle = (h: BlockHeader) => (h.type === 'titulo' || h.type === 'titulo-logo') && h.title.visible
export const headerHasLogo = (h: BlockHeader) => h.type === 'logo' || h.type === 'titulo-logo'

/** Errores por ruta ('appearance.backgroundColor', 'sponsor.link'…). Vacío si el diseño es válido. */
export function validateBlockDesign(d: BlockDesign, doc: LinkContext): DesignErrors {
  const e: DesignErrors = {}
  const hex = 'Color HEX de 6 dígitos (#rrggbb).'
  const a = d.appearance
  if (a.backgroundColor && !HEX.test(a.backgroundColor)) e['appearance.backgroundColor'] = hex
  if (a.textColorMode === 'manual' && !HEX.test(a.textColor)) e['appearance.textColor'] = hex
  if (a.linkColorMode === 'manual' && !HEX.test(a.linkColor)) e['appearance.linkColor'] = hex
  if (a.borderColor && !HEX.test(a.borderColor)) e['appearance.borderColor'] = hex

  const h = d.header
  if (h.title.colorMode === 'manual' && !HEX.test(h.title.color)) e['header.title.color'] = hex
  if (h.backgroundMode === 'personalizado' && !HEX.test(h.backgroundColor)) e['header.backgroundColor'] = hex
  if (headerHasLogo(h)) {
    if (!h.logo.src) e['header.logo.src'] = 'Cargá el logo o elegí un encabezado “Solo título”.'
    else if (!h.logo.alt.trim()) e['header.logo.alt'] = 'Describí el logo (texto alternativo).'
  }
  if (h.type !== 'ninguno') {
    const err = linkError(h.link, doc)
    if (err) e['header.link'] = err
  }

  const s = d.sponsor
  if (s.enabled) {
    if (s.items.length === 0) e['sponsor.items'] = 'Agregá al menos un sponsor o desactivá los sponsors.'
    s.items.forEach((it, i) => {
      const base = `sponsor.items.${i}`
      if (!it.name.trim()) e[`${base}.name`] = 'Poné un nombre interno para identificar al sponsor.'
      if (!it.logo.src) e[`${base}.logo.src`] = 'Cargá el logo del sponsor.'
      else if (!it.logo.alt.trim()) e[`${base}.logo.alt`] = 'Describí el logo del sponsor (texto alternativo).'
      const err = linkError(it.link, doc)
      if (err) e[`${base}.link`] = err
    })
  }
  return e
}

/** Primer problema de diseño de cualquier bloque en grilla, para bloquear el guardado (o null). */
export function validateDesignsForSave(doc: PortadaDoc & { categories?: CategoryRef[] }): string | null {
  for (const page of doc.pages) {
    for (const [objectId, raw] of Object.entries(page.blockDesigns ?? {})) {
      if (!doc.objects[objectId]) continue
      const errors = validateBlockDesign(normalizeBlockDesign(raw), doc)
      const first = Object.values(errors)[0]
      if (first) return `El bloque “${doc.objects[objectId].name}” de ${page.name} tiene datos de diseño, encabezado o sponsor incompletos: ${first}`
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// Colores automáticos
// ---------------------------------------------------------------------------

/**
 * Color del texto sobre un fondo según el modo:
 * - auto: blanco o negro, el que tenga más contraste con la luminancia relativa del fondo;
 * - claro / oscuro: blanco o casi negro, forzado;
 * - manual: el color elegido.
 * Devuelve null cuando no hay fondo ni color forzado: se usan los colores del tema del sitio.
 */
export function textColorFor(a: BlockAppearance, background: string | null): string | null {
  if (a.textColorMode === 'claro') return WHITE
  if (a.textColorMode === 'oscuro') return NEAR_BLACK
  if (a.textColorMode === 'manual' && HEX.test(a.textColor)) return a.textColor
  return background ? bestTextColor(background) : null
}

export interface BlockColors {
  /** Fondo del bloque, o null (transparente: tema del sitio). */
  background: string | null
  text: string | null
  textSecondary: string | null
  link: string | null
  /** Separadores y bordes de las tarjetas. */
  divider: string | null
  /** Variables CSS que se aplican al contenedor del bloque (sobrescriben las del sitio solo dentro del bloque). */
  vars: Record<string, string>
  /** Contraste del texto y de los enlaces con el fondo (con el fondo del sitio si el bloque es transparente). */
  contrast: { text: number | null; link: number | null; secondary: number | null }
}

/**
 * Colores efectivos del bloque. Las variables --site-* se redefinen en el contenedor del bloque,
 * así que las reglas globales del sitio no pisan sus colores, y las tarjetas, títulos, metadatos
 * y separadores los heredan. `siteBackground` se usa solo para informar el contraste.
 */
export function resolveBlockColors(a: BlockAppearance, siteBackground?: string): BlockColors {
  const background = HEX.test(a.backgroundColor) ? a.backgroundColor : null
  const text = textColorFor(a, background)
  const against = background ?? (siteBackground && HEX.test(siteBackground) ? siteBackground : null)
  // Secundario: el texto mezclado con el fondo, pero sin bajar de 4,5:1.
  const textSecondary = text && background ? ensureContrast(mix(text, background, 0.3), background, text) : text
  const link = a.linkColorMode === 'manual' && HEX.test(a.linkColor) ? a.linkColor : text
  const divider = text && background ? mix(text, background, 0.75) : null
  const vars: Record<string, string> = {}
  if (text) {
    vars['--site-text'] = text
    vars['--site-text-secondary'] = textSecondary!
    vars['--site-accent'] = text
    vars['--block-text'] = text
  }
  if (link) vars['--site-link'] = link
  if (background) {
    vars['--block-bg'] = background
    vars['--site-card'] = background
    vars['--site-primary'] = text!
    vars['--site-border'] = divider!
  }
  return {
    background,
    text,
    textSecondary,
    link,
    divider,
    vars,
    contrast: {
      text: text && against ? contrastRatio(text, against) : null,
      link: link && against ? contrastRatio(link, against) : null,
      secondary: textSecondary && against ? contrastRatio(textSecondary, against) : null,
    },
  }
}

/** Colores del encabezado: su propio fondo (si es personalizado) y el color del título. */
export function resolveHeaderColors(d: BlockDesign, block: BlockColors): { background: string | null; title: string | null; secondary: string | null } {
  const h = d.header
  const background = h.backgroundMode === 'personalizado' && HEX.test(h.backgroundColor) ? h.backgroundColor : null
  const surface = background ?? block.background
  const auto = background ? textColorFor(d.appearance, background) : block.text
  const title = h.title.colorMode === 'manual' && HEX.test(h.title.color) ? h.title.color : auto
  const secondary = title && surface ? ensureContrast(mix(title, surface, 0.3), surface, title) : title
  return { background, title, secondary }
}

export const passesAA = (ratio: number | null) => ratio === null || ratio >= AA_NORMAL

/** Sponsors que se muestran (visibles y con logo), en orden. */
export function visibleSponsors(s: BlockSponsor): SponsorItem[] {
  return s.items.filter((it) => it.visible && it.logo.src)
}

/** ¿El grupo de sponsors se ve en este tamaño de pantalla? */
export function sponsorVisible(s: BlockSponsor, bp: Breakpoint): boolean {
  return s.enabled && s.position !== 'oculto' && s.devices[bp] && visibleSponsors(s).length > 0
}
