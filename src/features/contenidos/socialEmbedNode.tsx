import { mergeAttributes, Node } from '@tiptap/core'
import { ReactNodeViewRenderer } from '@tiptap/react'
import { SocialEmbedNodeView } from './SocialEmbedNodeView'

export const SOCIAL_EMBED_NODE = 'socialEmbed'

export const SocialEmbedNode = Node.create({
  name: SOCIAL_EMBED_NODE,
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      provider: {
        default: 'x',
        parseHTML: (el) => el.getAttribute('data-social-provider') ?? 'x',
        renderHTML: (attrs) => ({ 'data-social-provider': String(attrs.provider ?? 'x') }),
      },
      url: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-social-url') ?? '',
        renderHTML: (attrs) => ({ 'data-social-url': String(attrs.url ?? '') }),
      },
      embedUrl: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-social-embed-url') ?? '',
        renderHTML: (attrs) => ({ 'data-social-embed-url': String(attrs.embedUrl ?? '') }),
      },
    }
  },
  parseHTML() {
    return [{ tag: 'div[data-social-provider]' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes)]
  },
  addNodeView() {
    return ReactNodeViewRenderer(SocialEmbedNodeView)
  },
})
