import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

/** Pantallas de trabajo que necesitan todo el ancho: el menú arranca contraído (solo iconos). */
const COMPACT_ROUTES = [/^\/contenidos\/[^/]+$/]

/**
 * Menú lateral responsivo:
 * - desde 768 px está siempre a la vista: expandido o solo iconos (botón “Contraer/Expandir menú”);
 *   por defecto se expande desde 1280 px, salvo en el editor de noticias;
 * - debajo de 768 px se oculta y se abre como menú desplegable desde la barra superior.
 */
export function AppLayout() {
  const { pathname } = useLocation()
  const wide = useMediaQuery('(min-width: 768px)')
  const xl = useMediaQuery('(min-width: 1280px)')
  // Elección de quien usa el panel (vale para esta sesión); sin elección, se decide por pantalla y ruta.
  const [choice, setChoice] = useState<'full' | 'rail' | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement | null>(null)

  const compact = COMPACT_ROUTES.some((r) => r.test(pathname))
  const variant = choice ?? (xl && !compact ? 'full' : 'rail')

  // El desplegable se cierra al navegar o al agrandar la ventana.
  const [lastPath, setLastPath] = useState(pathname)
  if (lastPath !== pathname) {
    setLastPath(pathname)
    if (drawerOpen) setDrawerOpen(false)
  }
  const showDrawer = drawerOpen && !wide

  useEffect(() => {
    if (!showDrawer) return
    document.querySelector<HTMLElement>('[data-testid=sidebar-close]')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKey)
    const button = menuButton.current
    return () => {
      window.removeEventListener('keydown', onKey)
      button?.focus()
    }
  }, [showDrawer])

  return (
    <div className="flex h-dvh min-h-dvh min-h-0 overflow-hidden">
      {wide && <Sidebar variant={variant} onToggle={() => setChoice(variant === 'full' ? 'rail' : 'full')} />}
      {showDrawer && (
        <div className="fixed inset-0 z-40 flex" role="dialog" aria-modal="true" aria-label="Menú de módulos" data-testid="sidebar-drawer">
          <Sidebar variant="drawer" onClose={() => setDrawerOpen(false)} />
          <button type="button" className="flex-1 bg-ink/30" aria-label="Cerrar menú" tabIndex={-1} onClick={() => setDrawerOpen(false)} />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMenu={wide ? undefined : () => setDrawerOpen(true)} menuButtonRef={menuButton} menuOpen={showDrawer} />
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
