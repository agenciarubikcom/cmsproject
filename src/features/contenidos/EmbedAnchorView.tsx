// Cómo se ve en el editor la marca de un bloque insertado en el cursor (ver embedNode.ts).
import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react'
import { LayoutList } from 'lucide-react'
import { useContext } from 'react'
import { EmbedLabelsContext } from './embedLabelsContext'

export function EmbedAnchorView({ node, selected }: ReactNodeViewProps) {
  const { labels, onOpen } = useContext(EmbedLabelsContext)
  const id = typeof node.attrs.id === 'string' ? node.attrs.id : ''
  const label = labels.get(id)
  return (
    <NodeViewWrapper
      as="div"
      data-drag-handle
      contentEditable={false}
      data-testid={`anchor-${id}`}
      className={`not-prose my-3 flex cursor-grab items-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm select-none ${
        label ? 'border-primary/50 bg-primary-soft text-primary' : 'border-warning bg-warning-soft text-warning-ink'
      } ${selected ? 'ring-2 ring-primary' : ''}`}
    >
      <LayoutList className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 truncate">
        <strong className="font-semibold">{label ? label.title : 'Bloque no encontrado'}</strong>
        <span className="ml-1.5 text-xs opacity-80">{label ? label.detail : 'Se quitó de la lista de bloques. Podés borrar esta marca.'}</span>
      </span>
      {label && onOpen && (
        <button type="button" onClick={() => onOpen(id)} className="ml-auto shrink-0 rounded px-2 py-0.5 text-xs font-semibold hover:bg-white/70" data-testid={`anchor-open-${id}`}>
          Configurar
        </button>
      )}
    </NodeViewWrapper>
  )
}
