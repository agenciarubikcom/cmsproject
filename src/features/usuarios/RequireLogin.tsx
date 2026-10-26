// Todo el panel requiere sesión iniciada (ADR 0018). Si la contraseña es provisoria, primero hay que
// cambiarla en Mis datos.
import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './usuariosStoreContext'

export function RequireLogin({ children }: { children: ReactNode }) {
  const { status, mustChange } = useAuth()
  const { pathname, search } = useLocation()
  if (status !== 'in') return <Navigate to={pathname === '/' ? '/login' : `/login?volver=${encodeURIComponent(pathname + search)}`} replace />
  if (mustChange && pathname !== '/mi-cuenta') return <Navigate to="/mi-cuenta" replace />
  return <>{children}</>
}
