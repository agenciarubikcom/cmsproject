import { normalizeLink, safeHref } from './links'
import { parseYouTube } from './promo'

export type SocialEmbedProvider = 'youtube' | 'instagram' | 'tiktok' | 'x'

export interface SocialEmbedData {
  provider: SocialEmbedProvider
  url: string
  embedUrl?: string
}

function extractEmbedSource(raw: string): string {
  const text = raw.trim()
  if (!text.startsWith('<')) return text
  const permalink = /data-instgrm-permalink=["']([^"']+)["']/i.exec(text)?.[1]
  if (permalink) return permalink
  const source = /<(?:iframe|blockquote|a)\b[^>]*?(?:src|href)=["']([^"']+)["']/i.exec(text)?.[1]
  return source ?? text
}

function parseInstagram(url: URL): SocialEmbedData | null {
  if (!/(^|\.)instagram\.com$/i.test(url.hostname)) return null
  const match = /^\/(p|reel|tv)\/([^/?#]+)/i.exec(url.pathname)
  if (!match) return null
  const [, kind, id] = match
  return {
    provider: 'instagram',
    url: `https://www.instagram.com/${kind}/${id}/`,
    embedUrl: `https://www.instagram.com/${kind}/${id}/embed/captioned/`,
  }
}

function parseTikTok(url: URL): SocialEmbedData | null {
  if (!/(^|\.)tiktok\.com$/i.test(url.hostname)) return null
  const videoId = /^\/@[^/]+\/video\/(\d+)/i.exec(url.pathname)?.[1] ?? /^\/embed\/(?:v2|v3)\/(\d+)/i.exec(url.pathname)?.[1]
  if (!videoId) return null
  return {
    provider: 'tiktok',
    url: /^\/@/i.test(url.pathname) ? url.href : `https://www.tiktok.com/@embed/video/${videoId}`,
    embedUrl: `https://www.tiktok.com/embed/v3/${videoId}`,
  }
}

function parseX(url: URL): SocialEmbedData | null {
  if (!/(^|\.)((x|twitter)\.com)$/i.test(url.hostname)) return null
  const match = /^\/([^/]+)\/status\/(\d+)/i.exec(url.pathname)
  if (!match) return null
  const [, user, id] = match
  return { provider: 'x', url: `https://x.com/${user}/status/${id}` }
}

export function socialEmbedLabel(provider: SocialEmbedProvider): string {
  switch (provider) {
    case 'youtube':
      return 'YouTube'
    case 'instagram':
      return 'Instagram'
    case 'tiktok':
      return 'TikTok'
    case 'x':
      return 'X'
  }
}

export function parseSocialEmbed(raw: string): SocialEmbedData | null {
  const value = extractEmbedSource(raw)
  const normalized = normalizeLink(value)
  if (!normalized) return null
  const youTube = parseYouTube(normalized)
  if (youTube) {
    return {
      provider: 'youtube',
      url: `https://www.youtube.com/watch?v=${youTube.id}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${youTube.id}`,
    }
  }
  let url: URL
  try {
    url = new URL(normalized)
  } catch {
    return null
  }
  return parseInstagram(url) ?? parseTikTok(url) ?? parseX(url)
}

export function safeEmbedUrl(url: unknown): string | undefined {
  return safeHref(url)
}
