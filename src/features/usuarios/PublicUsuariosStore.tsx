// Usuarios en el sitio público (ADR 0025): solo las firmas de lo publicado (id, nombre y bio; sin mail ni
// acceso). No hay sesión ni permisos: el sitio no usa login.
import { useMemo, type ReactNode } from 'react'
import { publicSite } from '../../lib/publicSite'
import { defaultRoles } from './model'
import { AccessContext, AuthContext, UsuariosContext, type AuthState, type UsuariosStore } from './usuariosStoreContext'

const readOnly = (): never => {
  throw new Error('El sitio público no guarda.')
}

export function PublicUsuariosStoreProvider({ children }: { children: ReactNode }) {
  const users = publicSite().users
  const store = useMemo<UsuariosStore>(
    () => ({
      users,
      roles: defaultRoles(),
      review: [],
      usersById: new Map(users.map((u) => [u.id, u])),
      saveUser: readOnly,
      deleteUser: readOnly,
      setRolePermissions: readOnly,
      dismissReview: readOnly,
      ensureDemo: async () => undefined,
    }),
    [users],
  )
  const auth = useMemo<AuthState>(
    () => ({ status: 'anon', user: null, mustChange: false, setupCandidates: [], hasPassword: () => false, login: readOnly, setupOwner: readOnly, logout: () => undefined, changePassword: readOnly, setTemporaryPassword: readOnly }),
    [],
  )
  return (
    <UsuariosContext.Provider value={store}>
      <AuthContext.Provider value={auth}>
        <AccessContext.Provider value={null}>{children}</AccessContext.Provider>
      </AuthContext.Provider>
    </UsuariosContext.Provider>
  )
}
