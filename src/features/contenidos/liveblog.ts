import { formatInSiteZone } from '../../lib/dates'
import { plainText } from './selectors'
import type { LiveblogCoverageStatus, LiveblogEntry, LiveblogEntryStatus, LiveblogKind, LiveblogPalette, Note, NoteContentType, NoteLiveblog, RichTextDoc } from './types'

export const LIVEBLOG_TYPES: NoteContentType[] = ['articulo', 'liveblog']
export const LIVEBLOG_KINDS: LiveblogKind[] = ['general', 'deportivo', 'evento_virtual']
export const LIVEBLOG_STATUSES: LiveblogCoverageStatus[] = ['scheduled', 'live', 'paused', 'finished', 'archived']
export const LIVEBLOG_ENTRY_STATUSES: LiveblogEntryStatus[] = ['draft', 'published', 'retracted']
export const LIVEBLOG_EMBED = 'liveblog'
export const LIVEBLOG_LIMITS = { headline: 140, entries: 200 } as const
export const LIVEBLOG_DEFAULT_PALETTE: LiveblogPalette = { accent: '#dc2626', soft: '#fee2e2', text: '#7f1d1d' }

const HEX = /^#[0-9a-f]{6}$/i
const ISO = /^\d{4}-\d{2}-\d{2}T/

function emptyDoc(): RichTextDoc {
  return { type: 'doc', content: [{ type: 'paragraph' }] }
}

function isDoc(value: unknown): value is RichTextDoc {
  return Boolean(value && typeof value === 'object' && (value as RichTextDoc).type === 'doc')
}

function color(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX.test(value.trim()) ? value.trim() : fallback
}

function text(value: unknown, max = 120): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function validUrl(value: unknown): string {
  if (typeof value !== 'string') return ''
  const raw = value.trim()
  if (!raw) return ''
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : ''
  } catch {
    return ''
  }
}

function iso(value: unknown): string {
  return typeof value === 'string' && ISO.test(value) && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : ''
}

function normalizeAuthorIds(value: Partial<LiveblogEntry> & { authorIds?: unknown; authorId?: unknown }): string[] {
  const many = Array.isArray(value.authorIds) ? value.authorIds : []
  const raw = many.length ? many : typeof value.authorId === 'string' && value.authorId ? [value.authorId] : []
  return [...new Set(raw.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).map((id) => id.trim()))]
}

export function noteContentType(value: unknown): NoteContentType {
  return value === 'liveblog' ? 'liveblog' : 'articulo'
}

export function normalizeLiveblog(raw: unknown): NoteLiveblog | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const value = raw as Partial<NoteLiveblog> & { entries?: unknown[]; palette?: Partial<LiveblogPalette> }
  const entries = Array.isArray(value.entries)
    ? value.entries
        .map((entry, index) => normalizeLiveblogEntry(entry, index))
        .filter((entry): entry is LiveblogEntry => Boolean(entry))
        .slice(0, LIVEBLOG_LIMITS.entries)
    : []
  return {
    kind: LIVEBLOG_KINDS.includes(value.kind as LiveblogKind) ? (value.kind as LiveblogKind) : 'general',
    status: LIVEBLOG_STATUSES.includes(value.status as LiveblogCoverageStatus) ? (value.status as LiveblogCoverageStatus) : 'live',
    startsAt: iso(value.startsAt),
    endsAt: iso(value.endsAt),
    location: text(value.location, 160),
    virtualUrl: validUrl(value.virtualUrl),
    homeTeam: text(value.homeTeam, 80),
    awayTeam: text(value.awayTeam, 80),
    palette: {
      accent: color(value.palette?.accent, LIVEBLOG_DEFAULT_PALETTE.accent),
      soft: color(value.palette?.soft, LIVEBLOG_DEFAULT_PALETTE.soft),
      text: color(value.palette?.text, LIVEBLOG_DEFAULT_PALETTE.text),
    },
    entries,
  }
}

export function normalizeLiveblogEntry(raw: unknown, index = 0): LiveblogEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Partial<LiveblogEntry> & { authorIds?: unknown; authorId?: unknown }
  const publishedAt = iso(value.publishedAt) || new Date().toISOString()
  const updatedAt = iso(value.updatedAt) || publishedAt
  const authorIds = normalizeAuthorIds(value)
  return {
    id: typeof value.id === 'string' && /^[\w-]{1,64}$/.test(value.id) ? value.id : `live-${index + 1}`,
    headline: typeof value.headline === 'string' ? value.headline.trim().slice(0, LIVEBLOG_LIMITS.headline) : '',
    body: isDoc(value.body) ? value.body : emptyDoc(),
    publishedAt,
    updatedAt,
    authorIds,
    authorId: authorIds[0] ?? '',
    status: LIVEBLOG_ENTRY_STATUSES.includes(value.status as LiveblogEntryStatus) ? (value.status as LiveblogEntryStatus) : 'draft',
    pinToTop: Boolean(value.pinToTop),
  }
}

export function withLiveblogDefaults<T extends Pick<Note, 'contentType' | 'liveblog'>>(note: T): T {
  return { ...note, contentType: noteContentType(note.contentType), liveblog: normalizeLiveblog(note.liveblog) } as T
}

export function liveblogEntries(note: Pick<Note, 'contentType' | 'liveblog'>): LiveblogEntry[] {
  if (noteContentType(note.contentType) !== 'liveblog') return []
  const liveblog = normalizeLiveblog(note.liveblog)
  return liveblog ? [...liveblog.entries].sort(compareLiveblogEntry) : []
}

export function publishedLiveblogEntries(note: Pick<Note, 'contentType' | 'liveblog'>): LiveblogEntry[] {
  return liveblogEntries(note).filter((entry) => entry.status === 'published')
}

function entryActivityMs(entry: Pick<LiveblogEntry, 'updatedAt' | 'publishedAt'>): number {
  return Math.max(Date.parse(entry.updatedAt || ''), Date.parse(entry.publishedAt || ''))
}

function compareLiveblogEntry(a: LiveblogEntry, b: LiveblogEntry): number {
  if (a.pinToTop !== b.pinToTop) return a.pinToTop ? -1 : 1
  return Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.id.localeCompare(b.id)
}

export function liveblogStatusLabel(status: LiveblogCoverageStatus): string {
  return (
    {
      scheduled: 'Programado',
      live: 'En vivo',
      paused: 'Pausado',
      finished: 'Finalizado',
      archived: 'Archivado',
    } as const
  )[status]
}

export function liveblogKindLabel(kind: LiveblogKind): string {
  return (
    {
      general: 'General',
      deportivo: 'Deportivo',
      evento_virtual: 'Evento virtual',
    } as const
  )[kind]
}

export function liveblogEntryStatusLabel(status: LiveblogEntryStatus): string {
  return (
    {
      draft: 'Borrador',
      published: 'Publicada',
      retracted: 'Retirada',
    } as const
  )[status]
}

export function liveblogKeyMoments(note: Pick<Note, 'contentType' | 'liveblog'>, limit = 4): LiveblogEntry[] {
  return publishedLiveblogEntries(note)
    .sort((a, b) => entryActivityMs(b) - entryActivityMs(a) || b.id.localeCompare(a.id))
    .slice(0, limit)
}

export function noteActivityAt(note: Pick<Note, 'contentType' | 'liveblog' | 'updatedAt' | 'date'>): string {
  const entryDate = liveblogKeyMoments(note, LIVEBLOG_LIMITS.entries)
    .map((entry) => entry.updatedAt || entry.publishedAt)
    .find((value) => typeof value === 'string' && value.length > 0)
  const timestamps = [note.updatedAt, entryDate, note.date].map((value) => Date.parse(value || '')).filter((value) => !Number.isNaN(value))
  return timestamps.length > 0 ? new Date(Math.max(...timestamps)).toISOString() : note.updatedAt || note.date
}

export function liveblogTime(isoText: string): string {
  const value = new Date(isoText)
  return Number.isNaN(value.getTime()) ? '—' : formatInSiteZone(value, { hour: '2-digit', minute: '2-digit', hour12: false })
}

export function liveblogDateTime(isoText: string): string {
  const value = new Date(isoText)
  return Number.isNaN(value.getTime()) ? '—' : formatInSiteZone(value, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
}

function dayKey(date: Date): string {
  return formatInSiteZone(date, { year: 'numeric', month: '2-digit', day: '2-digit' })
}

export function liveblogHumanDateLabel(isoText: string, nowMs = Date.now()): string {
  const value = new Date(isoText)
  if (Number.isNaN(value.getTime())) return '—'
  const diffMinutes = Math.floor((nowMs - value.getTime()) / 60_000)
  if (diffMinutes >= 0 && diffMinutes < 60) return diffMinutes <= 1 ? 'hace 1 min' : `hace ${diffMinutes} min`

  const now = new Date(nowMs)
  if (dayKey(value) === dayKey(now)) return 'Hoy'

  const yesterday = new Date(nowMs - 24 * 60 * 60 * 1000)
  if (dayKey(value) === dayKey(yesterday)) return 'Ayer'

  return formatInSiteZone(value, { day: 'numeric', month: 'long' })
}

export function liveblogHumanDateTime(isoText: string, nowMs = Date.now()): string {
  const value = new Date(isoText)
  if (Number.isNaN(value.getTime())) return '—'
  const diffMinutes = Math.floor((nowMs - value.getTime()) / 60_000)
  if (diffMinutes >= 0 && diffMinutes < 60) return diffMinutes <= 1 ? 'hace 1 min' : `hace ${diffMinutes} min`

  const now = new Date(nowMs)
  if (dayKey(value) === dayKey(now)) return liveblogTime(isoText)

  const yesterday = new Date(nowMs - 24 * 60 * 60 * 1000)
  if (dayKey(value) === dayKey(yesterday)) return `Ayer, ${liveblogTime(isoText)}`

  return liveblogDateTime(isoText)
}

export function liveblogEntryText(entry: Pick<LiveblogEntry, 'body'>): string {
  return plainText(entry.body)
}

export function liveblogEntryAuthorIds(entry: Pick<LiveblogEntry, 'authorIds' | 'authorId'>): string[] {
  return normalizeAuthorIds(entry)
}

export function liveblogByline(names: string[]): string {
  if (names.length === 0) return ''
  return `Por ${new Intl.ListFormat('es').format(names)}`
}

export function liveblogEntryAnchorId(entryId: string): string {
  return `live-${entryId}`
}
