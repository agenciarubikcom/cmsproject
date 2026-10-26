// Marca de un bloque insertado en el cursor (ADR 0009, “Insertar en el texto”). En el cuerpo solo se
// guarda { type: 'noteEmbed', attrs: { id } }: la configuración del bloque vive en `Note.embeds`.
// En el editor se ve como un recuadro que se puede seleccionar, mover (arrastrar) o borrar.
import { mergeAttributes, Node } from '@tiptap/core'
import { ReactNodeViewRenderer } from '@tiptap/react'
import { EmbedAnchorView } from './EmbedAnchorView'
import { EMBED_NODE } from './embeds'

export const NoteEmbedNode = Node.create({
  name: EMBED_NODE,
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      id: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-note-embed') ?? '',
        renderHTML: (attrs) => ({ 'data-note-embed': String(attrs.id ?? '') }),
      },
    }
  },
  parseHTML() {
    return [{ tag: 'div[data-note-embed]' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes)]
  },
  addNodeView() {
    return ReactNodeViewRenderer(EmbedAnchorView)
  },
})
