import type { SiteSettings } from './types'
import { siteBase } from '../../site/seo'

/** Host de dominio sin protocolo, puerto, ruta ni mayúsculas. Vacío = inválido. */
export function normalizeDomainHost(raw: unknown): string {
  const value = (typeof raw === 'string' ? raw : '').trim().toLowerCase()
  if (!value) return ''
  const plain = value.replace(/^[a-z]+:\/\//i, '').split(/[/?#]/, 1)[0]?.trim() ?? ''
  const withoutPort = plain.replace(/:\d+$/, '')
  try {
    const url = new URL(`https://${withoutPort}`)
    const host = url.hostname.toLowerCase()
    return host.includes('.') ? host : ''
  } catch {
    return ''
  }
}

export function normalizeDomainHosts(list: readonly unknown[]): string[] {
  const out: string[] = []
  for (const raw of list) {
    const host = normalizeDomainHost(raw)
    if (host && !out.includes(host)) out.push(host)
  }
  return out
}

/** Script inline del sitio público: si se entra por un alias y el principal responde, redirige. */
export function antiBlockInlineScript(settings: SiteSettings): string | null {
  if (!settings.info.antiBlockEnabled) return null
  const aliases = normalizeDomainHosts(settings.info.additionalDomains)
  if (aliases.length === 0) return null
  let mainOrigin = ''
  let mainHost = ''
  try {
    const url = new URL(siteBase(settings))
    mainOrigin = url.origin
    mainHost = url.hostname.toLowerCase()
  } catch {
    return null
  }
  const eligible = aliases.filter((host) => host !== mainHost)
  if (eligible.length === 0) return null
  const cfg = JSON.stringify({ mainOrigin, mainHost, aliases: eligible, probePath: '/healthz', timeoutMs: 2500 })
  return `!function(){var c=${cfg};var h=(window.location.hostname||"").toLowerCase();if(!h||h===c.mainHost||c.aliases.indexOf(h)===-1)return;var t=c.mainOrigin+window.location.pathname+window.location.search+window.location.hash;var p=c.mainOrigin+c.probePath+"?origin="+encodeURIComponent(window.location.origin||("https://"+h));var ctl=typeof AbortController==="function"?new AbortController:null;var timer=ctl?window.setTimeout(function(){ctl.abort()},c.timeoutMs):0;var clear=function(){if(timer)window.clearTimeout(timer)};try{fetch(p,{method:"GET",mode:"no-cors",cache:"no-store",credentials:"omit",redirect:"follow",signal:ctl?ctl.signal:void 0}).then(function(){clear();if(window.location.href!==t)window.location.replace(t)}).catch(function(){clear()})}catch(_e){clear()}}();`
}
