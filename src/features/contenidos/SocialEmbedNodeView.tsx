import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react'
import { RichSocialEmbed } from './RichSocialEmbed'
import type { SocialEmbedProvider } from './socialEmbeds'

export function SocialEmbedNodeView({ node, selected }: NodeViewProps) {
  const provider = (typeof node.attrs.provider === 'string' ? node.attrs.provider : 'x') as SocialEmbedProvider
  const url = typeof node.attrs.url === 'string' ? node.attrs.url : ''
  const embedUrl = typeof node.attrs.embedUrl === 'string' ? node.attrs.embedUrl : undefined
  return (
    <NodeViewWrapper className={`my-4 overflow-hidden rounded-lg ${selected ? 'ring-2 ring-primary ring-offset-2 ring-offset-white' : ''}`} data-drag-handle contentEditable={false}>
      <RichSocialEmbed provider={provider} url={url} embedUrl={embedUrl} editor />
    </NodeViewWrapper>
  )
}
