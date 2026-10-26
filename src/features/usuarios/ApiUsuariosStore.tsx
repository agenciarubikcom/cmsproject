// Usuarios, perfiles e inicio de sesión contra la API local (ADR 0023, etapa 1). Da los mismos
// contextos que el store del navegador (useUsuarios, useAuth, useAccess): las pantallas no cambian.
// La sesión es una cookie HttpOnly del servidor; acá no se guarda ninguna credencial ni contraseña.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useToast } from '../../components/ui/toastContext'
import { api, ApiUnavailableError, type ApiResult, PANEL_BASE } from '../../lib/api'
import { readUiPref, writeUiPref } from '../../lib/localStore'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import { accessFor, can as accessCan } from './access'
import { canSignIn, defaultRoles } from './model'
import type { CmsUser, PermissionId, RoleId, UserReview } from './types'
import { AccessContext, AuthContext, UsuariosContext, type AccessState, type AuthResult, type AuthState, type UsuariosStore } from './usuariosStoreContext'

const VIEW_AS_PREF = 'ver-como'

/**
 * Categorías y Contenidos se cargan al abrir el panel, antes de iniciar sesión (sin sesión, vacíos).
 * Al entrar se recarga la página, ya en la ruta a la que vuelve el login, para leerlos con la sesión.
 */
const reloadSoon = () => setTimeout(() => window.location.reload(), 0)
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 80

interface AuthSnapshot {
  status: AuthState['status']
  user: CmsUser | null
  mustChange: boolean
  setupCandidates: CmsUser[]
}

interface UsersSnapshot {
  users: CmsUser[]
  roles: Record<RoleId, PermissionId[]>
  review: UserReview[]
  withPassword: string[]
}

const EMPTY_USERS: UsersSnapshot = { users: [], roles: defaultRoles(), review: [], withPassword: [] }

async function fetchAll(): Promise<{ auth: AuthSnapshot; users: UsersSnapshot }> {
  const state = await api<AuthSnapshot>('GET', '/api/auth/state')
  if (!state.ok) throw new Error(state.error)
  // Con una contraseña provisoria la API solo deja cambiarla: los demás datos llegan después.
  if (state.data.status !== 'in' || state.data.mustChange) return { auth: state.data, users: state.data.user ? { ...EMPTY_USERS, users: [state.data.user] } : EMPTY_USERS }
  const users = await api<UsersSnapshot>('GET', '/api/users')
  return { auth: state.data, users: users.ok ? users.data : EMPTY_USERS }
}

export function ApiUsuariosStoreProvider({ children }: { children: ReactNode }) {
  const [initial, setInitial] = useState<{ auth: AuthSnapshot; users: UsersSnapshot } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchAll()
      .then((r) => !cancelled && setInitial(r))
      .catch((err: unknown) => !cancelled && setLoadError(err instanceof ApiUnavailableError || err instanceof Error ? err.message : String(err)))
    return () => {
      cancelled = true
    }
  }, [])

  if (loadError) return <p className="p-8 text-sm text-danger-ink" role="alert">No se pudieron cargar los usuarios: {loadError}</p>
  if (!initial) {
    return (
      <p className="p-8 text-sm text-ink-secondary" role="status">
        Cargando…
      </p>
    )
  }
  return <LoadedApiUsuarios initial={initial}>{children}</LoadedApiUsuarios>
}

function LoadedApiUsuarios({ initial, children }: { initial: { auth: AuthSnapshot; users: UsersSnapshot }; children: ReactNode }) {
  const toast = useToast()
  const { categories } = useTaxonomy()
  const [auth, setAuth] = useState(initial.auth)
  const [data, setData] = useState(initial.users)
  const [viewAsId, setViewAsId] = useState<string | null>(() => readUiPref(VIEW_AS_PREF, isId))

  /** Vuelve a leer la sesión y los usuarios (después de cada cambio: la API es la fuente de verdad). */
  const refresh = useCallback(async () => {
    try {
      const r = await fetchAll()
      setAuth(r.auth)
      setData(r.users)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    }
  }, [toast])

  /** Si la sesión venció, vuelve al inicio de sesión. */
  const handle = useCallback(
    async <T,>(r: ApiResult<T>): Promise<ApiResult<T>> => {
      if (!r.ok && r.status === 401) await refresh()
      return r
    },
    [refresh],
  )

  const call = useCallback(
    async <T,>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<ApiResult<T>> => {
      try {
        return await handle(await api<T>(method, path, body))
      } catch (err) {
        return { ok: false, status: 0, error: err instanceof Error ? err.message : String(err) }
      }
    },
    [handle],
  )

  const result = (r: ApiResult<unknown>): AuthResult => (r.ok ? { ok: true } : { ok: false, error: r.error })

  // --- Usuarios ---
  const saveUser = useCallback<UsuariosStore['saveUser']>(
    async (u) => {
      const r = await call<{ ok: true }>('PUT', `/api/users/${encodeURIComponent(u.id)}`, u)
      if (r.ok) {
        await refresh()
        return { ok: true }
      }
      if (!r.errors) toast.error(r.error)
      return { ok: false, errors: r.errors ?? {} }
    },
    [call, refresh, toast],
  )

  const deleteUser = useCallback<UsuariosStore['deleteUser']>(
    async (id) => {
      const r = await call('DELETE', `/api/users/${encodeURIComponent(id)}`)
      if (r.ok) await refresh()
      return r.ok ? { ok: true } : { ok: false, error: r.error }
    },
    [call, refresh],
  )

  const setRolePermissions = useCallback<UsuariosStore['setRolePermissions']>(
    async (role, permissions) => {
      const r = await call('PUT', `/api/roles/${role}`, { permissions })
      if (r.ok) await refresh()
      else toast.error(r.error)
      return r.ok
    },
    [call, refresh, toast],
  )

  const dismissReview = useCallback<UsuariosStore['dismissReview']>(
    async (id) => {
      const r = await call('DELETE', `/api/reviews/${encodeURIComponent(id)}`)
      if (r.ok) await refresh()
      return r.ok
    },
    [call, refresh],
  )

  const ensureDemo = useCallback(async () => {
    // Sin sesión no hay nada que hacer (la API carga los de ejemplo si la base está vacía).
    if (auth.status !== 'in' || auth.mustChange) return
    const r = await call('POST', '/api/users/demo')
    if (r.ok) await refresh()
  }, [auth.status, auth.mustChange, call, refresh])

  // --- Inicio de sesión ---
  const login = useCallback<AuthState['login']>(
    async (email, password) => {
      const r = await call('POST', '/api/auth/login', { email, password })
      if (r.ok) {
        writeUiPref(VIEW_AS_PREF, null)
        setViewAsId(null)
        await refresh()
        reloadSoon()
      }
      return result(r)
    },
    [call, refresh],
  )

  const setupOwner = useCallback<AuthState['setupOwner']>(
    async (userId, password) => {
      const r = await call('POST', '/api/auth/setup', { userId, password })
      if (r.ok) {
        await refresh()
        reloadSoon()
      }
      return result(r)
    },
    [call, refresh],
  )

  const logout = useCallback(() => {
    writeUiPref(VIEW_AS_PREF, null)
    setViewAsId(null)
    // Se recarga: no queda en memoria nada de lo que se leyó con la sesión (notas, categorías…).
    void call('POST', '/api/auth/logout').then(() => window.location.assign(`${PANEL_BASE}/login`))
  }, [call])

  const changePassword = useCallback<AuthState['changePassword']>(
    async (current, next) => {
      const r = await call('POST', '/api/auth/password', { current, next })
      if (r.ok) await refresh()
      return result(r)
    },
    [call, refresh],
  )

  const setTemporaryPassword = useCallback<AuthState['setTemporaryPassword']>(
    async (userId, password) => {
      const r = await call('POST', `/api/users/${encodeURIComponent(userId)}/password`, { password })
      if (r.ok) await refresh()
      return result(r)
    },
    [call, refresh],
  )

  const withPassword = useMemo(() => new Set(data.withPassword), [data.withPassword])
  const hasPassword = useCallback((userId: string) => withPassword.has(userId), [withPassword])

  const viewAs = useCallback((userId: string | null) => {
    setViewAsId(userId)
    writeUiPref(VIEW_AS_PREF, userId)
  }, [])

  const usersById = useMemo(() => new Map(data.users.map((u) => [u.id, u])), [data.users])
  const store = useMemo<UsuariosStore>(
    () => ({ users: data.users, roles: data.roles, review: data.review, usersById, saveUser, deleteUser, setRolePermissions, dismissReview, ensureDemo }),
    [data, usersById, saveUser, deleteUser, setRolePermissions, dismissReview, ensureDemo],
  )
  const authState = useMemo<AuthState>(
    () => ({ status: auth.status, user: auth.user, mustChange: auth.mustChange, setupCandidates: auth.setupCandidates, hasPassword, login, setupOwner, logout, changePassword, setTemporaryPassword }),
    [auth, hasPassword, login, setupOwner, logout, changePassword, setTemporaryPassword],
  )
  // Los permisos de la interfaz salen de las mismas reglas; la API los vuelve a controlar en cada pedido.
  const access = useMemo<AccessState | null>(() => {
    if (auth.status !== 'in' || !auth.user) return null
    const self = data.users.find((u) => u.id === auth.user!.id) ?? auth.user
    const own = accessFor(self, data, categories)
    const manager = accessCan(own, 'usuarios.gestionar')
    const other = manager && viewAsId && viewAsId !== self.id ? data.users.find((u) => u.id === viewAsId && canSignIn(u)) : undefined
    const a = other ? accessFor(other, data, categories) : own
    return { ...a, viewAs, viewingAs: Boolean(other), can: (p) => a.permissions.has(p) }
  }, [auth, viewAsId, data, categories, viewAs])

  return (
    <UsuariosContext.Provider value={store}>
      <AuthContext.Provider value={authState}>
        <AccessContext.Provider value={access}>{children}</AccessContext.Provider>
      </AuthContext.Provider>
    </UsuariosContext.Provider>
  )
}
