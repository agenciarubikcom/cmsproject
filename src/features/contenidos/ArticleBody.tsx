// Cuerpo de una nota tal como lo ve el lector: el texto (RichTextView) con sus bloques insertados
// después de un párrafo o donde está su marca (ADR 0009). Lo usa el elemento Cuerpo de las plantillas.
import type { ReactNode } from 'react'
import { effectivePosition, liveblogEmbedId, normalizeEmbeds } from './embeds'
import { LiveblogEmbedView } from './LiveblogEmbedView'
import { NoteEmbedView } from './NoteEmbedView'
import { RichTextView } from './RichTextView'
import type { Note } from './types'

export function ArticleBody({ note, notes }: { note: Note; notes: Note[] }) {
  const slots = new Map<number, ReactNode[]>()
  const embeds = normalizeEmbeds(note.embeds)
  const liveblogAnchor = liveblogEmbedId(note)
  const inText = new Map(embeds.filter((e) => e.placement === 'texto').map((e) => [e.id, e]))
  const renderEmbed = (id: string) => {
    const embed = inText.get(id)
    return embed ? <NoteEmbedView key={id} embed={embed} note={note} notes={notes} /> : null
  }
  for (const embed of embeds) {
    if (embed.placement === 'texto') continue
    const at = effectivePosition(embed, note.body)
    slots.set(at, [...(slots.get(at) ?? []), <NoteEmbedView key={embed.id} embed={embed} note={note} notes={notes} />])
  }
  if (note.contentType === 'liveblog' && !liveblogAnchor) {
    const end = Math.max(0, (note.body.content ?? []).filter((node) => node.type === 'paragraph').length)
    slots.set(end, [...(slots.get(end) ?? []), <LiveblogEmbedView key="liveblog-fallback" note={note} />])
  }
  return (
    <RichTextView
      doc={note.body}
      className="rich-text-article"
      slots={new Map([...slots].map(([k, v]) => [k, <>{v}</>]))}
      renderEmbed={renderEmbed}
    />
  )
}
