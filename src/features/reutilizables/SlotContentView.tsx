// Contenido de una posición de la grilla de un módulo que no es una noticia (ADR 0019): imagen de la
// biblioteca, video de YouTube o código HTML. Con los tokens del sitio (`*-site-*`).
//
// - Imagen: solo con `MediaImg`; el enlace se resuelve con `resolveLink` (rechaza esquemas peligrosos).
//   En el panel los enlaces no navegan (como los del encabezado y el sponsor de las grillas).
// - Video: técnica “lite”: primero la miniatura y un botón; recién al tocarlo se carga el reproductor
//   de youtube-nocookie.com. Solo se usa el id validado; nunca una URL o un código para incrustar.
// - HTML: **nunca se ejecuta en el panel**. Acá se ve un marcador; en el sitio corre en un iframe
//   sandbox sin `allow-same-origin` (createSandboxedFrame, como los banners de código, ADR 0008).
import { Code2, ImageOff, Play } from 'lucide-react'
import { useState, type MouseEvent, type ReactNode } from 'react'
import { MediaImg } from '../../components/ui/MediaImg'
import { youTubePoster } from '../contenidos/promo'
import { resolveLink, type LinkContext } from '../portada/blockDesign'
import type { SlotHtml, SlotImage, SlotVideo } from './types'

export function ImageSlotView({ image, doc, navigable = false }: { image: SlotImage | undefined; doc: LinkContext; navigable?: boolean }) {
  if (!image?.src) return <SlotNotice icon={<ImageOff className="size-5" aria-hidden />} text="Imagen sin elegir" />
  const link = resolveLink(image.link, doc)
  const picture = <MediaImg src={image.src} alt={image.alt} className="absolute inset-0 size-full object-cover" draggable={false} loading="lazy" />
  const onClick = (e: MouseEvent) => {
    if (!navigable) e.preventDefault()
  }
  return (
    <figure className="relative flex h-full flex-col overflow-hidden rounded bg-site-card ring-1 ring-site-border" data-slot-kind="imagen">
      <div className="relative min-h-0 flex-1">
        {link ? (
          <a href={link.href} target={link.newTab ? '_blank' : undefined} rel={link.rel} onClick={onClick} title={navigable ? undefined : `Enlace: ${link.href}`} className="absolute inset-0 block" data-testid="slot-image-link">
            {picture}
          </a>
        ) : (
          picture
        )}
      </div>
      {image.caption && <figcaption className="shrink-0 px-2.5 py-1.5 font-site-meta text-xs text-site-text-secondary">{image.caption}</figcaption>}
    </figure>
  )
}

export function VideoSlotView({ video, interactive = true }: { video: SlotVideo | undefined; interactive?: boolean }) {
  const [playing, setPlaying] = useState(false)
  if (!video?.youtubeId) return <SlotNotice icon={<Play className="size-5" aria-hidden />} text="Video sin elegir" />
  const title = video.title || 'Video de YouTube'
  const src = `https://www.youtube-nocookie.com/embed/${video.youtubeId}?autoplay=1&rel=0${video.start ? `&start=${video.start}` : ''}`
  return (
    <figure className="flex h-full flex-col overflow-hidden rounded bg-site-card ring-1 ring-site-border" data-slot-kind="video">
      <div className="relative min-h-0 flex-1 bg-black">
        {playing ? (
          <iframe src={src} title={title} className="absolute inset-0 size-full border-0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" data-testid="slot-video-player" />
        ) : (
          <>
            <MediaImg src={youTubePoster(video.youtubeId)} alt="" className="absolute inset-0 size-full object-cover" draggable={false} loading="lazy" />
            {interactive ? (
              <button type="button" onClick={() => setPlaying(true)} className="absolute inset-0 flex items-center justify-center bg-black/10 hover:bg-black/25 focus-visible:outline-2 focus-visible:outline-white" aria-label={`Reproducir: ${title}`} data-testid="slot-video-play">
                <PlayBadge />
              </button>
            ) : (
              <span className="absolute inset-0 flex items-center justify-center" aria-hidden>
                <PlayBadge />
              </span>
            )}
          </>
        )}
      </div>
      {video.caption && <figcaption className="shrink-0 px-2.5 py-1.5 font-site-meta text-xs text-site-text-secondary">{video.caption}</figcaption>}
    </figure>
  )
}

function PlayBadge() {
  return (
    <span className="flex size-12 items-center justify-center rounded-full bg-black/70 text-white shadow">
      <Play className="ml-0.5 size-6 fill-current" />
    </span>
  )
}

/** Marcador del HTML en el panel: el código no se ejecuta acá (se prueba aislado en el editor del módulo). */
export function HtmlSlotView({ html }: { html: SlotHtml | undefined }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 rounded border border-dashed border-site-border bg-site-card p-2 text-center font-sans text-xs text-site-text-secondary" data-slot-kind="html" data-testid="slot-html-placeholder">
      <Code2 className="size-5" aria-hidden />
      <span className="font-semibold text-site-text">{html?.title || 'Código HTML'}</span>
      <span>HTML: se ejecuta solo en el sitio publicado, aislado. En el panel no se ejecuta.</span>
    </div>
  )
}

function SlotNotice({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 rounded border border-dashed border-site-border bg-site-card p-2 text-center font-sans text-xs text-site-text-secondary">
      {icon}
      {text}
    </div>
  )
}
