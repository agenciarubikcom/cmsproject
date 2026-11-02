import { Fragment, type ReactNode } from 'react'
import { RichMediaImage } from './RichMediaImage'
import { RichSocialEmbed } from './RichSocialEmbed'
import { safeHref } from './links'
import type { SocialEmbedProvider } from './socialEmbeds'
import type { RichTextDoc, RichTextMark, RichTextNode } from './types'

function withMarks(text: ReactNode, marks: RichTextMark[] = []): ReactNode {
  return marks.reduce<ReactNode>((acc, mark) => {
    switch (mark.type) {
      case 'bold':
        return <strong>{acc}</strong>
      case 'italic':
        return <em>{acc}</em>
      case 'underline':
        return <u>{acc}</u>
      case 'strike':
        return <s>{acc}</s>
      case 'code':
        return <code>{acc}</code>
      case 'link': {
        const href = safeHref(mark.attrs?.href)
        return href ? (
          <a href={href} target="_blank" rel="noopener noreferrer nofollow">
            {acc}
          </a>
        ) : (
          acc
        )
      }
      default:
        return acc
    }
  }, text)
}

/** Datos del render: cómo dibujar las marcas de bloques y cuáles ya se dibujaron (una vez cada una). */
interface RenderCtx {
  renderEmbed?: (id: string) => ReactNode
  drawn: Set<string>
}

function renderNodes(nodes: RichTextNode[] | undefined, ctx: RenderCtx): ReactNode {
  return (nodes ?? []).map((node, i) => <Fragment key={i}>{renderNode(node, ctx)}</Fragment>)
}

function renderNode(node: RichTextNode, ctx: RenderCtx): ReactNode {
  switch (node.type) {
    case 'noteEmbed': {
      // Marca de un bloque insertado en el cursor (ADR 0009): se dibuja el bloque, nunca HTML guardado.
      const id = typeof node.attrs?.id === 'string' ? node.attrs.id : ''
      if (!id || !ctx.renderEmbed || ctx.drawn.has(id)) return null
      ctx.drawn.add(id)
      return ctx.renderEmbed(id)
    }
    case 'richImage':
      return <RichMediaImage src={typeof node.attrs?.src === 'string' ? node.attrs.src : ''} alt={typeof node.attrs?.alt === 'string' ? node.attrs.alt : ''} />
    case 'socialEmbed':
      return (
        <RichSocialEmbed
          provider={(typeof node.attrs?.provider === 'string' ? node.attrs.provider : 'x') as SocialEmbedProvider}
          url={typeof node.attrs?.url === 'string' ? node.attrs.url : ''}
          embedUrl={typeof node.attrs?.embedUrl === 'string' ? node.attrs.embedUrl : undefined}
        />
      )
    case 'text':
      return withMarks(node.text ?? '', node.marks)
    case 'paragraph':
      return <p>{renderNodes(node.content, ctx)}</p>
    case 'heading': {
      const level = Number(node.attrs?.level)
      return level === 3 ? <h3>{renderNodes(node.content, ctx)}</h3> : level >= 4 ? <h4>{renderNodes(node.content, ctx)}</h4> : <h2>{renderNodes(node.content, ctx)}</h2>
    }
    case 'bulletList':
      return <ul>{renderNodes(node.content, ctx)}</ul>
    case 'orderedList':
      return <ol start={typeof node.attrs?.start === 'number' ? node.attrs.start : undefined}>{renderNodes(node.content, ctx)}</ol>
    case 'listItem':
      return <li>{renderNodes(node.content, ctx)}</li>
    case 'blockquote':
      return <blockquote>{renderNodes(node.content, ctx)}</blockquote>
    case 'codeBlock':
      return (
        <pre>
          <code>{renderNodes(node.content, ctx)}</code>
        </pre>
      )
    case 'hardBreak':
      return <br />
    case 'horizontalRule':
      return <hr />
    default:
      // Nodo desconocido: se muestra su contenido sin formato en lugar de perderlo.
      return renderNodes(node.content, ctx)
  }
}

/**
 * Muestra el cuerpo guardado (JSON de TipTap) como elementos de React, sin HTML crudo ni cargar
 * el editor. Lo usan la vista previa y, más adelante, el sitio público.
 */
export function RichTextView({ doc, className = '', slots, renderEmbed }: { doc: RichTextDoc; className?: string; slots?: Map<number, ReactNode>; renderEmbed?: (id: string) => ReactNode }) {
  const ctx: RenderCtx = { renderEmbed, drawn: new Set() }
  if (!slots || slots.size === 0) return <div className={`rich-text ${className}`}>{renderNodes(doc.content, ctx)}</div>
  // Bloques insertados (ADR 0009): slots.get(N) se dibuja después del párrafo N de primer nivel
  // (0 = antes del primero). El documento no se modifica.
  const out: ReactNode[] = [<Fragment key="slot-0">{slots.get(0)}</Fragment>]
  let paragraphs = 0
  ;(doc.content ?? []).forEach((node, i) => {
    out.push(<Fragment key={i}>{renderNode(node, ctx)}</Fragment>)
    if (node.type === 'paragraph') {
      paragraphs++
      out.push(<Fragment key={`slot-${paragraphs}`}>{slots.get(paragraphs)}</Fragment>)
    }
  })
  return <div className={`rich-text ${className}`}>{out}</div>
}
