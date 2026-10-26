// Rutas según la sesión simulada (ADR 0017). Sin permiso, la pantalla explica qué falta en lugar de
// mostrar el módulo. ⚠️ Solo interfaz: el servidor tiene que rechazar las operaciones igual.
import { ShieldOff } from 'lucide-react'
import { Link, Navigate, Outlet, useOutletContext } from 'react-router-dom'
import { ALL_MODULES } from '../../config/navigation'
import { ROLES } from './model'
import type { PermissionId } from './types'
import { useAccess } from './usuariosStoreContext'

/**
 * Ruta contenedora: muestra sus hijas si la sesión tiene alguno de los permisos. Pasa el contexto de
 * la ruta de arriba (p. ej. `openSave` de Portada), que si no se perdería en este nivel intermedio.
 */
export function RequireAccess({ any }: { any: PermissionId[] }) {
  const { can } = useAccess()
  const context = useOutletContext()
  return any.some(can) ? <Outlet context={context} /> : <NoAccess />
}

export function NoAccess() {
  const { user, viewingAs, viewAs } = useAccess()
  return (
    <div className="flex flex-1 items-center justify-center p-8" data-testid="no-access">
      <div className="max-w-md text-center">
        <span className="mx-auto mb-3 flex size-11 items-center justify-center rounded-full bg-canvas text-ink-secondary ring-1 ring-line">
          <ShieldOff className="size-5" aria-hidden />
        </span>
        <h1 className="text-lg font-semibold text-ink">No tenés acceso a esta sección</h1>
        <p className="mt-1 text-label text-ink-secondary">
          {viewingAs ? `Estás viendo el CMS como ${user.name} (perfil ${ROLES[user.role].label}), que no tiene permiso para esto.` : `Tu perfil (${ROLES[user.role].label}) no tiene permiso para esto. Pedíselo a quien administra los usuarios.`}
        </p>
        {viewingAs && (
          <button type="button" onClick={() => viewAs(null)} className="mt-3 text-sm font-medium text-primary hover:underline">
            Volver a mi usuario
          </button>
        )}
        <Link to="/" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">
          Ir al inicio
        </Link>
      </div>
    </div>
  )
}

/** Inicio: el primer módulo disponible para la sesión. */
export function HomeRedirect() {
  const { can } = useAccess()
  if (can('portada.editar')) return <Navigate to="/portada/contenido" replace />
  if (can('portada.estructura')) return <Navigate to="/portada/template" replace />
  const first = ALL_MODULES.find((m) => m.status === 'disponible' && m.permissions?.some(can))
  return first ? <Navigate to={first.path} replace /> : <NoAccess />
}
