// Validación de la configuración del sitio. Funciones puras: las usa el formulario y se podrán
// reutilizar en el backend. Los errores se indexan por ruta ('identity.name', 'social.2.url'…).
import { LANGUAGES, PALETTE_FIELDS, SYSTEM_FONTS } from './defaults'
import { normalizeDomainHost } from './antiBlock'
import { HEX } from '../../lib/color'
import { isMediaRef } from '../../lib/mediaRef'
import type { LinkItem, SettingsSection, SitePalette, SiteSettings } from './types'

export type SettingsErrors = Record<string, string>

export { HEX, normalizeHex, contrastRatio } from '../../lib/color'

export function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && Boolean(url.hostname.includes('.'))
  } catch {
    return false
  }
}

/** Enlace de menú o pie: ruta interna (/…), https, mailto: o tel:. */
export function isLinkUrl(value: string): boolean {
  const v = value.trim()
  if (/^\/[^\s]*$/.test(v)) return true
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(v)) return true
  if (/^tel:\+?[0-9 ()-]{6,}$/i.test(v)) return true
  return isHttpsUrl(v)
}

const IMAGE_DATA = /^data:image\/(png|jpeg|webp|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[a-z0-9+/=]+$/i

/** Imagen: vacía, URL https, imagen subida (data URI de un tipo admitido) o archivo de la biblioteca. */
export function isImageSource(value: string): boolean {
  return value === '' || IMAGE_DATA.test(value) || isHttpsUrl(value) || isMediaRef(value)
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('es', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

/**
 * Heurística para no guardar credenciales en el navegador: prefijos conocidos de claves privadas,
 * nombres que hablan de secretos o cadenas largas y aleatorias.
 */
export function looksSecret(name: string, value: string): boolean {
  if (/(secret|secreto|token|password|contraseña|clave privada|private key|api[ _-]?key)/i.test(name)) return true
  if (/^(sk|rk|sk_live|sk_test|rk_live|pk_live|xox[abpr]|ghp|gho|github_pat|AKIA|AIza)[-_]?/i.test(value) && value.length >= 16) return true
  return value.length >= 32 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value)
}

function range(errors: SettingsErrors, path: string, value: number, min: number, max: number, unit = '') {
  if (!Number.isFinite(value) || value < min || value > max) errors[path] = `Entre ${min}${unit} y ${max}${unit}.`
}

function maxLength(errors: SettingsErrors, path: string, value: string, max: number) {
  if (value.length > max) errors[path] = `Máximo ${max} caracteres (tiene ${value.length}).`
}

function links(errors: SettingsErrors, base: string, list: LinkItem[]) {
  list.forEach((l, i) => {
    if (!l.label.trim()) errors[`${base}.${i}.label`] = 'Escribí el texto del enlace.'
    if (!isLinkUrl(l.url)) errors[`${base}.${i}.url`] = 'Usá una ruta (/seccion), https://…, mailto: o tel:.'
  })
}

function palette(errors: SettingsErrors, base: string, p: SitePalette) {
  for (const { key } of PALETTE_FIELDS) if (!HEX.test(p[key])) errors[`${base}.${key}`] = 'Color HEX de 6 dígitos (#rrggbb).'
}

export function validateSettings(s: SiteSettings): SettingsErrors {
  const e: SettingsErrors = {}

  // Identidad
  if (!s.identity.name.trim()) e['identity.name'] = 'El nombre del sitio es obligatorio.'
  maxLength(e, 'identity.name', s.identity.name, 80)
  if (!s.identity.shortName.trim()) e['identity.shortName'] = 'El nombre corto es obligatorio.'
  maxLength(e, 'identity.shortName', s.identity.shortName, 24)
  maxLength(e, 'identity.description', s.identity.description, 300)
  for (const key of ['logo', 'logoDark', 'favicon'] as const) {
    if (!isImageSource(s.identity[key])) e[`identity.${key}`] = 'Usá una URL https o subí una imagen PNG, JPG, WebP, SVG o ICO.'
  }
  if (!LANGUAGES[s.identity.language]) e['identity.language'] = 'Elegí un idioma de la lista.'
  if (!isValidTimezone(s.identity.timezone)) e['identity.timezone'] = 'Zona horaria no válida.'

  // Tema
  palette(e, 'theme.light', s.theme.light)
  palette(e, 'theme.dark', s.theme.dark)

  // Tipografías
  const families = new Set([...Object.keys(SYSTEM_FONTS), ...s.typography.externalFonts.map((f) => `ext:${f.id}`)])
  for (const [role, family] of Object.entries(s.typography.families)) if (!families.has(family)) e[`typography.families.${role}`] = 'Elegí una familia de la lista.'
  range(e, 'typography.baseSize', s.typography.baseSize, 12, 24, ' px')
  range(e, 'typography.lineHeight', s.typography.lineHeight, 1.1, 2.2)
  if (![300, 400, 500, 600, 700, 800, 900].includes(s.typography.headingWeight)) e['typography.headingWeight'] = 'Elegí un peso entre 300 y 900.'
  range(e, 'typography.headingScale', s.typography.headingScale, 1.05, 1.8)
  s.typography.externalFonts.forEach((f, i) => {
    if (!f.family.trim() || /["';{}<>]/.test(f.family)) e[`typography.externalFonts.${i}.family`] = 'Nombre de familia sin comillas ni símbolos.'
    if (f.provider === 'google') {
      if (!(f.weights ?? []).length) e[`typography.externalFonts.${i}.weights`] = 'Elegí al menos un peso.'
      else if (!f.url) e[`typography.externalFonts.${i}.family`] = 'No es un nombre de familia de Google Fonts válido.'
    } else if (!isHttpsUrl(f.url)) e[`typography.externalFonts.${i}.url`] = 'URL https de la hoja de estilos.'
    if (!f.fallback.trim() || /[;{}<>]/.test(f.fallback)) e[`typography.externalFonts.${i}.fallback`] = 'Indicá familias de respaldo (por ejemplo: Georgia, serif).'
  })

  // Layout
  const l = s.layout
  range(e, 'layout.containerMax', l.containerMax, 768, 2400, ' px')
  range(e, 'layout.articleMax', l.articleMax, 480, 2400, ' px')
  if (!e['layout.articleMax'] && l.articleMax > l.containerMax) e['layout.articleMax'] = 'No puede superar el ancho del contenedor.'
  range(e, 'layout.sideMargin', l.sideMargin, 0, 96, ' px')
  range(e, 'layout.columnGap', l.columnGap, 0, 96, ' px')
  range(e, 'layout.moduleSpacing', l.moduleSpacing, 0, 160, ' px')
  range(e, 'layout.breakpoints.tablet', l.breakpoints.tablet, 360, 1200, ' px')
  range(e, 'layout.breakpoints.desktop', l.breakpoints.desktop, 600, 2000, ' px')
  if (!e['layout.breakpoints.desktop'] && l.breakpoints.desktop <= l.breakpoints.tablet) e['layout.breakpoints.desktop'] = 'Tiene que ser mayor que el de tablet.'

  // Cabecera
  range(e, 'header.height', s.header.height, 40, 160, ' px')
  range(e, 'header.logoHeight', s.header.logoHeight, 16, 160, ' px')
  range(e, 'header.logoMaxWidth', s.header.logoMaxWidth, 40, 1200, ' px')
  for (const key of ['background', 'navBackground', 'navText'] as const) if (!HEX.test(s.header[key])) e[`header.${key}`] = 'Color HEX de 6 dígitos (#rrggbb).'
  links(e, 'header.menu', s.header.menu)
  if (s.header.menu.length > 12) e['header.menu'] = 'Hasta 12 elementos de menú.'

  // Pie
  maxLength(e, 'footer.copyright', s.footer.copyright, 200)
  maxLength(e, 'footer.institutional', s.footer.institutional, 500)
  links(e, 'footer.legalLinks', s.footer.legalLinks)
  links(e, 'footer.contactLinks', s.footer.contactLinks)
  s.footer.groups.forEach((g, i) => {
    if (!g.title.trim()) e[`footer.groups.${i}.title`] = 'Escribí el título del grupo.'
    links(e, `footer.groups.${i}.links`, g.links)
  })
  if (s.footer.groups.length > 4) e['footer.groups'] = 'Hasta 4 columnas de enlaces.'

  // Información general (todo opcional salvo el nombre público)
  if (!s.info.publicName.trim()) e['info.publicName'] = 'El nombre público es obligatorio.'
  maxLength(e, 'info.description', s.info.description, 500)
  if (s.info.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.info.email)) e['info.email'] = 'Correo no válido.'
  if (s.info.phone && !/^\+?[0-9 ()-]{6,20}$/.test(s.info.phone)) e['info.phone'] = 'Solo números, espacios, paréntesis, guiones y + inicial.'
  for (const key of ['siteUrl', 'privacyUrl', 'termsUrl'] as const) if (s.info[key] && !isHttpsUrl(s.info[key])) e[`info.${key}`] = 'URL https completa (https://…).'
  const seenDomains = new Set<string>()
  const mainHost = (() => {
    try {
      return new URL(s.info.siteUrl).hostname.toLowerCase()
    } catch {
      return ''
    }
  })()
  s.info.additionalDomains.forEach((raw, i) => {
    const host = normalizeDomainHost(raw)
    if (!host) e[`info.additionalDomains.${i}`] = 'Escribí solo el dominio u host (por ejemplo: ejemplo.com o www.ejemplo.com).'
    else if (host === mainHost) e[`info.additionalDomains.${i}`] = 'Ese dominio ya es el principal.'
    else if (seenDomains.has(host)) e[`info.additionalDomains.${i}`] = 'Ese dominio ya está en la lista.'
    else seenDomains.add(host)
  })
  if (s.info.antiBlockEnabled && !s.info.siteUrl) e['info.antiBlockEnabled'] = 'Definí primero el dominio principal.'
  if (s.info.antiBlockEnabled && s.info.additionalDomains.length === 0) e['info.additionalDomains'] = 'Agregá al menos un dominio alternativo.'

  // Redes sociales
  s.social.forEach((r, i) => {
    if (r.network === 'otra' && !r.label.trim()) e[`social.${i}.label`] = 'Escribí el nombre de la red.'
    if (r.url && !isHttpsUrl(r.url)) e[`social.${i}.url`] = 'URL https completa (https://…).'
  })

  // SEO
  if (!s.seo.defaultTitle.trim()) e['seo.defaultTitle'] = 'El nombre predeterminado es obligatorio.'
  maxLength(e, 'seo.defaultTitle', s.seo.defaultTitle, 70)
  maxLength(e, 'seo.defaultDescription', s.seo.defaultDescription, 200)
  if (!isImageSource(s.seo.ogImage)) e['seo.ogImage'] = 'Usá una URL https o subí una imagen PNG, JPG o WebP.'
  if (!LANGUAGES[s.seo.language]) e['seo.language'] = 'Elegí un idioma de la lista.'
  if (s.seo.canonicalBase && !isHttpsUrl(s.seo.canonicalBase)) e['seo.canonicalBase'] = 'URL https completa (https://…).'
  if (!s.seo.titleTemplate.includes('%s')) e['seo.titleTemplate'] = 'Tiene que incluir %s (el título de la nota o página).'
  maxLength(e, 'seo.titleTemplate', s.seo.titleTemplate, 80)

  // Integraciones: solo identificadores públicos
  const g = s.integrations
  if (g.googleAnalyticsId && !/^G-[A-Z0-9]{4,12}$/.test(g.googleAnalyticsId)) e['integrations.googleAnalyticsId'] = 'Formato G-XXXXXXX (GA4).'
  if (g.tagManagerId && !/^GTM-[A-Z0-9]{4,10}$/.test(g.tagManagerId)) e['integrations.tagManagerId'] = 'Formato GTM-XXXXXX.'
  for (const list of ['analytics', 'external'] as const) {
    g[list].forEach((item, i) => {
      if (!item.name.trim()) e[`integrations.${list}.${i}.name`] = 'Escribí el nombre del servicio.'
      if (!/^[A-Za-z0-9._:-]{2,64}$/.test(item.value)) e[`integrations.${list}.${i}.value`] = 'Solo letras, números, puntos, guiones y dos puntos (2–64), sin espacios.'
      if (looksSecret(item.name, item.value)) e[`integrations.${list}.${i}.value`] = 'Parece una credencial privada: no se guarda en el navegador. Queda pendiente del backend.'
    })
  }

  // Código rápido (ajustes temporales de producción)
  if (s.customCode.length > 20) e['customCode'] = 'Hasta 20 correcciones.'
  s.customCode.forEach((c, i) => {
    if (!c.label.trim()) e[`customCode.${i}.label`] = 'Poné un nombre para reconocerla.'
    if (!c.code.trim()) e[`customCode.${i}.code`] = 'Escribí el código.'
    if (c.enabled && c.scopes.length === 0) e[`customCode.${i}.scopes`] = 'Marcá al menos una página donde cargarla.'
  })
  return e
}

/** Cantidad de errores por sección (para marcar la navegación). */
export function errorsBySection(errors: SettingsErrors): Partial<Record<SettingsSection, number>> {
  const out: Partial<Record<SettingsSection, number>> = {}
  for (const path of Object.keys(errors)) {
    const section = path.split('.')[0] as SettingsSection
    out[section] = (out[section] ?? 0) + 1
  }
  return out
}
