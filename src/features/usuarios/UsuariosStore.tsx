import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useToast } from '../../components/ui/toastContext'
import { STORAGE_MODE } from '../../lib/api'
import { readUiPref, writeUiPref } from '../../lib/localStore'
import { ApiUsuariosStoreProvider } from './ApiUsuariosStore'
import { PublicUsuariosStoreProvider } from './PublicUsuariosStore'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import { accessFor, can as accessCan } from './access'
import { hashPassword, isSession, newSession, passwordProblem, sessionAlive, verifyPassword, type Credential, type StoredSession } from './auth'
import { credentialsRepository } from './credentials'
import { createDemoUsers } from './demo'
import { lastUsersMigration } from './migration'
import { ALL_PERMISSIONS, canSignIn, deleteProblem, normalizeUser, ROLE_ORDER, rolePermissions, validateUser } from './model'
import { usersRepository, type UsersLoadResult } from './storage'
import type { CmsUser, UsersData } from './types'
import { AccessContext, AuthContext, UsuariosContext, type AccessState, type AuthResult, type AuthState, type UsuariosStore } from './usuariosStoreContext'

/** Preferencias de este navegador (no son credenciales): la sesión iniciada y a quién se está “viendo como”. */
const SESSION_PREF = 'sesion'
const VIEW_AS_PREF = 'ver-como'
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 80
const LOGIN_FAIL = 'Mail o contraseña incorrectos.'
/** Tras 5 intentos fallidos seguidos, 30 segundos de espera (en esta pestaña). */
const MAX_FAILS = 5
const LOCK_MS = 30_000

/** Puede iniciar sesión: tiene mail, no está bloqueado y tiene contraseña. */
const mayLogIn = (u: CmsUser, creds: ReadonlyMap<string, Credential>) => Boolean(u.email) && u.status !== 'bloqueado' && creds.has(u.id)

interface Loaded {
  users: UsersLoadResult
  credentials: Credential[]
}

/**
 * Usuarios, perfiles, inicio de sesión (ADR 0017 y 0018). Va dentro de Categorías (el alcance por
 * sección usa el árbol) y envuelve a Contenidos (las notas toman de acá el nombre de quien firma).
 * Con la API local (`VITE_STORAGE=api`, ADR 0023) los datos y la sesión los maneja el servidor.
 */
export function UsuariosStoreProvider({ children }: { children: ReactNode }) {
  if (STORAGE_MODE === 'public') return <PublicUsuariosStoreProvider>{children}</PublicUsuariosStoreProvider>
  return STORAGE_MODE === 'api' ? <ApiUsuariosStoreProvider>{children}</ApiUsuariosStoreProvider> : <LocalUsuariosStoreProvider>{children}</LocalUsuariosStoreProvider>
}

/** Todo en el navegador (sin servidor): pruebas y uso sin la API. ⚠️ El login local no es seguridad. */
function LocalUsuariosStoreProvider({ children }: { children: ReactNode }) {
  const [initial, setInitial] = useState<Loaded | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const loadOnce = useRef<Promise<Loaded> | null>(null)

  useEffect(() => {
    let cancelled = false
    loadOnce.current ??= Promise.all([usersRepository.load(), credentialsRepository.load()]).then(([users, credentials]) => ({ users, credentials }))
    loadOnce.current
      .then((r) => !cancelled && setInitial(r))
      .catch((err: unknown) => !cancelled && setLoadError(err instanceof Error ? err.message : String(err)))
    return () => {
      cancelled = true
    }
  }, [])

  if (loadError) return <p className="p-8 text-sm text-danger-ink">No se pudieron cargar los usuarios: {loadError}</p>
  if (!initial) {
    return (
      <p className="p-8 text-sm text-ink-secondary" role="status">
        Cargando…
      </p>
    )
  }
  return <LoadedUsuarios initial={initial}>{children}</LoadedUsuarios>
}

function LoadedUsuarios({ initial, children }: { initial: Loaded; children: ReactNode }) {
  const toast = useToast()
  const { categories } = useTaxonomy()
  const [data, setData] = useState<UsersData>(initial.users.data)
  const current = useRef(data)
  const [creds, setCreds] = useState<Credential[]>(initial.credentials)
  const currentCreds = useRef(creds)
  const [session, setSession] = useState<StoredSession | null>(() => {
    const s = readUiPref(SESSION_PREF, isSession)
    return sessionAlive(s) ? s : null
  })
  const [viewAsId, setViewAsId] = useState<string | null>(() => readUiPref(VIEW_AS_PREF, isId))
  const fails = useRef({ count: 0, until: 0 })
  const warned = useRef(false)

  useEffect(() => {
    if (warned.current) return
    warned.current = true
    if (initial.users.status === 'invalid') toast.error(`${initial.users.reason} Se cargaron los usuarios de ejemplo.`)
    const m = lastUsersMigration()
    if (m?.notesConverted) toast.info(`Los autores de las notas pasaron a ser usuarios (${m.createdUsers} nuevos, solo firma).${m.review ? ` Hay ${m.review} posibles duplicados para revisar en Usuarios.` : ''} Se guardó una copia previa en Respaldo de datos.`)
    if (m?.errors.length) toast.error(`La conversión de autores a usuarios tuvo problemas: ${m.errors[0]}`)
  }, [initial, toast])

  const credById = useMemo(() => new Map(creds.map((c) => [c.userId, c])), [creds])

  // Quien inició sesión: tiene que seguir pudiendo entrar (si lo bloquearon o le quitaron la contraseña, sale).
  const authUser = useMemo(() => {
    if (!session) return null
    const u = data.users.find((x) => x.id === session.userId)
    return u && mayLogIn(u, credById) ? u : null
  }, [session, data.users, credById])

  // Sin ningún propietario que pueda entrar: primer uso (o datos importados de otro navegador).
  const setupCandidates = useMemo(() => data.users.filter((u) => u.role === 'propietario' && u.email && u.status !== 'bloqueado'), [data.users])
  const needsSetup = !setupCandidates.some((u) => credById.has(u.id))

  const commit = useCallback(
    async (next: UsersData) => {
      try {
        await usersRepository.save({ users: next.users, roles: next.roles, review: next.review })
        current.current = next
        setData(next)
        return true
      } catch (err) {
        toast.error(`No se pudo guardar en este navegador: ${err instanceof Error ? err.message : String(err)}.`)
        return false
      }
    },
    [toast],
  )

  const commitCreds = useCallback(
    async (next: Credential[]) => {
      try {
        await credentialsRepository.save(next)
        currentCreds.current = next
        setCreds(next)
        return true
      } catch (err) {
        toast.error(`No se pudo guardar la contraseña en este navegador: ${err instanceof Error ? err.message : String(err)}.`)
        return false
      }
    },
    [toast],
  )

  const startSession = useCallback((userId: string) => {
    const s = newSession(userId)
    writeUiPref(SESSION_PREF, s)
    writeUiPref(VIEW_AS_PREF, null)
    setViewAsId(null)
    setSession(s)
  }, [])

  // --- Usuarios ---
  const canManage = Boolean(authUser) && rolePermissions(data.roles, authUser!.role).includes('usuarios.gestionar')

  const saveUser = useCallback<UsuariosStore['saveUser']>(
    async (u) => {
      const d = current.current
      const now = new Date().toISOString()
      // Se valida lo que se escribió (la normalización descartaría en silencio un mail inválido).
      const typed = { ...u, name: u.name.trim(), email: u.email.trim().toLowerCase(), photo: (u.photo ?? '').trim(), photoAlt: (u.photoAlt ?? '').trim(), bio: u.bio.trim() }
      const prev = d.users.find((x) => x.id === typed.id)
      // Sin permiso de administrar usuarios, solo se editan los datos propios (no perfil, estado ni secciones).
      if (!canManage && (!authUser || typed.id !== authUser.id || !prev || prev.role !== typed.role || prev.status !== typed.status || prev.categoryIds.join() !== typed.categoryIds.join())) {
        return { ok: false, errors: { role: 'Tu perfil no permite cambiar estos datos.' } }
      }
      const errors = validateUser(typed, d.users, authUser)
      if (Object.keys(errors).length) return { ok: false, errors }
      const clean = normalizeUser({ ...typed, updatedAt: now }, now)
      if (!clean) return { ok: false, errors: { name: 'Faltan datos del usuario.' } }
      const ok = await commit({ ...d, users: prev ? d.users.map((x) => (x.id === clean.id ? clean : x)) : [...d.users, clean] })
      return ok ? { ok: true } : { ok: false, errors: {} }
    },
    [commit, authUser, canManage],
  )

  const deleteUser = useCallback<UsuariosStore['deleteUser']>(
    async (id) => {
      const d = current.current
      const user = d.users.find((u) => u.id === id)
      if (!user) return { ok: false, error: 'Ese usuario ya no existe.' }
      if (!canManage) return { ok: false, error: 'Tu perfil no permite eliminar usuarios.' }
      const problem = deleteProblem(user, d.users, authUser)
      if (problem) return { ok: false, error: problem }
      const ok = await commit({ ...d, users: d.users.filter((u) => u.id !== id), review: d.review.filter((r) => !r.ids.includes(id)) })
      if (ok && currentCreds.current.some((c) => c.userId === id)) await commitCreds(currentCreds.current.filter((c) => c.userId !== id))
      return ok ? { ok: true } : { ok: false, error: 'No se pudo guardar.' }
    },
    [commit, commitCreds, authUser, canManage],
  )

  const setRolePermissions = useCallback<UsuariosStore['setRolePermissions']>(
    async (role, permissions) => {
      if (role === 'propietario' || !ROLE_ORDER.includes(role) || !canManage) return false
      const d = current.current
      return commit({ ...d, roles: { ...d.roles, [role]: ALL_PERMISSIONS.filter((p) => permissions.includes(p)) } })
    },
    [commit, canManage],
  )

  const dismissReview = useCallback<UsuariosStore['dismissReview']>(async (reviewId) => commit({ ...current.current, review: current.current.review.filter((r) => r.id !== reviewId) }), [commit])

  const ensureDemo = useCallback(async () => {
    const d = current.current
    const ids = new Set(d.users.map((u) => u.id))
    const emails = new Set(d.users.map((u) => u.email).filter(Boolean))
    // Los de ejemplo que falten (si su mail ya lo usa otro, quedan como solo firma).
    const missing = createDemoUsers()
      .filter((u) => !ids.has(u.id))
      .map((u) => (emails.has(u.email) ? { ...u, email: '' } : u))
    if (missing.length) await commit({ ...d, users: [...d.users, ...missing] })
  }, [commit])

  // --- Inicio de sesión ---
  const login = useCallback<AuthState['login']>(
    async (email, password) => {
      const now = Date.now()
      if (fails.current.until > now) return { ok: false, error: `Demasiados intentos. Probá de nuevo en ${Math.ceil((fails.current.until - now) / 1000)} segundos.` }
      const d = current.current
      const target = email.trim().toLowerCase()
      const user = d.users.find((u) => u.email && u.email === target)
      const cred = user ? currentCreds.current.find((c) => c.userId === user.id) : undefined
      // Se verifica igual aunque el mail no exista, y el mensaje es el mismo: no revela quién tiene cuenta.
      const ok = cred ? await verifyPassword(cred, password) : (await verifyPassword({ userId: '', algo: 'pbkdf2-sha256', iterations: 600_000, salt: 'AAAAAAAAAAAAAAAAAAAAAA==', hash: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', mustChange: false, updatedAt: '' }, password), false)
      if (!ok || !user) {
        fails.current.count++
        if (fails.current.count >= MAX_FAILS) fails.current = { count: 0, until: Date.now() + LOCK_MS }
        return { ok: false, error: LOGIN_FAIL }
      }
      if (user.status === 'bloqueado') return { ok: false, error: 'Tu usuario está bloqueado. Hablá con quien administra el CMS.' }
      fails.current = { count: 0, until: 0 }
      // Primer ingreso de alguien invitado: pasa a activo.
      if (user.status === 'invitado') {
        const now2 = new Date().toISOString()
        await commit({ ...d, users: d.users.map((u) => (u.id === user.id ? { ...u, status: 'activo', updatedAt: now2 } : u)) })
      }
      startSession(user.id)
      return { ok: true }
    },
    [commit, startSession],
  )

  const setupOwner = useCallback<AuthState['setupOwner']>(
    async (userId, password) => {
      const owner = setupCandidates.find((u) => u.id === userId)
      if (!needsSetup || !owner) return { ok: false, error: 'El acceso ya está configurado: iniciá sesión.' }
      const problem = passwordProblem(password, owner)
      if (problem) return { ok: false, error: problem }
      const cred = await hashPassword(owner.id, password, false)
      if (!(await commitCreds([...currentCreds.current.filter((c) => c.userId !== owner.id), cred]))) return { ok: false, error: 'No se pudo guardar.' }
      if (owner.status !== 'activo') await commit({ ...current.current, users: current.current.users.map((u) => (u.id === owner.id ? { ...u, status: 'activo' } : u)) })
      startSession(owner.id)
      return { ok: true }
    },
    [needsSetup, setupCandidates, commitCreds, commit, startSession],
  )

  const logout = useCallback(() => {
    writeUiPref(SESSION_PREF, null)
    writeUiPref(VIEW_AS_PREF, null)
    setViewAsId(null)
    setSession(null)
  }, [])

  const changePassword = useCallback<AuthState['changePassword']>(
    async (currentPw, next) => {
      if (!authUser) return { ok: false, error: 'Iniciá sesión de nuevo.' }
      const cred = currentCreds.current.find((c) => c.userId === authUser.id)
      if (!cred || !(await verifyPassword(cred, currentPw))) return { ok: false, error: 'La contraseña actual no es correcta.' }
      const problem = passwordProblem(next, authUser)
      if (problem) return { ok: false, error: problem }
      if (await verifyPassword(cred, next)) return { ok: false, error: 'Elegí una contraseña distinta de la actual.' }
      const fresh = await hashPassword(authUser.id, next, false)
      return (await commitCreds(currentCreds.current.map((c) => (c.userId === authUser.id ? fresh : c)))) ? { ok: true } : { ok: false, error: 'No se pudo guardar.' }
    },
    [authUser, commitCreds],
  )

  const setTemporaryPassword = useCallback<AuthState['setTemporaryPassword']>(
    async (userId, password): Promise<AuthResult> => {
      const d = current.current
      const user = d.users.find((u) => u.id === userId)
      if (!user) return { ok: false, error: 'Ese usuario ya no existe.' }
      if (!canManage) return { ok: false, error: 'Tu perfil no permite cambiar contraseñas de otros.' }
      if (authUser && user.id === authUser.id) return { ok: false, error: 'Tu contraseña se cambia en Mis datos.' }
      if (user.role === 'propietario' && authUser?.role !== 'propietario') return { ok: false, error: 'Solo un propietario puede cambiar el acceso de otro propietario.' }
      if (!password) return (await commitCreds(currentCreds.current.filter((c) => c.userId !== userId))) ? { ok: true } : { ok: false, error: 'No se pudo guardar.' }
      if (!user.email) return { ok: false, error: 'Para darle acceso, primero cargale un mail.' }
      const problem = passwordProblem(password, user)
      if (problem) return { ok: false, error: problem }
      const cred = await hashPassword(user.id, password, true)
      return (await commitCreds([...currentCreds.current.filter((c) => c.userId !== userId), cred])) ? { ok: true } : { ok: false, error: 'No se pudo guardar.' }
    },
    [authUser, canManage, commitCreds],
  )

  const hasPassword = useCallback((userId: string) => credById.has(userId), [credById])

  // --- Vista previa de permisos (“Ver como”), solo para quien administra usuarios ---
  const viewAs = useCallback((userId: string | null) => {
    setViewAsId(userId)
    writeUiPref(VIEW_AS_PREF, userId)
  }, [])

  const usersById = useMemo(() => new Map(data.users.map((u) => [u.id, u])), [data.users])
  const store = useMemo<UsuariosStore>(
    () => ({ users: data.users, roles: data.roles, review: data.review, usersById, saveUser, deleteUser, setRolePermissions, dismissReview, ensureDemo }),
    [data, usersById, saveUser, deleteUser, setRolePermissions, dismissReview, ensureDemo],
  )
  const status: AuthState['status'] = authUser ? 'in' : needsSetup ? 'setup' : 'anon'
  const auth = useMemo<AuthState>(
    () => ({ status, user: authUser, mustChange: Boolean(authUser && credById.get(authUser.id)?.mustChange), setupCandidates, hasPassword, login, setupOwner, logout, changePassword, setTemporaryPassword }),
    [status, authUser, credById, setupCandidates, hasPassword, login, setupOwner, logout, changePassword, setTemporaryPassword],
  )
  const access = useMemo<AccessState | null>(() => {
    if (!authUser) return null
    const own = accessFor(authUser, data, categories)
    const manager = accessCan(own, 'usuarios.gestionar')
    const other = manager && viewAsId && viewAsId !== authUser.id ? data.users.find((u) => u.id === viewAsId && canSignIn(u)) : undefined
    const a = other ? accessFor(other, data, categories) : own
    return { ...a, viewAs, viewingAs: Boolean(other), can: (p) => a.permissions.has(p) }
  }, [authUser, viewAsId, data, categories, viewAs])

  return (
    <UsuariosContext.Provider value={store}>
      <AuthContext.Provider value={auth}>
        <AccessContext.Provider value={access}>{children}</AccessContext.Provider>
      </AuthContext.Provider>
    </UsuariosContext.Provider>
  )
}
