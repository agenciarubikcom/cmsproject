// Archivos de ejemplo de la biblioteca: las mismas ilustraciones de la antigua galería de demostración.
import { placeholderImage } from '../../lib/placeholder'
import { DEMO_CATEGORY_NAMES } from '../taxonomy/demo'
import type { MediaAsset } from './types'

export function demoMediaFiles(now: string): { asset: MediaAsset; blob: Blob }[] {
  return DEMO_CATEGORY_NAMES.flatMap((section, i) =>
    [1, 2].map((n) => {
      const uri = placeholderImage(section, i * 7 + n * 3)
      const svg = decodeURIComponent(uri.slice(uri.indexOf(',') + 1))
      const blob = new Blob([svg], { type: 'image/svg+xml' })
      const asset: MediaAsset = {
        id: `demo-${i + 1}-${n}`,
        kind: 'image',
        format: 'svg',
        mime: 'image/svg+xml',
        name: `Ilustración ${section} ${n}`,
        bytes: blob.size,
        width: 320,
        height: 180,
        alt: `Ilustración de demostración de la sección ${section}`,
        credit: 'Imagen generada (demo)',
        tags: ['demo', section.toLowerCase()],
        sha256: '',
        origin: 'demo',
        createdAt: now,
        updatedAt: now,
      }
      return { asset, blob }
    }),
  )
}
