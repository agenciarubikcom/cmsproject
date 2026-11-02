// Configuración global del sitio (módulo General). Son valores por defecto para el sitio público:
// la configuración de cada template, objeto o nota prevalece sobre ellos (ver docs/decisions/0006).

/** Paleta de colores del sitio (HEX #RRGGBB). */
export interface SitePalette {
  primary: string
  secondary: string
  accent: string
  background: string
  card: string
  text: string
  textSecondary: string
  link: string
  border: string
  success: string
  warning: string
  error: string
}

export type ThemeMode = 'claro' | 'oscuro' | 'sistema'

/** Fuente externa declarada (por ejemplo, una hoja de Google Fonts). Solo se carga si está activa. */
export interface ExternalFont {
  id: string
  /** Nombre de la familia tal como lo declara la hoja de estilos. */
  family: string
  /** URL https de la hoja de estilos (@font-face). */
  url: string
  /** Familias de respaldo si no carga (sin conexión, bloqueada). */
  fallback: string
  /** Si está desactivada, la familia se declara pero no se descarga: se usa el respaldo. */
  enabled: boolean
  /**
   * De dónde sale: declarada a mano (URL escrita) o elegida del catálogo de Google Fonts. En las de
   * Google la URL se arma siempre desde la familia y los pesos (googleFonts/model.ts). Opcional:
   * sin el dato, es 'manual'.
   */
  provider?: 'manual' | 'google'
  /** Pesos que se descargan (solo Google). */
  weights?: number[]
  /** Si también se descargan las itálicas (solo Google). */
  italic?: boolean
}

export type FontRole = 'headings' | 'body' | 'navigation' | 'summary' | 'meta'

export interface SiteTypography {
  /** Id de familia por rol: una de SYSTEM_FONTS o 'ext:<id>' de una fuente externa. */
  families: Record<FontRole, string>
  /** Tamaño base del cuerpo, en px. */
  baseSize: number
  lineHeight: number
  headingWeight: number
  /** Escala modular de titulares (h3 = base × escala, h2 = base × escala², h1 = base × escala³). */
  headingScale: number
  externalFonts: ExternalFont[]
}

export interface SiteLayout {
  /** Ancho máximo del contenedor general (px). */
  containerMax: number
  /** Ancho máximo del cuerpo de las noticias (px). */
  articleMax: number
  sideMargin: number
  columnGap: number
  moduleSpacing: number
  /** Desde qué ancho de pantalla se usa el layout de tablet y de escritorio (px). */
  breakpoints: { tablet: number; desktop: number }
  /** Ancho de la barra lateral del sitio en las notas (px). */
  sidebarWidth: number
}

export interface LinkItem {
  id: string
  label: string
  url: string
}

export interface LinkGroup {
  id: string
  title: string
  links: LinkItem[]
}

export interface SiteHeader {
  showLogo: boolean
  height: number
  /** Alto del logotipo en la cabecera (px). Su ancho sale de sus proporciones. */
  logoHeight: number
  /** Ancho máximo del logotipo (px): uno muy ancho se achica para no pasarlo. */
  logoMaxWidth: number
  /** Dónde va el logotipo (y el texto de debajo) en la cabecera. */
  logoAlign: 'centro' | 'izquierda'
  background: string
  navBackground: string
  navText: string
  showNav: boolean
  sticky: boolean
  menu: LinkItem[]
}

export interface SiteFooter {
  /** Texto de copyright. {año} y {medio} se reemplazan al mostrarlo. */
  copyright: string
  institutional: string
  legalLinks: LinkItem[]
  contactLinks: LinkItem[]
  showSocial: boolean
  groups: LinkGroup[]
}

export interface SiteInfo {
  legalName: string
  publicName: string
  description: string
  address: string
  email: string
  phone: string
  siteUrl: string
  privacyUrl: string
  termsUrl: string
}

export type SocialNetwork = 'facebook' | 'instagram' | 'youtube' | 'tiktok' | 'x' | 'linkedin' | 'whatsapp' | 'otra'

export interface SocialLink {
  id: string
  network: SocialNetwork
  /** Nombre visible (en las redes predefinidas se completa solo; en “otra” lo escribe el usuario). */
  label: string
  url: string
  visible: boolean
}

export interface SiteSeo {
  defaultTitle: string
  defaultDescription: string
  /** Imagen Open Graph por defecto (URL https o imagen subida). */
  ogImage: string
  shareSiteName: string
  language: string
  canonicalBase: string
  /** Plantilla de título: %s = título de la nota o página, %sitio = nombre del sitio. */
  titleTemplate: string
}

export interface IntegrationId {
  id: string
  name: string
  value: string
}

export interface SiteIntegrations {
  /** Google Analytics 4 (G-XXXXXXX). Solo el identificador público. */
  googleAnalyticsId: string
  /** Google Tag Manager (GTM-XXXXXX). */
  tagManagerId: string
  analytics: IntegrationId[]
  external: IntegrationId[]
}

export interface RssFeedSettings {
  /** Si está activo, el feed responde con XML en el sitio público. */
  enabled: boolean
  /** Si está activo, el sitemap del feed aparece en `sitemap.xml` y responde con XML. */
  sitemap: boolean
}

export interface SiteRssSettings {
  main: RssFeedSettings
  sections: RssFeedSettings
  tags: RssFeedSettings
  authors: RssFeedSettings
}

export interface SiteIdentity {
  name: string
  shortName: string
  description: string
  /** URL https o imagen subida (data URI). '' = sin logotipo. */
  logo: string
  logoDark: string
  favicon: string
  language: string
  timezone: string
}

export interface SiteSettings {
  schemaVersion: number
  identity: SiteIdentity
  theme: { mode: ThemeMode; light: SitePalette; dark: SitePalette }
  typography: SiteTypography
  layout: SiteLayout
  header: SiteHeader
  footer: SiteFooter
  info: SiteInfo
  social: SocialLink[]
  seo: SiteSeo
  integrations: SiteIntegrations
  rss: SiteRssSettings
}

export type SettingsSection = keyof Omit<SiteSettings, 'schemaVersion' | 'rss'>
