// Bloques insertados en el cuerpo de una nota (ADR 0009). Funciones puras: tipos disponibles,
// valores predeterminados, normalización, posición respecto de los párrafos y resultado con el motor
// de selección. El texto editorial (body) nunca se modifica.
import { CONTEXT_VALUE, defaultSelection, normalizeSelection, selectNotes, type SelectionConfig, type SelectionResult } from './selection'
import type { Note, NoteEmbed, NoteEmbedPlacement, NoteEmbedType, RichTextDoc, RichTextNode } from './types'

export const MAX_EMBEDS = 8

/** Tipo del nodo que marca en el cuerpo dónde va un bloque insertado en el cursor (attrs.id). */
export const EMBED_NODE = 'noteEmbed'

/**
 * Tipos disponibles. Encuestas, trivias, galerías y video no se ofrecen: el CMS todavía no tiene esos
 * contenidos. Todos los tipos de noticias usan el mismo motor; solo cambian los valores iniciales.
 */
export const EMBED_TYPES: Record<NoteEmbedType, { label: string; title: string; help: string; selection: () => SelectionConfig }> = {
  relacionadas: {
    label: 'Noticias relacionadas',
    title: 'Noticias relacionadas',
    help: 'Comparten al menos un tag con esta nota.',
    selection: () => ({ ...defaultSelection('automatico', 3), include: { authors: [], sections: [], tags: [CONTEXT_VALUE] } }),
  },
  seccion: {
    label: 'Últimas de la misma sección',
    title: 'Más de la sección',
    help: 'Las más recientes de la sección de esta nota.',
    selection: () => ({ ...defaultSelection('automatico', 4), include: { authors: [], sections: [CONTEXT_VALUE], tags: [] } }),
  },
  autor: {
    label: 'Otras del mismo autor',
    title: 'Más del autor',
    help: 'Las más recientes del autor de esta nota.',
    selection: () => ({ ...defaultSelection('automatico', 3), include: { authors: [CONTEXT_VALUE], sections: [], tags: [] } }),
  },
  tags: {
    label: 'Noticias con tags elegidos',
    title: 'Te puede interesar',
    help: 'Elegí los tags (alguno o todos).',
    selection: () => defaultSelection('automatico', 4),
  },
  banner: {
    label: 'Banner',
    title: 'Publicidad',
    help: 'Una posición del módulo Banners. El código no se ejecuta en el panel.',
    selection: () => defaultSelection('automatico', 1),
  },
  liveblog: {
    label: 'Liveblog',
    title: 'Cobertura en vivo',
    help: 'Timeline de actualizaciones de esta nota, con colores propios y orden cronológico.',
    selection: () => defaultSelection('automatico', 1),
  },
}

export function createEmbed(type: NoteEmbedType, id: string, afterParagraph = 1, placement: NoteEmbedPlacement = 'parrafo'): NoteEmbed {
  return { id, type, title: EMBED_TYPES[type].title, placement, afterParagraph, selection: EMBED_TYPES[type].selection(), pinned: [], positionId: '' }
}

export function liveblogEmbedId(note: Pick<Note, 'embeds'>): string | null {
  return normalizeEmbeds(note.embeds).find((embed) => embed.type === 'liveblog')?.id ?? null
}

/** Bloques guardados normalizados: tipos válidos, ids únicos (sin duplicados al reabrir) y valores completos. */
export function normalizeEmbeds(raw: unknown): NoteEmbed[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: NoteEmbed[] = []
  for (const [i, item] of raw.entries()) {
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    const type = (Object.keys(EMBED_TYPES) as NoteEmbedType[]).includes(r.type as NoteEmbedType) ? (r.type as NoteEmbedType) : null
    if (!type) continue
    let id = typeof r.id === 'string' && /^[\w-]{1,64}$/.test(r.id) ? r.id : `emb-${i + 1}`
    if (seen.has(id)) id = `${id}-${i + 1}`
    seen.add(id)
    out.push({
      id,
      type,
      title: typeof r.title === 'string' ? r.title.slice(0, 80) : EMBED_TYPES[type].title,
      placement: r.placement === 'texto' ? 'texto' : 'parrafo',
      afterParagraph: typeof r.afterParagraph === 'number' && Number.isFinite(r.afterParagraph) ? Math.max(0, Math.min(999, Math.round(r.afterParagraph))) : 1,
      selection: normalizeSelection(r.selection, EMBED_TYPES[type].selection()),
      pinned: Array.isArray(r.pinned) ? [...new Set(r.pinned.filter((x): x is string => typeof x === 'string'))].slice(0, 20) : [],
      positionId: typeof r.positionId === 'string' ? r.positionId : '',
    })
    if (out.length >= MAX_EMBEDS) break
  }
  return out
}

/** Párrafos del primer nivel del cuerpo (lo que cuenta “después del párrafo N”). */
export function topParagraphs(doc: RichTextDoc): RichTextNode[] {
  return (doc.content ?? []).filter((n) => n.type === 'paragraph')
}

function textOf(node: RichTextNode): string {
  return node.text ?? (node.content ?? []).map(textOf).join('')
}

/** Primeras palabras de cada párrafo (para elegir dónde insertar). */
export function paragraphExcerpts(doc: RichTextDoc, max = 48): string[] {
  return topParagraphs(doc).map((p) => {
    const t = textOf(p).trim()
    return t.length > max ? `${t.slice(0, max)}…` : t || '(párrafo vacío)'
  })
}

/** Ids de las marcas de bloques en el cuerpo, en orden de aparición (incluye repetidas). */
export function anchorIds(doc: RichTextDoc): string[] {
  const out: string[] = []
  const walk = (nodes: RichTextNode[] | undefined) => {
    for (const n of nodes ?? []) {
      if (n.type === EMBED_NODE) {
        const id = n.attrs?.id
        if (typeof id === 'string') out.push(id)
      } else walk(n.content)
    }
  }
  walk(doc.content)
  return out
}

/** El cuerpo sin las marcas de un bloque (al quitarlo o pasarlo a “después del párrafo”). */
export function removeAnchors(doc: RichTextDoc, id: string): RichTextDoc {
  const clean = (nodes: RichTextNode[] | undefined): RichTextNode[] | undefined =>
    nodes?.filter((n) => !(n.type === EMBED_NODE && n.attrs?.id === id)).map((n) => (n.content ? { ...n, content: clean(n.content) } : n))
  const content = clean(doc.content) ?? []
  // Un documento vacío sigue teniendo un párrafo (como lo deja el editor).
  return { ...doc, content: content.length ? content : [{ type: 'paragraph' }] }
}

/** Posición efectiva: si la nota tiene menos párrafos, el bloque va al final. */
export function effectivePosition(embed: NoteEmbed, doc: RichTextDoc): number {
  return Math.min(embed.afterParagraph, topParagraphs(doc).length)
}

/** Noticias de un bloque en el contexto de la nota (su sección, autor y tags; nunca la propia nota). */
export function embedResult(embed: NoteEmbed, note: Note, notes: Note[], now?: number): SelectionResult {
  return selectNotes(notes, embed.selection, {
    pinned: embed.pinned,
    context: { categoryId: note.categoryId, author: note.authorId, tagIds: note.tagIds, excludeNoteIds: [note.id] },
    now,
    liveOnlyPinned: true,
  })
}
