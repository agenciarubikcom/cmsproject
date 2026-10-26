import { createContext, useContext } from 'react'
import type { AccessUser } from './access'
import type { UserErrors } from './model'
import type { CmsUser, PermissionId, RoleId, UserReview } from './types'

export interface UsuariosStore {
  users: CmsUser[]
  roles: Record<RoleId, PermissionId[]>
  review: UserReview[]
  usersById: ReadonlyMap<string, CmsUser>
  /** Crea o reemplaza (valida igual que el formulario, con quien inició sesión como quien edita). */
  saveUser: (u: CmsUser) => Promise<{ ok: true } | { ok: false; errors: UserErrors }>
  /** Elimina (y su contraseña). Las notas que firma las reasigna antes la pantalla (Contenidos.updateNotes). */
  deleteUser: (id: string) => Promise<{ ok: true } | { ok: false; error: string }>
  /** Permisos de un perfil (Propietario no se puede cambiar). */
  setRolePermissions: (role: RoleId, permissions: PermissionId[]) => Promise<boolean>
  dismissReview: (reviewId: string) => Promise<boolean>
  /** Agrega los autores de ejemplo que falten (los usan las notas de ejemplo). */
  ensureDemo: () => Promise<void>
}

export type AuthResult = { ok: true } | { ok: false; error: string }

/** Inicio de sesión del prototipo (ADR 0018). ⚠️ Local: no reemplaza a un servidor. */
export interface AuthState {
  /** 'setup': todavía no hay ningún propietario con contraseña (primer uso o datos nuevos). */
  status: 'setup' | 'anon' | 'in'
  /** Quien inició sesión (no cambia con “Ver como”). */
  user: CmsUser | null
  /** Entró con una contraseña provisoria: tiene que elegir una propia antes de seguir. */
  mustChange: boolean
  /** Propietarios que pueden configurar el primer acceso. */
  setupCandidates: CmsUser[]
  hasPassword: (userId: string) => boolean
  login: (email: string, password: string) => Promise<AuthResult>
  setupOwner: (userId: string, password: string) => Promise<AuthResult>
  logout: () => void
  changePassword: (current: string, next: string) => Promise<AuthResult>
  /** Contraseña provisoria para otra persona (requiere `usuarios.gestionar`). Vacía = quitarle el acceso. */
  setTemporaryPassword: (userId: string, password: string) => Promise<AuthResult>
}

export interface AccessState extends AccessUser {
  /** Vista previa de permisos de otra persona (solo para quien administra usuarios). null = vuelve a la propia. */
  viewAs: (userId: string | null) => void
  /** true mientras se ve el CMS con los permisos de otra persona. */
  viewingAs: boolean
  can: (p: PermissionId) => boolean
}

export const UsuariosContext = createContext<UsuariosStore | null>(null)
export const AuthContext = createContext<AuthState | null>(null)
export const AccessContext = createContext<AccessState | null>(null)

export function useUsuarios(): UsuariosStore {
  const ctx = useContext(UsuariosContext)
  if (!ctx) throw new Error('useUsuarios debe usarse dentro de UsuariosStoreProvider')
  return ctx
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de UsuariosStoreProvider')
  return ctx
}

/** Permisos de la sesión (ADR 0017). Solo existe con la sesión iniciada. ⚠️ Solo interfaz: el servidor tiene que controlar. */
export function useAccess(): AccessState {
  const ctx = useContext(AccessContext)
  if (!ctx) throw new Error('useAccess necesita una sesión iniciada (RequireLogin)')
  return ctx
}
