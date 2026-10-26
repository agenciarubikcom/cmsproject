import type { ReactNode } from 'react'

/**
 * Encabezado común de las pantallas del panel (ADR 0015): título, descripción breve, acciones a la
 * derecha y, si hace falta, pestañas debajo. Una sola franja blanca con borde inferior; el contenido
 * de la pantalla va después, sobre el fondo gris.
 */
export function PageHeader({
  title,
  description,
  actions,
  tabs,
  titleTestId,
}: {
  title: ReactNode
  description?: ReactNode
  /** Botones a la derecha (en pantallas chicas pasan debajo del título). */
  actions?: ReactNode
  /** Pestañas o filtros por estado, pegados al borde inferior. */
  tabs?: ReactNode
  titleTestId?: string
}) {
  return (
    <header className={`shrink-0 border-b border-line bg-surface px-5 sm:px-6 ${tabs ? 'pt-5' : 'py-5'}`} data-testid="page-header">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-80">
          <h1 className="text-2xl leading-tight font-bold tracking-[-0.02em] text-ink" data-testid={titleTestId}>
            {title}
          </h1>
          {description && <p className="mt-1 max-w-3xl text-label text-ink-secondary">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 lg:shrink-0">{actions}</div>}
      </div>
      {tabs && <div className="mt-4 -mb-px">{tabs}</div>}
    </header>
  )
}
