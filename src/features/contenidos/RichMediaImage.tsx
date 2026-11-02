import { MediaImg } from '../../components/ui/MediaImg'

export function RichMediaImage({ src, alt = '', editor = false }: { src: string; alt?: string; editor?: boolean }) {
  return (
    <figure className={`rich-media-image ${editor ? 'bg-canvas/60 p-3' : ''}`}>
      <MediaImg src={src} alt={alt} className="block w-full rounded-md border border-line-soft bg-white object-contain" loading="lazy" />
      {alt && <figcaption className="mt-2 text-xs text-ink-secondary">{alt}</figcaption>}
    </figure>
  )
}
