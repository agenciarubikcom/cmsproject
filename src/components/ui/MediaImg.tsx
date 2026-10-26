import type { ImgHTMLAttributes } from 'react'
import { useMediaUrl } from '../../lib/mediaUrl'

/** GIF transparente de 1 px: ocupa el lugar de un archivo que ya no está en la biblioteca. */
const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

/**
 * `<img>` que también muestra archivos de la biblioteca (`media:<id>`, ADR 0016). Para URLs https y
 * data URI se comporta como un `<img>` común. Usalo en todo lugar que muestre una imagen guardada.
 */
export function MediaImg({ src, alt = '', ...rest }: ImgHTMLAttributes<HTMLImageElement> & { src?: string }) {
  const { src: url, missing } = useMediaUrl(src)
  if (missing) return <img {...rest} alt={alt} src={EMPTY} title="Este archivo ya no está en la biblioteca" data-media-missing="" />
  return <img {...rest} alt={alt} src={url} />
}
