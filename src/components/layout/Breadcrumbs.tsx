import { ChevronRight } from 'lucide-react'
import { Fragment } from 'react'
import { Link } from 'react-router-dom'

export interface Crumb {
  label: string
  to?: string
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Ruta de navegación" className="flex min-w-0 items-center gap-1 text-label text-ink-secondary">
      {items.map((c, i) => (
        <Fragment key={`${c.label}-${i}`}>
          {i > 0 && <ChevronRight className="size-3 shrink-0 text-ink-muted" aria-hidden />}
          {c.to && i < items.length - 1 ? (
            <Link to={c.to} className="truncate hover:text-ink hover:underline">
              {c.label}
            </Link>
          ) : (
            <span className={`truncate ${i === items.length - 1 ? 'font-semibold text-ink' : ''}`} aria-current={i === items.length - 1 ? 'page' : undefined}>
              {c.label}
            </span>
          )}
        </Fragment>
      ))}
    </nav>
  )
}
