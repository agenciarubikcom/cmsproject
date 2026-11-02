// Valores predeterminados completos de la configuración del sitio. DATOS DE DEMOSTRACIÓN: el medio,
// sus direcciones y dominios (.example) son ficticios.
import type { CustomCodeScope, FontRole, SettingsSection, SitePalette, SiteSettings, SocialNetwork } from './types'

export const SETTINGS_SCHEMA_VERSION = 2

/** Paleta clara para un medio periodístico: fondo blanco, texto casi negro, rojo editorial. */
export const LIGHT_PALETTE: SitePalette = {
  primary: '#a3141c',
  secondary: '#1e293b',
  accent: '#0e7490',
  background: '#ffffff',
  card: '#f8f7f4',
  text: '#161616',
  textSecondary: '#575757',
  link: '#0b57a4',
  border: '#e2e0da',
  success: '#1d7a4f',
  warning: '#8a5a00',
  error: '#b42318',
}

/** Paleta oscura equivalente (contraste AA sobre el fondo oscuro). */
export const DARK_PALETTE: SitePalette = {
  primary: '#f0565c',
  secondary: '#cbd5e1',
  accent: '#5ec4d8',
  background: '#121212',
  card: '#1c1c1e',
  text: '#f2f2f2',
  textSecondary: '#b3b3b3',
  link: '#7db3f0',
  border: '#333333',
  success: '#4ade80',
  warning: '#fbbf24',
  error: '#f87171',
}

export const PALETTE_FIELDS: Array<{ key: keyof SitePalette; label: string; hint?: string }> = [
  { key: 'primary', label: 'Color primario', hint: 'Marca, botones y elementos destacados' },
  { key: 'secondary', label: 'Color secundario', hint: 'Barras y fondos de contraste' },
  { key: 'accent', label: 'Color de acento', hint: 'Volantas, secciones y detalles' },
  { key: 'background', label: 'Fondo general' },
  { key: 'card', label: 'Fondo de tarjetas' },
  { key: 'text', label: 'Texto principal' },
  { key: 'textSecondary', label: 'Texto secundario' },
  { key: 'link', label: 'Enlaces' },
  { key: 'border', label: 'Bordes y separadores' },
  { key: 'success', label: 'Éxito' },
  { key: 'warning', label: 'Advertencia' },
  { key: 'error', label: 'Error' },
]

/**
 * Fuentes seguras: Inter viene incluida en el proyecto (sin internet) y las demás son del sistema.
 * Las fuentes externas se agregan aparte y solo se descargan si están activas.
 */
export const SYSTEM_FONTS: Record<string, { label: string; stack: string }> = {
  inter: { label: 'Inter (incluida)', stack: '"Inter Variable", Inter, system-ui, sans-serif' },
  'system-sans': { label: 'Sans del sistema', stack: 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif' },
  georgia: { label: 'Georgia (serif)', stack: 'Georgia, "Times New Roman", serif' },
  times: { label: 'Times New Roman (serif)', stack: '"Times New Roman", Times, serif' },
  helvetica: { label: 'Helvetica / Arial', stack: 'Helvetica, Arial, sans-serif' },
  verdana: { label: 'Verdana', stack: 'Verdana, Geneva, sans-serif' },
  trebuchet: { label: 'Trebuchet MS', stack: '"Trebuchet MS", Tahoma, sans-serif' },
  mono: { label: 'Monoespaciada', stack: 'ui-monospace, Menlo, Consolas, monospace' },
}

export const FONT_ROLES: Array<{ key: FontRole; label: string }> = [
  { key: 'headings', label: 'Titulares' },
  { key: 'body', label: 'Cuerpo de las noticias' },
  { key: 'navigation', label: 'Navegación' },
  { key: 'summary', label: 'Bajadas' },
  { key: 'meta', label: 'Metadatos y etiquetas' },
]

export const LANGUAGES: Record<string, string> = {
  'es-UY': 'Español (Uruguay)',
  'es-AR': 'Español (Argentina)',
  'es-ES': 'Español (España)',
  'es-MX': 'Español (México)',
  'pt-BR': 'Portugués (Brasil)',
  'en-US': 'Inglés (Estados Unidos)',
}

const FALLBACK_TIMEZONES = ['America/Montevideo', 'America/Argentina/Buenos_Aires', 'America/Sao_Paulo', 'America/Mexico_City', 'America/New_York', 'Europe/Madrid', 'UTC']

/** Zonas horarias IANA del navegador (con una lista corta de respaldo). */
export function timezones(): string[] {
  try {
    const list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone')
    return list && list.length > 0 ? list : FALLBACK_TIMEZONES
  } catch {
    return FALLBACK_TIMEZONES
  }
}

export const SOCIAL_NETWORKS: Record<SocialNetwork, { label: string; placeholder: string; short: string }> = {
  facebook: { label: 'Facebook', placeholder: 'https://www.facebook.com/tu-medio', short: 'f' },
  instagram: { label: 'Instagram', placeholder: 'https://www.instagram.com/tu-medio', short: 'ig' },
  youtube: { label: 'YouTube', placeholder: 'https://www.youtube.com/@tu-medio', short: 'yt' },
  tiktok: { label: 'TikTok', placeholder: 'https://www.tiktok.com/@tu-medio', short: 'tt' },
  x: { label: 'X', placeholder: 'https://x.com/tu-medio', short: 'x' },
  linkedin: { label: 'LinkedIn', placeholder: 'https://www.linkedin.com/company/tu-medio', short: 'in' },
  whatsapp: { label: 'WhatsApp', placeholder: 'https://wa.me/59899000000', short: 'wa' },
  otra: { label: 'Otra red', placeholder: 'https://…', short: '•' },
}

export const BUILT_IN_NETWORKS: SocialNetwork[] = ['facebook', 'instagram', 'youtube', 'tiktok', 'x', 'linkedin', 'whatsapp']

/** Páginas donde se puede cargar un ajuste rápido (General › Código rápido). */
export const CUSTOM_CODE_SCOPE_VALUES: CustomCodeScope[] = ['portadas', 'notas', 'secciones']

export const CUSTOM_CODE_SCOPES: Array<{ value: CustomCodeScope; label: string }> = [
  { value: 'portadas', label: 'Portadas' },
  { value: 'notas', label: 'Notas' },
  { value: 'secciones', label: 'Secciones' },
]

const SECTIONS_MENU = ['Ciudad', 'Economía', 'Ciencia', 'Cultura', 'Deportes']
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function createDefaultSettings(): SiteSettings {
  return {
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    identity: {
      name: 'El Diario Demo',
      shortName: 'Diario Demo',
      description: 'Medio periodístico ficticio para la demostración de Redacción CMS.',
      logo: '',
      logoDark: '',
      favicon: '',
      language: 'es-UY',
      timezone: 'America/Montevideo',
    },
    theme: { mode: 'claro', light: { ...LIGHT_PALETTE }, dark: { ...DARK_PALETTE } },
    typography: {
      families: { headings: 'georgia', body: 'georgia', navigation: 'inter', summary: 'georgia', meta: 'inter' },
      baseSize: 17,
      lineHeight: 1.6,
      headingWeight: 700,
      headingScale: 1.25,
      externalFonts: [],
    },
    layout: {
      containerMax: 1200,
      articleMax: 720,
      sideMargin: 24,
      columnGap: 24,
      moduleSpacing: 32,
      breakpoints: { tablet: 600, desktop: 1024 },
    },
    header: {
      showLogo: true,
      height: 72,
      logoHeight: 48,
      logoMaxWidth: 320,
      logoAlign: 'centro',
      background: '#ffffff',
      navBackground: '#1e293b',
      navText: '#ffffff',
      showNav: true,
      showMenuButton: true,
      sticky: false,
      menu: [{ id: 'menu-inicio', label: 'Inicio', url: '/' }, ...SECTIONS_MENU.map((s) => ({ id: `menu-${slug(s)}`, label: s, url: `/${slug(s)}` }))],
    },
    footer: {
      copyright: '© {año} {medio}. Sitio ficticio de demostración.',
      institutional: 'El Diario Demo es un medio inventado para mostrar las funciones del CMS. Ninguna noticia es real.',
      legalLinks: [
        { id: 'legal-privacidad', label: 'Política de privacidad', url: '/privacidad' },
        { id: 'legal-terminos', label: 'Términos de uso', url: '/terminos' },
      ],
      contactLinks: [{ id: 'contacto-redaccion', label: 'Escribile a la redacción', url: 'mailto:redaccion@eldiariodemo.example' }],
      showSocial: true,
      groups: [
        { id: 'grupo-secciones', title: 'Secciones', links: SECTIONS_MENU.map((s) => ({ id: `pie-${slug(s)}`, label: s, url: `/${slug(s)}` })) },
        {
          id: 'grupo-medio',
          title: 'El medio',
          links: [
            { id: 'pie-quienes', label: 'Quiénes somos', url: '/institucional' },
            { id: 'pie-contacto', label: 'Contacto', url: '/contacto' },
          ],
        },
      ],
    },
    info: {
      legalName: 'El Diario Demo S. A. (ficticia)',
      publicName: 'El Diario Demo',
      description: 'Diario digital ficticio con noticias inventadas de Valdemora, Arenales y Costa Bruma.',
      address: 'Av. de los Ejemplos 1234, Valdemora (ficticia)',
      email: 'redaccion@eldiariodemo.example',
      phone: '',
      siteUrl: 'https://eldiariodemo.example',
      additionalDomains: [],
      antiBlockEnabled: false,
      privacyUrl: 'https://eldiariodemo.example/privacidad',
      termsUrl: 'https://eldiariodemo.example/terminos',
    },
    social: BUILT_IN_NETWORKS.map((network) => ({ id: `red-${network}`, network, label: SOCIAL_NETWORKS[network].label, url: '', visible: true })),
    seo: {
      defaultTitle: 'El Diario Demo',
      defaultDescription: 'Noticias ficticias de Valdemora y la región, para la demostración del CMS.',
      ogImage: '',
      shareSiteName: 'El Diario Demo',
      language: 'es-UY',
      canonicalBase: 'https://eldiariodemo.example',
      titleTemplate: '%s | %sitio',
    },
    integrations: { googleAnalyticsId: '', tagManagerId: '', analytics: [], external: [] },
    customCode: [],
    rss: {
      main: { enabled: true, sitemap: true },
      sections: { enabled: true, sitemap: false },
      tags: { enabled: false, sitemap: false },
      authors: { enabled: false, sitemap: false },
    },
  }
}

export const SECTION_META: Record<SettingsSection, { label: string; path: string; description: string }> = {
  identity: { label: 'Identidad del sitio', path: 'identidad', description: 'Nombre, logotipos, favicon, idioma y zona horaria.' },
  theme: { label: 'Colores y tema', path: 'colores', description: 'Paleta del sitio para el tema claro y el oscuro.' },
  typography: { label: 'Tipografías', path: 'tipografias', description: 'Familias por uso, tamaños, interlineado y escala de titulares.' },
  layout: { label: 'Layout y responsive', path: 'layout', description: 'Anchos máximos, márgenes, separaciones y breakpoints.' },
  header: { label: 'Cabecera y navegación', path: 'cabecera', description: 'Logotipo, altura, colores, menú y comportamiento.' },
  footer: { label: 'Pie de página', path: 'pie', description: 'Copyright, información institucional y enlaces.' },
  info: { label: 'Información general', path: 'informacion', description: 'Datos legales y de contacto de la organización.' },
  social: { label: 'Redes sociales', path: 'redes', description: 'Perfiles del medio, orden y visibilidad.' },
  seo: { label: 'SEO y compartición', path: 'seo', description: 'Metadatos predeterminados para buscadores y redes.' },
  integrations: { label: 'Integraciones', path: 'integraciones', description: 'Identificadores públicos de analítica y servicios.' },
  customCode: { label: 'Código rápido (CSS/JS)', path: 'codigo', description: 'Ajustes temporales de CSS y JavaScript, por tipo de página, para corregir en producción.' },
}

export const SECTION_ORDER: SettingsSection[] = ['identity', 'theme', 'typography', 'layout', 'header', 'footer', 'info', 'social', 'seo', 'integrations', 'customCode']
