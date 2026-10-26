import { Film } from 'lucide-react'
import { MediaImg } from '../../components/ui/MediaImg'
import { mediaRef } from '../../lib/mediaRef'
import { useMediaUrl } from '../../lib/mediaUrl'
import { formatDuration } from './model'
import type { MediaAsset } from './types'

/** Miniatura de un archivo de la biblioteca: la imagen, o el primer cuadro del video con su duración. */
export function MediaThumb({ asset, missing = false, className = '' }: { asset: MediaAsset; missing?: boolean; className?: string }) {
  return (
    <div className={`relative overflow-hidden bg-[repeating-conic-gradient(var(--color-hover)_0_25%,var(--color-surface)_0_50%)] bg-[length:16px_16px] ${className}`}>
      {missing ? (
        <span className="absolute inset-0 flex items-center justify-center p-2 text-center text-xs text-danger-ink">Falta el archivo</span>
      ) : asset.kind === 'video' ? (
        <VideoFrame id={asset.id} />
      ) : (
        <MediaImg src={mediaRef(asset.id)} alt="" className="absolute inset-0 size-full object-cover" draggable={false} loading="lazy" />
      )}
      {asset.kind === 'video' && (
        <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded bg-ink/75 px-1.5 py-0.5 text-xs font-medium text-white">
          <Film className="size-3" aria-hidden />
          {formatDuration(asset.duration ?? 0)}
        </span>
      )}
    </div>
  )
}

function VideoFrame({ id }: { id: string }) {
  const { src } = useMediaUrl(mediaRef(id))
  // `#t=0.1`: el navegador muestra un cuadro del comienzo sin reproducir.
  return src ? <video src={`${src}#t=0.1`} muted playsInline preload="metadata" className="absolute inset-0 size-full object-cover" aria-hidden tabIndex={-1} /> : null
}
