import { Placeholder } from '@tiptap/extensions'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import {
  Bold,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  LayoutList,
  Link2,
  List,
  ListOrdered,
  PlaySquare,
  Minus,
  Pilcrow,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  Unlink,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { Button } from '../../components/ui/Button'
import { MediaPicker } from '../archivos/MediaPicker'
import type { MediaAccept, MediaAsset } from '../archivos/types'
import { mediaRef } from '../../lib/mediaRef'
import { EMBED_NODE } from './embeds'
import { EmbedLabelsContext, type EmbedLabels } from './embedLabelsContext'
import { NoteEmbedNode } from './embedNode'
import { normalizeLink } from './links'
import { RichImageNode, RICH_IMAGE_NODE } from './richImageNode'
import { SocialEmbedNode, SOCIAL_EMBED_NODE } from './socialEmbedNode'
import { parseSocialEmbed, socialEmbedLabel } from './socialEmbeds'
import type { RichTextDoc } from './types'

/** Acciones del editor que se usan desde afuera (panel de bloques insertados). */
export interface RichTextApi {
  /** Pone la marca del bloque `id` en el cursor (si ya estaba en otro lugar, la mueve). */
  placeAnchor: (id: string) => void
}

/** Insertar bloques en el cursor (opcional: sin esto, el botón no aparece). */
export interface EmbedInsertOptions {
  types: Array<{ value: string; label: string }>
  /** Crea el bloque y devuelve su id (o null si no se puede, p. ej. por el máximo). */
  create: (type: string) => string | null
  disabledReason?: string
  labels: EmbedLabels
  onOpen?: (id: string) => void
}

interface RichTextEditorProps {
  id: string
  value: RichTextDoc
  onChange: (doc: RichTextDoc) => void
  invalid?: boolean
  describedBy?: string
  embeds?: EmbedInsertOptions
  apiRef?: RefObject<RichTextApi | null>
  /** Solo lectura (sin permiso para editar la nota, ADR 0017). */
  readOnly?: boolean
}

const IMAGE_ACCEPT: MediaAccept = { kinds: ['image'], formats: ['jpeg', 'png', 'webp', 'gif', 'svg'] }

function EmbedForm({ options, onInsert, onDone }: { options: EmbedInsertOptions; onInsert: (type: string) => void; onDone: () => void }) {
  const [type, setType] = useState(options.types[0]?.value ?? '')
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line-soft bg-canvas px-2 py-2" role="group" aria-label="Insertar bloque en el cursor">
      <select
        value={type}
        onChange={(e) => setType(e.target.value)}
        aria-label="Tipo de bloque"
        data-testid="body-embed-type"
        className="h-8 rounded-md border-0 px-2 text-sm text-ink ring-1 ring-line ring-inset focus:ring-2 focus:ring-primary focus:outline-none"
      >
        {options.types.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </select>
      <Button size="sm" variant="primary" onClick={() => onInsert(type)} disabled={Boolean(options.disabledReason)} data-testid="body-embed-confirm">
        Insertar donde está el cursor
      </Button>
      <Button size="sm" onClick={onDone}>
        Cancelar
      </Button>
      <span className="text-xs text-ink-secondary">{options.disabledReason ?? 'Se configura en “Bloques insertados en la nota”, debajo del texto.'}</span>
    </div>
  )
}

function ToolButton({ icon: Icon, label, active, disabled, onClick }: { icon: LucideIcon; label: string; active?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      // Evita que el botón le quite el foco (y la selección) al editor.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`inline-flex size-8 items-center justify-center rounded-md transition-colors focus-visible:shadow-[var(--focus-ring)] focus-visible:outline-none disabled:opacity-40 ${
        active ? 'bg-primary-soft text-primary' : 'text-ink-2 hover:bg-hover hover:text-ink'
      }`}
    >
      <Icon className="size-4" aria-hidden />
    </button>
  )
}

function SocialEmbedForm({ onSubmit, onDone }: { onSubmit: (value: string) => boolean; onDone: () => void }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const parsed = parseSocialEmbed(value)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (!onSubmit(value)) {
      setError('Pegá una URL o iframe de YouTube, Instagram, TikTok o X.')
      return
    }
    setError(null)
  }
  return (
    <form onSubmit={submit} className="flex flex-wrap items-start gap-2 border-b border-line-soft bg-canvas px-2 py-2" aria-label="Embed social">
      <div className="min-w-72 flex-1">
        <textarea
          autoFocus
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            if (error) setError(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              onDone()
            }
          }}
          placeholder="Pegá la URL o el iframe del post/video"
          aria-label="URL o iframe del embed social"
          aria-invalid={Boolean(error)}
          className="block min-h-24 w-full rounded-md border-0 px-2 py-2 text-sm text-ink ring-1 ring-line ring-inset focus:ring-2 focus:ring-primary focus:outline-none aria-[invalid=true]:ring-danger"
        />
        {error ? <p className="mt-1 text-xs text-danger-ink">{error}</p> : parsed ? <p className="mt-1 text-xs text-ink-secondary">Se va a insertar como bloque de {socialEmbedLabel(parsed.provider)}.</p> : null}
      </div>
      <Button size="sm" variant="primary" type="submit">
        Insertar embed
      </Button>
      <Button size="sm" onClick={onDone}>
        Cancelar
      </Button>
    </form>
  )
}

function LinkForm({ editor, onDone }: { editor: Editor; onDone: () => void }) {
  const current = (editor.getAttributes('link').href as string | undefined) ?? ''
  const [url, setUrl] = useState(current)
  const [error, setError] = useState<string | null>(null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const href = normalizeLink(url)
    if (!href) {
      setError('Ingresá una dirección web válida (https://…).')
      return
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
    onDone()
  }
  return (
    <form onSubmit={submit} className="flex flex-wrap items-start gap-2 border-b border-line-soft bg-canvas px-2 py-2" aria-label="Enlace">
      <div className="min-w-56 flex-1">
        <input
          autoFocus
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              onDone()
              editor.commands.focus()
            }
          }}
          placeholder="https://ejemplo.com/nota"
          aria-label="Dirección del enlace"
          aria-invalid={Boolean(error)}
          className="block h-8 w-full rounded-md border-0 px-2 text-sm text-ink ring-1 ring-line ring-inset focus:ring-2 focus:ring-primary focus:outline-none aria-[invalid=true]:ring-danger"
        />
        {error && <p className="mt-1 text-xs text-danger-ink">{error}</p>}
      </div>
      <Button size="sm" variant="primary" type="submit">
        Aplicar enlace
      </Button>
      <Button size="sm" onClick={onDone}>
        Cancelar
      </Button>
    </form>
  )
}

/** Cuerpo de la noticia con TipTap. El valor se guarda como JSON (ver RichTextDoc). */
export function RichTextEditor({ id, value, onChange, invalid, describedBy, embeds, apiRef, readOnly = false }: RichTextEditorProps) {
  const [linkOpen, setLinkOpen] = useState(false)
  const [embedOpen, setEmbedOpen] = useState(false)
  const [socialOpen, setSocialOpen] = useState(false)
  const [imageOpen, setImageOpen] = useState(false)
  // Último documento emitido: si `value` cambia desde afuera (p. ej. el panel quita una marca), se carga.
  const lastEmitted = useRef<RichTextDoc>(value)
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false,
        codeBlock: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: 'https', protocols: ['http', 'https', 'mailto'] },
      }),
      Placeholder.configure({ placeholder: 'Escribí el cuerpo de la noticia…' }),
      NoteEmbedNode,
      RichImageNode,
      SocialEmbedNode,
    ],
    content: value,
    editable: !readOnly,
    editorProps: {
      attributes: {
        id,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': 'Cuerpo',
        ...(describedBy ? { 'aria-describedby': describedBy } : {}),
        class: 'rich-text rich-text-editor min-h-72 px-4 py-3 focus:outline-none',
        'data-testid': 'body-editor',
      },
      handlePaste: (view, event) => {
        if (readOnly) return false
        const raw = event.clipboardData?.getData('text/html') || event.clipboardData?.getData('text/plain') || ''
        const parsed = parseSocialEmbed(raw)
        if (!parsed) return false
        const type = view.state.schema.nodes[SOCIAL_EMBED_NODE]
        if (!type) return false
        event.preventDefault()
        const node = type.create({ provider: parsed.provider, url: parsed.url, embedUrl: parsed.embedUrl ?? '' })
        view.dispatch(view.state.tr.replaceSelectionWith(node).scrollIntoView())
        return true
      },
    },
    onUpdate: ({ editor: e }) => {
      const doc = e.getJSON() as RichTextDoc
      lastEmitted.current = doc
      onChange(doc)
    },
  })

  useEffect(() => {
    if (editor && editor.isEditable === readOnly) editor.setEditable(!readOnly, false)
  }, [editor, readOnly])

  useEffect(() => {
    if (!editor || value === lastEmitted.current) return
    lastEmitted.current = value
    editor.commands.setContent(value, { emitUpdate: false })
  }, [editor, value])

  // Mueve (o pone) la marca de un bloque al cursor: borra las que tenga y la inserta en la selección.
  const placeAnchor = (blockId: string) => {
    if (!editor) return
    const { state } = editor
    const ranges: Array<[number, number]> = []
    state.doc.descendants((node, pos) => {
      if (node.type.name === EMBED_NODE && node.attrs.id === blockId) ranges.push([pos, pos + node.nodeSize])
    })
    const tr = state.tr
    for (const [from, to] of ranges.reverse()) tr.delete(from, to)
    // Nunca parte un párrafo: va después del bloque de texto donde está el cursor (antes, si el cursor
    // está al principio; en su lugar, si el párrafo está vacío).
    const node = state.schema.nodes[EMBED_NODE].create({ id: blockId })
    const sel = tr.selection
    const { $from } = sel
    const isNodeSel = 'node' in sel && sel.node
    if (isNodeSel) {
      tr.insert(sel.to, node)
    } else if ($from.parent.isTextblock && $from.depth > 0) {
      const d = $from.depth
      if ($from.parent.content.size === 0) tr.replaceWith($from.before(d), $from.after(d), node)
      else if ($from.parentOffset === 0) tr.insert($from.before(d), node)
      else tr.insert($from.after(d), node)
    } else {
      tr.insert(tr.doc.content.size, node)
    }
    editor.view.dispatch(tr.scrollIntoView())
    editor.commands.focus()
  }

  useEffect(() => {
    if (!apiRef) return
    apiRef.current = { placeAnchor }
    return () => {
      apiRef.current = null
    }
  })

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            paragraph: e.isActive('paragraph'),
            h2: e.isActive('heading', { level: 2 }),
            h3: e.isActive('heading', { level: 3 }),
            bold: e.isActive('bold'),
            italic: e.isActive('italic'),
            underline: e.isActive('underline'),
            strike: e.isActive('strike'),
            link: e.isActive('link'),
            bullet: e.isActive('bulletList'),
            ordered: e.isActive('orderedList'),
            quote: e.isActive('blockquote'),
            canUndo: e.can().undo(),
            canRedo: e.can().redo(),
          }
        : null,
  })

  if (!editor || !state) return <div className="min-h-80 rounded-md ring-1 ring-line ring-inset" aria-busy="true" />
  const chain = () => editor.chain().focus()
  const insertImage = (asset: MediaAsset) => {
    editor.chain().focus().insertContent({ type: RICH_IMAGE_NODE, attrs: { src: mediaRef(asset.id), alt: asset.alt || '' } }).run()
    setImageOpen(false)
  }
  const insertSocial = (raw: string) => {
    const parsed = parseSocialEmbed(raw)
    if (!parsed) return false
    editor.chain().focus().insertContent({ type: SOCIAL_EMBED_NODE, attrs: { provider: parsed.provider, url: parsed.url, embedUrl: parsed.embedUrl ?? '' } }).run()
    setSocialOpen(false)
    return true
  }

  return (
    <div className={`overflow-hidden rounded-md bg-white ring-1 ring-inset focus-within:ring-2 focus-within:ring-primary ${invalid ? 'ring-danger' : 'ring-line'}`}>
      <div role="toolbar" aria-label="Formato del cuerpo" aria-controls={id} className="flex flex-wrap items-center gap-0.5 border-b border-line-soft bg-white px-1.5 py-1">
        <ToolButton icon={Pilcrow} label="Párrafo" active={state.paragraph} onClick={() => chain().setParagraph().run()} />
        <ToolButton icon={Heading2} label="Subtítulo" active={state.h2} onClick={() => chain().toggleHeading({ level: 2 }).run()} />
        <ToolButton icon={Heading3} label="Subtítulo menor" active={state.h3} onClick={() => chain().toggleHeading({ level: 3 }).run()} />
        <span className="mx-1 h-5 w-px bg-line-soft" aria-hidden />
        <ToolButton icon={Bold} label="Negrita (Ctrl+B)" active={state.bold} onClick={() => chain().toggleBold().run()} />
        <ToolButton icon={Italic} label="Cursiva (Ctrl+I)" active={state.italic} onClick={() => chain().toggleItalic().run()} />
        <ToolButton icon={Underline} label="Subrayado (Ctrl+U)" active={state.underline} onClick={() => chain().toggleUnderline().run()} />
        <ToolButton icon={Strikethrough} label="Tachado" active={state.strike} onClick={() => chain().toggleStrike().run()} />
        <ToolButton icon={Link2} label="Enlace" active={state.link || linkOpen} onClick={() => setLinkOpen((o) => !o)} />
        <ToolButton icon={Unlink} label="Quitar enlace" disabled={!state.link} onClick={() => chain().extendMarkRange('link').unsetLink().run()} />
        <span className="mx-1 h-5 w-px bg-line-soft" aria-hidden />
        <ToolButton icon={List} label="Lista con viñetas" active={state.bullet} onClick={() => chain().toggleBulletList().run()} />
        <ToolButton icon={ListOrdered} label="Lista numerada" active={state.ordered} onClick={() => chain().toggleOrderedList().run()} />
        <ToolButton icon={Quote} label="Cita" active={state.quote} onClick={() => chain().toggleBlockquote().run()} />
        <ToolButton icon={Minus} label="Separador" onClick={() => chain().setHorizontalRule().run()} />
        <ToolButton icon={ImagePlus} label="Insertar imagen" active={imageOpen} onClick={() => setImageOpen(true)} />
        <ToolButton icon={PlaySquare} label="Pegar embed de redes" active={socialOpen} onClick={() => setSocialOpen((o) => !o)} />
        {embeds && <ToolButton icon={LayoutList} label="Insertar bloque en el cursor" active={embedOpen} onClick={() => setEmbedOpen((o) => !o)} />}
        <span className="mx-1 h-5 w-px bg-line-soft" aria-hidden />
        <ToolButton icon={Undo2} label="Deshacer (Ctrl+Z)" disabled={!state.canUndo} onClick={() => chain().undo().run()} />
        <ToolButton icon={Redo2} label="Rehacer (Ctrl+Y)" disabled={!state.canRedo} onClick={() => chain().redo().run()} />
      </div>
      {linkOpen && <LinkForm editor={editor} onDone={() => setLinkOpen(false)} />}
      {socialOpen && <SocialEmbedForm onSubmit={insertSocial} onDone={() => setSocialOpen(false)} />}
      {embeds && embedOpen && (
        <EmbedForm
          options={embeds}
          onDone={() => setEmbedOpen(false)}
          onInsert={(type) => {
            const blockId = embeds.create(type)
            if (!blockId) return
            placeAnchor(blockId)
            setEmbedOpen(false)
          }}
        />
      )}
      <EmbedLabelsContext.Provider value={{ labels: embeds?.labels ?? new Map(), onOpen: embeds?.onOpen }}>
        <EditorContent editor={editor} />
      </EmbedLabelsContext.Provider>
      <MediaPicker open={imageOpen} onClose={() => setImageOpen(false)} onPick={insertImage} accept={IMAGE_ACCEPT} title="Insertar imagen en el cuerpo" />
    </div>
  )
}
