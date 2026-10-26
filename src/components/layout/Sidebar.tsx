import { Newspaper, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { APP_NAME, NAVIGATION } from '../../config/navigation'
import { useAccess } from '../../features/usuarios/usuariosStoreContext'

/**
 * Navegación lateral clara (guía de estilo §2: fondos claros, azul para el estado activo).
 * - `rail`: solo iconos (el nombre queda como texto accesible y en el título).
 * - `full`: iconos y nombres.
 * - `drawer`: menú desplegable sobre el contenido, en pantallas chicas (lo abre el botón de la barra superior).
 */
export function Sidebar({
  variant,
  onToggle,
  onClose,
}: {
  variant: 'rail' | 'full' | 'drawer'
  /** Alterna entre `rail` y `full` (no se muestra en el desplegable). */
  onToggle?: () => void
  /** Cierra el desplegable. */
  onClose?: () => void
}) {
  const full = variant !== 'rail'
  const { can } = useAccess()
  // Solo los módulos que la sesión puede usar (ADR 0017); los “pronto” se ven siempre.
  const groups = NAVIGATION.map((g) => ({ ...g, modules: g.modules.filter((m) => !m.permissions || m.permissions.some(can)) })).filter((g) => g.modules.length)
  return (
    <nav
      id="app-sidebar"
      aria-label="Módulos"
      data-testid="sidebar"
      data-variant={variant}
      className={`flex shrink-0 flex-col border-r border-line bg-surface text-ink-2 ${full ? 'w-60' : 'w-16'} ${variant === 'drawer' ? 'h-full shadow-xl' : ''}`}
    >
      <div className={`flex h-14 shrink-0 items-center gap-2.5 ${full ? 'justify-start px-5' : 'justify-center px-3'}`}>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-white">
          <Newspaper className="size-4" aria-hidden />
        </span>
        {full && <span className="flex-1 truncate text-base font-bold tracking-[-0.01em] text-ink">{APP_NAME}</span>}
        {variant === 'drawer' && (
          <button type="button" onClick={onClose} aria-label="Cerrar menú" className="inline-flex size-8 items-center justify-center rounded-md text-ink-secondary hover:bg-hover hover:text-ink" data-testid="sidebar-close">
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
      <div className={`flex-1 overflow-y-auto py-2 ${full ? 'px-3' : 'px-2'}`}>
        {groups.map((group) => (
          <div key={group.label} className={full ? 'mb-5' : 'mb-3 border-b border-line-soft pb-3 last:border-0'}>
            {full && <p className="px-3 pb-1.5 text-xs font-semibold text-ink-secondary">{group.label}</p>}
            <ul className="space-y-0.5">
              {group.modules.map((mod) => (
                <li key={mod.id}>
                  <NavLink
                    to={mod.path}
                    title={full ? undefined : mod.status === 'pendiente' ? `${mod.label} (pronto)` : mod.label}
                    onClick={variant === 'drawer' ? onClose : undefined}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors duration-150 ${full ? 'justify-start' : 'justify-center'} ${
                        isActive ? 'bg-primary-soft font-semibold text-primary-hover' : mod.status === 'pendiente' ? 'text-ink-secondary hover:bg-hover hover:text-ink' : 'text-ink-2 hover:bg-hover hover:text-ink'
                      }`
                    }
                  >
                    <mod.icon className="size-4 shrink-0" aria-hidden />
                    <span className={full ? 'flex-1 truncate' : 'sr-only'}>{mod.label}</span>
                    {full && mod.status === 'pendiente' && <span className="text-xs text-ink-secondary">pronto</span>}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {full && <p className="border-t border-line-soft px-5 py-3 text-xs leading-relaxed text-ink-secondary">Prototipo de estudio. No es el producto original ni está afiliado a él.</p>}
      {onToggle && variant !== 'drawer' && (
        <div className={`shrink-0 border-t border-line-soft p-2 ${full ? '' : 'flex justify-center'}`}>
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={full}
            aria-controls="app-sidebar"
            aria-label={full ? 'Contraer menú' : 'Expandir menú'}
            title={full ? 'Contraer menú' : 'Expandir menú'}
            className={`inline-flex h-8 items-center gap-2 rounded-md px-2 text-xs font-medium text-ink-secondary hover:bg-hover hover:text-ink ${full ? 'w-full' : ''}`}
            data-testid="sidebar-toggle"
          >
            {full ? <PanelLeftClose className="size-4" aria-hidden /> : <PanelLeftOpen className="size-4" aria-hidden />}
            {full && 'Contraer menú'}
          </button>
        </div>
      )}
    </nav>
  )
}
