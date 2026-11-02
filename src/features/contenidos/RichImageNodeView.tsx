import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react'
import { RichMediaImage } from './RichMediaImage'

export function RichImageNodeView({ node, selected }: NodeViewProps) {
  const src = typeof node.attrs.src === 'string' ? node.attrs.src : ''
  const alt = typeof node.attrs.alt === 'string' ? node.attrs.alt : ''
  return (
    <NodeViewWrapper className={`my-4 overflow-hidden rounded-lg ${selected ? 'ring-2 ring-primary ring-offset-2 ring-offset-white' : ''}`} data-drag-handle contentEditable={false}>
      <RichMediaImage src={src} alt={alt} editor />
    </NodeViewWrapper>
  )
}
