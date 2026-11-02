import { mergeAttributes, Node } from '@tiptap/core'
import { ReactNodeViewRenderer } from '@tiptap/react'
import { RichImageNodeView } from './RichImageNodeView'

export const RICH_IMAGE_NODE = 'richImage'

export const RichImageNode = Node.create({
  name: RICH_IMAGE_NODE,
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return {
      src: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-rich-image-src') ?? '',
        renderHTML: (attrs) => ({ 'data-rich-image-src': String(attrs.src ?? '') }),
      },
      alt: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-rich-image-alt') ?? '',
        renderHTML: (attrs) => ({ 'data-rich-image-alt': String(attrs.alt ?? '') }),
      },
    }
  },
  parseHTML() {
    return [{ tag: 'div[data-rich-image-src]' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes)]
  },
  addNodeView() {
    return ReactNodeViewRenderer(RichImageNodeView)
  },
})
