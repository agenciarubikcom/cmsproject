import type { CSSProperties, ReactNode } from 'react'
import { themeVars } from './theme'
import type { SiteSettings } from './types'

/**
 * Zona de previsualización: aplica en línea las variables --site-* del BORRADOR (y del tema
 * elegido), así se ven los cambios antes de guardar sin afectar al resto de la aplicación.
 */
export function PreviewFrame({ settings, theme = 'claro', children, label = 'Previsualización', className = '' }: { settings: SiteSettings; theme?: 'claro' | 'oscuro'; children: ReactNode; label?: string; className?: string }) {
  return (
    <figure className="min-w-0" aria-label={label}>
      <figcaption className="mb-1.5 text-[11px] font-semibold text-ink-secondary">{label}</figcaption>
      <div className={`overflow-hidden rounded-lg bg-site-bg font-site-body text-site-text ring-1 ring-line ${className}`} style={themeVars(settings, theme) as CSSProperties} data-testid="general-preview" data-preview-theme={theme}>
        {children}
      </div>
    </figure>
  )
}
