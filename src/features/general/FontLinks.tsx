import { createPortal } from 'react-dom'
import type { ExternalFont } from './types'

/**
 * Hojas de estilo de fuentes externas, en el <head>. Solo hojas https (nunca scripts). Quien la usa
 * decide qué fuentes pasa: las activas y en uso (activeExternalFonts). Una misma URL no se repite.
 */
export function FontLinks({ fonts, source }: { fonts: ExternalFont[]; source: 'guardada' | 'borrador' | 'muestra' }) {
  const urls = [...new Map(fonts.filter((f) => /^https:\/\//.test(f.url)).map((f) => [f.url, f.family])).entries()]
  if (urls.length === 0) return null
  // Dibujado en el servidor (sitio, ADR 0026): no hay document; el <head> del sitio ya las incluye.
  if (typeof document === 'undefined') return null
  return createPortal(
    <>
      {urls.map(([url, family]) => (
        <link key={url} rel="stylesheet" href={url} crossOrigin="anonymous" referrerPolicy="no-referrer" data-site-font={family} data-font-source={source} />
      ))}
    </>,
    document.head,
  )
}
