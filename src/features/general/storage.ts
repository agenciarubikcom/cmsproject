// Persistencia de la configuración del sitio. Misma forma que los otros repositorios: interfaz
// asíncrona, hoy sobre localStorage y mañana sobre la API.
import { uid } from '../../lib/ids'
import { quarantine, readStored, RECOVERY_HINT, remoteSaved, removeStored, writeStored } from '../../lib/localStore'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import { BUILT_IN_NETWORKS, createDefaultSettings, CUSTOM_CODE_SCOPE_VALUES, SETTINGS_SCHEMA_VERSION, SOCIAL_NETWORKS } from './defaults'
import { normalizeDomainHosts } from './antiBlock'
import { cleanWeights, googleFontsUrl } from './googleFonts/model'
import type { CustomCodeScope, CustomCodeSnippet, ExternalFont, IntegrationId, LinkGroup, LinkItem, SiteSettings, SocialLink, SocialNetwork } from './types'

export type SettingsLoadResult =
  | { status: 'saved'; data: SiteSettings; savedAt: string | null; normalized: boolean }
  | { status: 'default'; data: SiteSettings }
  | { status: 'invalid'; data: SiteSettings; reason: string }

export interface SettingsRepository {
  load(): Promise<SettingsLoadResult>
  save(settings: SiteSettings): Promise<{ savedAt: string }>
  clear(): Promise<void>
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Completa lo guardado con los valores predeterminados: los campos nuevos toman su valor por
 * defecto y los que cambiaron de tipo se descartan. Así agregar campos no rompe datos existentes.
 */
export function mergeWithDefaults<T>(defaults: T, value: unknown): T {
  if (Array.isArray(defaults)) return (Array.isArray(value) ? value : defaults) as T
  if (isObject(defaults)) {
    const source = isObject(value) ? value : {}
    return Object.fromEntries(Object.entries(defaults).map(([k, d]) => [k, mergeWithDefaults(d, source[k])])) as T
  }
  return (typeof value === typeof defaults ? value : defaults) as T
}

/** Normaliza listas: ids presentes, redes predefinidas que falten y campos de cada elemento. */
export function normalizeSettings(raw: unknown): SiteSettings {
  const defaults = createDefaultSettings()
  const s = mergeWithDefaults(defaults, raw)
  const withId = <T extends { id: string }>(prefix: string, item: T): T => ({ ...item, id: item.id || uid(prefix) })
  const link = (l: unknown): LinkItem => withId('enlace', mergeWithDefaults<LinkItem>({ id: '', label: '', url: '' }, l))
  s.header.menu = s.header.menu.map(link)
  if (s.header.logoAlign !== 'izquierda') s.header.logoAlign = 'centro'
  s.footer.legalLinks = s.footer.legalLinks.map(link)
  s.footer.contactLinks = s.footer.contactLinks.map(link)
  s.footer.groups = s.footer.groups.map((g): LinkGroup => {
    const group = mergeWithDefaults<LinkGroup>({ id: '', title: '', links: [] }, g)
    return withId('grupo', { ...group, links: group.links.map(link) })
  })
  s.info.additionalDomains = normalizeDomainHosts(Array.isArray(s.info.additionalDomains) ? s.info.additionalDomains : [])
  s.info.antiBlockEnabled = s.info.antiBlockEnabled === true
  s.typography.externalFonts = s.typography.externalFonts.map((raw) => normalizeExternalFont(withId('fuente', mergeWithDefaults<ExternalFont>({ id: '', family: '', url: '', fallback: 'serif', enabled: false, provider: 'manual', weights: [], italic: false }, raw))))
  s.integrations.analytics = s.integrations.analytics.map((i) => withId('int', mergeWithDefaults<IntegrationId>({ id: '', name: '', value: '' }, i)))
  s.integrations.external = s.integrations.external.map((i) => withId('int', mergeWithDefaults<IntegrationId>({ id: '', name: '', value: '' }, i)))
  const social: SocialLink[] = s.social
    .map((r) => withId('red', mergeWithDefaults<SocialLink>({ id: '', network: 'otra', label: '', url: '', visible: true }, r)))
    .filter((r) => r.network in SOCIAL_NETWORKS)
  // Las redes predefinidas siempre existen (si faltan, se agregan al final, vacías).
  for (const network of BUILT_IN_NETWORKS) {
    if (!social.some((r) => r.network === network)) social.push({ id: `red-${network}`, network: network as SocialNetwork, label: SOCIAL_NETWORKS[network].label, url: '', visible: true })
  }
  s.social = social
  s.customCode = normalizeCustomCode(s.customCode)
  s.schemaVersion = SETTINGS_SCHEMA_VERSION
  return s
}

/**
 * Ajustes rápidos de producción: se valida el tipo (CSS o JS), las páginas donde se cargan y que el
 * código sea texto. Una corrección sin páginas marcadas se cargaría en ninguna: queda en todas.
 */
function normalizeCustomCode(list: unknown): CustomCodeSnippet[] {
  if (!Array.isArray(list)) return []
  return list.map((raw) => {
    const item = mergeWithDefaults<CustomCodeSnippet>({ id: '', label: '', kind: 'css', scopes: [], code: '', enabled: true }, raw)
    const scopes = (Array.isArray(item.scopes) ? item.scopes : []).filter((x): x is CustomCodeScope => CUSTOM_CODE_SCOPE_VALUES.includes(x as CustomCodeScope))
    return {
      id: item.id || uid('codigo'),
      label: typeof item.label === 'string' ? item.label : '',
      code: typeof item.code === 'string' ? item.code : '',
      kind: item.kind === 'js' ? 'js' : 'css',
      enabled: item.enabled !== false,
      scopes: scopes.length > 0 ? scopes : [...CUSTOM_CODE_SCOPE_VALUES],
    }
  })
}

/**
 * Carga sincrónica (lee lib/localStore, sin esperas). La usa `load()` y el sitio público, que la
 * necesita al dibujar en el servidor (ADR 0026).
 */
export function loadSettingsNow(): SettingsLoadResult {
  const stored = readStored(STORAGE_KEYS.general)
  if (stored.kind === 'error') return { status: 'invalid', data: createDefaultSettings(), reason: stored.reason }
  if (stored.kind === 'empty') return { status: 'default', data: createDefaultSettings() }
  if (!isObject(stored.envelope.data)) {
    quarantine(STORAGE_KEYS.general, stored.raw, 'Configuración con formato inválido.')
    return { status: 'invalid', data: createDefaultSettings(), reason: `La configuración guardada está dañada. ${RECOVERY_HINT}` }
  }
  const data = normalizeSettings(stored.envelope.data)
  const normalized = stored.adopted || JSON.stringify(data) !== JSON.stringify(stored.envelope.data)
  return { status: 'saved', data, savedAt: stored.envelope.savedAt, normalized }
}

export const localStorageSettingsRepository: SettingsRepository = {
  async load() {
    return loadSettingsNow()
  },
  async save(settings) {
    const savedAt = writeStored(STORAGE_KEYS.general, settings)
    // Con la API local (ADR 0023), espera a que la base lo confirme.
    await remoteSaved(STORAGE_KEYS.general)
    return { savedAt }
  },
  async clear() {
    removeStored(STORAGE_KEYS.general)
    await remoteSaved(STORAGE_KEYS.general)
  },
}

export const settingsRepository: SettingsRepository = localStorageSettingsRepository

/**
 * Fuente de Google: la URL se vuelve a armar desde la familia y los pesos (lo guardado podría estar
 * alterado). Si no se puede, queda sin URL y la validación lo señala.
 */
export function normalizeExternalFont(f: ExternalFont): ExternalFont {
  if (f.provider !== 'google') {
    const { weights: _w, italic: _i, ...manual } = f
    return { ...manual, provider: 'manual' }
  }
  const weights = cleanWeights(f.weights)
  const italic = f.italic === true
  return { ...f, provider: 'google', weights: weights.length ? weights : [400], italic, url: googleFontsUrl(f.family, weights.length ? weights : [400], italic) ?? '' }
}
