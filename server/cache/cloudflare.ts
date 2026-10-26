// Caché de Cloudflare (ADR 0029): cuando cambia lo que muestra el sitio (`siteVersion`), se le pide a
// Cloudflare que borre lo que tiene guardado del sitio. Solo con CLOUDFLARE_ZONE_ID y CLOUDFLARE_API_TOKEN
// (un token con permiso «Cache Purge» de esa zona). El token vive solo en el servidor: nunca se registra
// ni se manda al navegador. Sin configurarlo, no hace nada.
import type { Db } from '../db/client'
import { siteVersion } from '../public/version'

export interface EdgePurgeConfig {
  zoneId: string
  token: string
  /** Solo estos dominios (CLOUDFLARE_PURGE_HOSTS, separados por coma); vacío = toda la zona. */
  hosts: string[]
}

export function edgePurgeConfig(env: Record<string, string | undefined>): EdgePurgeConfig | null {
  const zoneId = env.CLOUDFLARE_ZONE_ID?.trim()
  const token = env.CLOUDFLARE_API_TOKEN?.trim()
  if (!zoneId || !token) return null
  if (!/^[a-f0-9]{32}$/i.test(zoneId)) throw new Error('CLOUDFLARE_ZONE_ID no tiene el formato de un id de zona.')
  const hosts = (env.CLOUDFLARE_PURGE_HOSTS ?? '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter((h) => /^[a-z0-9.-]+$/.test(h))
  return { zoneId, token, hosts }
}

/** Pedido a la API de Cloudflare para borrar la caché (de los dominios indicados o de toda la zona). */
export function purgeRequest(cfg: EdgePurgeConfig): { url: string; init: RequestInit } {
  return {
    url: `https://api.cloudflare.com/client/v4/zones/${cfg.zoneId}/purge_cache`,
    init: {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(cfg.hosts.length ? { hosts: cfg.hosts } : { purge_everything: true }),
    },
  }
}

interface WatchOptions {
  db: Db
  tenantId: string
  cfg: EdgePurgeConfig
  intervalMs?: number
  fetch?: typeof fetch
  log?: (message: string) => void
  /** Para las pruebas: la versión (si no, `siteVersion`). */
  version?: () => Promise<string>
}

/**
 * Mira la versión del sitio cada `intervalMs` y, cuando cambia, borra la caché de Cloudflare. Si falla,
 * lo vuelve a intentar en la vuelta siguiente (no se pierde el cambio). Devuelve cómo detenerlo y una
 * vuelta manual (`tick`, para las pruebas).
 */
export function watchEdgePurge({ db, tenantId, cfg, intervalMs = 5000, fetch: doFetch = fetch, log = console.log, version }: WatchOptions) {
  const current = version ?? (() => siteVersion(db, tenantId))
  let last: string | null = null
  let pending = false
  let running = false
  const tick = async () => {
    if (running) return
    running = true
    try {
      const v = await current()
      if (last !== null && v !== last) pending = true
      last = v
      if (!pending) return
      const { url, init } = purgeRequest(cfg)
      const res = await doFetch(url, init)
      const body = (await res.json().catch(() => null)) as { success?: boolean } | null
      if (!res.ok || body?.success === false) throw new Error(`Cloudflare respondió ${res.status}`)
      pending = false
      log(`Caché de Cloudflare borrada (${cfg.hosts.length ? cfg.hosts.join(', ') : 'toda la zona'}).`)
    } catch (err) {
      log(`No se pudo borrar la caché de Cloudflare: ${(err as Error).message}. Se reintenta.`)
    } finally {
      running = false
    }
  }
  const timer = setInterval(() => void tick(), intervalMs)
  void tick()
  return { stop: () => clearInterval(timer), tick }
}
