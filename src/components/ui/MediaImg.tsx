import { useContext, type ImgHTMLAttributes } from 'react'
import { ArchivosContext } from '../../features/archivos/archivosStoreContext'
import { STORAGE_MODE } from '../../lib/api'
import { imageSrcSet } from '../../lib/imageSizes'
import { mediaIdOf } from '../../lib/mediaRef'
import { useMediaUrl } from '../../lib/mediaUrl'

/** GIF transparente de 1 px: ocupa el lugar de un archivo que ya no está en la biblioteca. */
const EMPTY = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

/**
 * `<img>` que también muestra archivos de la biblioteca (`media:<id>`, ADR 0016). Para URLs https y
 * data URI se comporta como un `<img>` común. Usalo en todo lugar que muestre una imagen guardada.
 *
 * Con la API o en el sitio, una foto de la biblioteca ofrece sus tamaños en WebP (`srcset`, ADR 0036) y
 * el navegador descarga el que necesita: `sizes` dice qué ancho ocupa (si no se indica, el que mide en
 * pantalla con `loading="lazy"`; si no, la pantalla). En el sitio, las imágenes se cargan diferidas salvo
 * que se pida otra cosa (`loading="eager"` para la principal de una nota).
 */
export function MediaImg({ src, alt = '', sizes, loading, ...rest }: ImgHTMLAttributes<HTMLImageElement> & { src?: string }) {
  const { src: url, missing } = useMediaUrl(src)
  const archivos = useContext(ArchivosContext)
  if (missing) return <img {...rest} alt={alt} src={EMPTY} title="Este archivo ya no está en la biblioteca" data-media-missing="" />
  const id = mediaIdOf(src)
  const asset = id && STORAGE_MODE !== 'local' ? archivos?.byId(id) : undefined
  const sized = asset && url ? imageSrcSet(url, asset.format, asset.width) : null
  const lazy = loading ?? (STORAGE_MODE === 'public' ? 'lazy' : undefined)
  if (!sized) return <img {...rest} alt={alt} src={url} sizes={sizes} loading={lazy} />
  return <img {...rest} alt={alt} src={sized.src} srcSet={sized.srcSet} sizes={sizes ?? (lazy === 'lazy' ? 'auto, 100vw' : '100vw')} loading={lazy} width={rest.width ?? (asset?.width || undefined)} height={rest.height ?? (asset?.height || undefined)} />
}
