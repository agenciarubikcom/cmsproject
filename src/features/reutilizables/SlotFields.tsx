// Campos del contenido de una posición que no es una noticia (ADR 0019): imagen, video de YouTube o
// HTML. El HTML se edita como texto y nunca se ejecuta en el panel; la prueba aislada (iframe sandbox,
// como en Banners) se activa a mano y se detiene al cambiar el código.
import { FlaskConical, Square } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Checkbox, Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { ImageInput } from '../../components/ui/ImageInput'
import { Notice } from '../../components/ui/Notice'
import type { ImageRules } from '../../lib/imageSafety'
import { SandboxFrame } from '../banners/runtime/SandboxFrame'
import { parseYouTube } from '../contenidos/promo'
import { linkError, type LinkContext } from '../portada/blockDesign'
import type { BlockLink } from '../portada/types'
import { emptySlotHtml, emptySlotImage, emptySlotVideo, SLOT_LIMITS } from './grid'
import type { ModuleSlot } from './types'

const IMAGE_RULES: ImageRules = { formats: ['png', 'jpeg', 'webp', 'gif', 'svg'], maxBytes: 2_000_000 }

interface Props {
  slot: ModuleSlot
  onChange: (patch: Partial<ModuleSlot>) => void
  doc: LinkContext
  /** Permiso `modulos.codigo`: sin él, el HTML se ve pero no se cambia. */
  canCode: boolean
}

export function SlotContentFields({ slot, onChange, doc, canCode }: Props) {
  const kind = slot.kind ?? 'noticia'
  if (kind === 'imagen') return <ImageFields slot={slot} onChange={onChange} doc={doc} />
  if (kind === 'video') return <VideoFields key={slot.id} slot={slot} onChange={onChange} />
  if (kind === 'html') return <HtmlFields key={slot.id} slot={slot} onChange={onChange} canCode={canCode} />
  return null
}

function ImageFields({ slot, onChange, doc }: Omit<Props, 'canCode'>) {
  const image = slot.image ?? emptySlotImage()
  const set = (patch: Partial<typeof image>) => onChange({ image: { ...image, ...patch } })
  const setLink = (patch: Partial<BlockLink>) => set({ link: { ...image.link, ...patch } })
  const linkProblem = image.link.kind === 'ninguno' ? null : linkError(image.link, doc)
  const pages = doc.pages.filter((p) => p.kind === 'page')
  return (
    <div className="space-y-3" data-testid="slot-image-fields">
      <ImageInput id="slot-image" label="Imagen" value={image.src} onChange={(src) => set({ src })} rules={IMAGE_RULES} error={image.src ? undefined : 'Elegí una imagen de la biblioteca o subí una.'} previewClass="max-h-24" />
      <Field label="Texto alternativo" htmlFor="slot-image-alt" hint="Qué muestra la imagen, para quien no la ve." error={image.src && !image.alt.trim() ? 'Es obligatorio.' : undefined}>
        <TextInput id="slot-image-alt" value={image.alt} maxLength={SLOT_LIMITS.alt} onChange={(e) => set({ alt: e.target.value })} />
      </Field>
      <Field label="Epígrafe" htmlFor="slot-image-caption" hint="Opcional. Se ve debajo de la imagen.">
        <TextInput id="slot-image-caption" value={image.caption} maxLength={SLOT_LIMITS.caption} onChange={(e) => set({ caption: e.target.value })} />
      </Field>
      <Field label="Enlace" htmlFor="slot-image-link" error={linkProblem ?? undefined}>
        <Select id="slot-image-link" value={image.link.kind} onChange={(e) => setLink({ kind: e.target.value as BlockLink['kind'] })}>
          <option value="ninguno">Sin enlace</option>
          <option value="pagina">Una página de Portada</option>
          <option value="externo">Una dirección externa</option>
        </Select>
      </Field>
      {image.link.kind === 'pagina' && (
        <Field label="Página" htmlFor="slot-image-page">
          <Select id="slot-image-page" value={image.link.pageId} onChange={(e) => setLink({ pageId: e.target.value })}>
            <option value="">Elegí una página…</option>
            {pages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {image.link.kind === 'externo' && (
        <Field label="Dirección (http o https)" htmlFor="slot-image-url">
          <TextInput id="slot-image-url" value={image.link.url} onChange={(e) => setLink({ url: e.target.value })} placeholder="https://" inputMode="url" />
        </Field>
      )}
      {image.link.kind !== 'ninguno' && <Checkbox label="Abrir en una pestaña nueva" checked={image.link.newTab} onChange={(e) => setLink({ newTab: e.target.checked })} />}
    </div>
  )
}

function VideoFields({ slot, onChange }: Omit<Props, 'canCode' | 'doc'>) {
  const video = slot.video ?? emptySlotVideo()
  const [url, setUrl] = useState(video.youtubeId ? `https://youtu.be/${video.youtubeId}${video.start ? `?t=${video.start}` : ''}` : '')
  const [problem, setProblem] = useState<string | null>(null)
  const set = (patch: Partial<typeof video>) => onChange({ video: { ...video, ...patch } })
  const apply = (value: string) => {
    setUrl(value)
    if (!value.trim()) {
      setProblem(null)
      set({ youtubeId: '', start: undefined })
      return
    }
    const parsed = parseYouTube(value)
    setProblem(parsed ? null : 'No es un video de YouTube. Pegá el enlace del video (youtube.com o youtu.be).')
    if (parsed) onChange({ video: { ...video, youtubeId: parsed.id, start: parsed.start } })
  }
  return (
    <div className="space-y-3" data-testid="slot-video-fields">
      <Field label="Enlace del video de YouTube" htmlFor="slot-video-url" hint="Se guarda solo el id del video (y el segundo de inicio, si el enlace lo trae)." error={problem ?? (video.youtubeId ? undefined : 'Falta el video.')}>
        <TextInput id="slot-video-url" value={url} onChange={(e) => apply(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" inputMode="url" />
      </Field>
      <Field label="Título del video" htmlFor="slot-video-title" hint="Para lectores de pantalla y el botón de reproducir.">
        <TextInput id="slot-video-title" value={video.title} maxLength={SLOT_LIMITS.title} onChange={(e) => set({ title: e.target.value })} />
      </Field>
      <Field label="Epígrafe" htmlFor="slot-video-caption" hint="Opcional.">
        <TextInput id="slot-video-caption" value={video.caption} maxLength={SLOT_LIMITS.caption} onChange={(e) => set({ caption: e.target.value })} />
      </Field>
      <p className="text-xs text-ink-secondary">En el sitio se ve la miniatura y el reproductor de YouTube (sin cookies) se carga recién al tocar “Reproducir”.</p>
    </div>
  )
}

function HtmlFields({ slot, onChange, canCode }: Omit<Props, 'doc'>) {
  const html = slot.html ?? emptySlotHtml()
  const [testing, setTesting] = useState(false)
  const set = (patch: Partial<typeof html>) => {
    // Cambiar el código detiene la prueba: nunca corre algo distinto de lo que se ve.
    if (patch.code !== undefined) setTesting(false)
    onChange({ html: { ...html, ...patch } })
  }
  return (
    <div className="space-y-3" data-testid="slot-html-fields">
      <Notice tone="warning">
        El HTML <strong>no se ejecuta en el panel</strong>: acá y en las vistas previas se ve un marcador. En el sitio publicado corre aislado (iframe sandbox), sin acceso al sitio ni al CMS, y ocupa el tamaño de la posición.
      </Notice>
      {!canCode && <Notice tone="info">Tu perfil no puede cargar ni cambiar código HTML (permiso “Código HTML en módulos”): se ve en solo lectura.</Notice>}
      <Field label="Descripción" htmlFor="slot-html-title" hint="Qué es (p. ej. “Encuesta del día”). Se usa como título accesible." error={html.code.trim() && !html.title.trim() ? 'Es obligatoria.' : undefined}>
        <TextInput id="slot-html-title" value={html.title} maxLength={SLOT_LIMITS.title} readOnly={!canCode} onChange={(e) => set({ title: e.target.value })} />
      </Field>
      <Field label="Código HTML" htmlFor="slot-html-code" hint={`Hasta ${SLOT_LIMITS.html.toLocaleString('es')} caracteres. Se guarda tal cual, como texto.`} error={html.code.trim() ? undefined : 'Falta el código.'}>
        <TextArea id="slot-html-code" rows={8} spellCheck={false} className="font-mono text-xs" value={html.code} maxLength={SLOT_LIMITS.html} readOnly={!canCode} onChange={(e) => set({ code: e.target.value })} />
      </Field>
      {html.code.trim() && (
        <div className="space-y-2">
          <Button size="sm" onClick={() => setTesting((t) => !t)} data-testid="slot-html-test">
            {testing ? <Square className="size-3.5" aria-hidden /> : <FlaskConical className="size-3.5" aria-hidden />} {testing ? 'Detener la prueba' : 'Probar aislado'}
          </Button>
          {testing && (
            <>
              <p className="text-xs text-ink-secondary">Prueba en un iframe sandbox (origen opaco, sin ventanas emergentes). Se detiene al cambiar el código o al salir.</p>
              <SandboxFrame code={html.code} width={0} height={220} title={html.title || 'Prueba del código HTML'} />
            </>
          )}
        </div>
      )}
    </div>
  )
}
