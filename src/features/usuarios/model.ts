// Reglas puras de usuarios y perfiles (ADR 0017): catálogo de permisos, perfiles, normalización y
// validaciones. Sin React: se podrán reutilizar en el servidor.
import type { CmsUser, PermissionId, RoleId, UserReview, UsersData, UserStatus } from './types'

export const USERS_SCHEMA_VERSION = 1

export interface PermissionDef {
  id: PermissionId
  label: string
  help: string
}

/** Catálogo agrupado por módulo (orden de la matriz de Perfiles). */
export const PERMISSION_GROUPS: { module: string; permissions: PermissionDef[] }[] = [
  {
    module: 'Contenidos',
    permissions: [
      { id: 'contenidos.crear', label: 'Crear notas y editar las propias', help: 'Notas que firma la persona.' },
      { id: 'contenidos.editar', label: 'Editar notas de otros', help: 'Y elegir quién firma.' },
      { id: 'contenidos.publicar', label: 'Publicar y programar', help: 'Sin este permiso, las notas quedan en borrador o en revisión.' },
      { id: 'contenidos.eliminar', label: 'Eliminar notas', help: '' },
    ],
  },
  {
    module: 'Portada',
    permissions: [
      { id: 'portada.editar', label: 'Armar portadas', help: 'Modo Contenido: ubicar, cambiar y quitar notas.' },
      { id: 'portada.estructura', label: 'Cambiar la estructura', help: 'Modo Template, regiones y layouts de grillas.' },
    ],
  },
  {
    module: 'Archivos',
    permissions: [
      { id: 'archivos.subir', label: 'Subir archivos', help: 'Imágenes y clips a la biblioteca.' },
      { id: 'archivos.gestionar', label: 'Editar y eliminar archivos', help: '' },
    ],
  },
  {
    module: 'Banners',
    permissions: [
      { id: 'banners.gestionar', label: 'Gestionar posiciones', help: 'Crear, editar, activar y eliminar.' },
      { id: 'banners.codigo', label: 'Código publicitario', help: 'HTML y Ad Manager.' },
    ],
  },
  {
    module: 'Configuración',
    permissions: [
      { id: 'disenos.gestionar', label: 'Diseño de notas y secciones', help: 'Plantillas de la página de una nota y de una sección.' },
      { id: 'modulos.gestionar', label: 'Módulos reutilizables', help: 'Crear y editar las definiciones. Colocarlos depende de Portada y Diseño de notas.' },
      { id: 'modulos.codigo', label: 'Código HTML en módulos', help: 'Cargar o cambiar HTML en una posición (se ejecuta solo en el sitio, aislado).' },
      { id: 'menus.gestionar', label: 'Menús del sitio', help: 'Crear y editar menús y elegir cuál usa cada tipo de página.' },
      { id: 'taxonomia.gestionar', label: 'Categorías y tags', help: '' },
      { id: 'general.gestionar', label: 'General', help: 'Configuración del sitio.' },
      { id: 'datos.gestionar', label: 'Respaldo de datos', help: 'Exportar, importar y recuperar.' },
      { id: 'usuarios.gestionar', label: 'Usuarios y perfiles', help: '' },
      { id: 'sistema.ver', label: 'Estado del sistema', help: 'Base de datos, disco, copias y registro de errores.' },
      { id: 'metricas.ver', label: 'Métricas', help: 'Visitas del sitio y de cada nota.' },
      { id: 'suscripciones.gestionar', label: 'Suscripciones', help: 'Planes, suscripciones de lectores, pagos y eventos.' },
    ],
  },
]

export const ALL_PERMISSIONS: PermissionId[] = PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => p.id))

export const ROLE_ORDER: RoleId[] = ['propietario', 'administrador', 'editor', 'redactor', 'colaborador']

export const ROLES: Record<RoleId, { label: string; description: string; defaults: PermissionId[] }> = {
  propietario: { label: 'Propietario', description: 'Responsable del medio. Tiene todos los permisos, siempre.', defaults: ALL_PERMISSIONS },
  administrador: { label: 'Administrador', description: 'Configura el CMS y gestiona usuarios.', defaults: ALL_PERMISSIONS },
  editor: {
    label: 'Editor',
    description: 'Edita y publica notas de todos, arma portadas y gestiona banners.',
    defaults: ['contenidos.crear', 'contenidos.editar', 'contenidos.publicar', 'contenidos.eliminar', 'portada.editar', 'archivos.subir', 'archivos.gestionar', 'banners.gestionar', 'taxonomia.gestionar', 'metricas.ver'],
  },
  redactor: { label: 'Redactor', description: 'Escribe sus notas y las envía a revisión; sube archivos.', defaults: ['contenidos.crear', 'archivos.subir'] },
  colaborador: { label: 'Colaborador', description: 'Escribe sus notas y las envía a revisión.', defaults: ['contenidos.crear'] },
}

export const STATUS_LABEL: Record<UserStatus, string> = { activo: 'Activo', invitado: 'Invitado', bloqueado: 'Bloqueado' }

export const USER_LIMITS = { name: 80, email: 120, bio: 200, photo: 2048, photoAlt: 150 } as const

export function defaultRoles(): Record<RoleId, PermissionId[]> {
  return Object.fromEntries(ROLE_ORDER.map((r) => [r, [...ROLES[r].defaults]])) as Record<RoleId, PermissionId[]>
}

/** Permisos efectivos de un perfil (Propietario: todos, siempre). */
export function rolePermissions(roles: UsersData['roles'], role: RoleId): PermissionId[] {
  return role === 'propietario' ? ALL_PERMISSIONS : (roles[role] ?? [])
}

/** ¿Puede entrar al CMS (y elegirse en “Ver como”)? Activo y con mail. */
export const canSignIn = (u: Pick<CmsUser, 'email' | 'status'>) => u.status === 'activo' && Boolean(u.email)

const EMAIL = /^[^\s@<>()"]+@[^\s@<>()"]+\.[^\s@<>()"]{2,}$/
const ID = /^[A-Za-z0-9_-]{1,64}$/
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export function normalizeUser(raw: unknown, now: string): CmsUser | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== 'string' || !ID.test(r.id)) return null
  const name = str(r.name, USER_LIMITS.name)
  if (!name) return null
  const email = str(r.email, USER_LIMITS.email).toLowerCase()
  return {
    id: r.id,
    name,
    email: EMAIL.test(email) ? email : '',
    role: ROLE_ORDER.includes(r.role as RoleId) ? (r.role as RoleId) : 'colaborador',
    status: r.status === 'activo' || r.status === 'invitado' || r.status === 'bloqueado' ? r.status : 'activo',
    categoryIds: Array.isArray(r.categoryIds) ? [...new Set(r.categoryIds.filter((c): c is string => typeof c === 'string' && ID.test(c)))].slice(0, 50) : [],
    photo: str(r.photo, USER_LIMITS.photo),
    photoAlt: str(r.photoAlt, USER_LIMITS.photoAlt),
    bio: str(r.bio, USER_LIMITS.bio),
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : now,
  }
}

export function normalizeUsers(raw: unknown, now: string): UsersData | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!Array.isArray(r.users)) return null
  const seen = new Set<string>()
  const users: CmsUser[] = []
  for (const u of r.users) {
    const user = normalizeUser(u, now)
    if (!user || seen.has(user.id)) continue
    seen.add(user.id)
    users.push(user)
  }
  const rawRoles = (r.roles && typeof r.roles === 'object' ? r.roles : {}) as Record<string, unknown>
  const roles = defaultRoles()
  for (const role of ROLE_ORDER) {
    const list = rawRoles[role]
    if (role !== 'propietario' && Array.isArray(list)) roles[role] = ALL_PERMISSIONS.filter((p) => list.includes(p))
  }
  const review: UserReview[] = Array.isArray(r.review)
    ? r.review.filter(
        (v): v is UserReview =>
          Boolean(v) && typeof v === 'object' && typeof (v as UserReview).id === 'string' && Array.isArray((v as UserReview).ids) && (v as UserReview).ids.length === 2 && (v as UserReview).ids.every((id) => seen.has(id)),
      )
    : []
  return { schemaVersion: USERS_SCHEMA_VERSION, users, roles, review }
}

export type UserErrors = Partial<Record<'name' | 'email' | 'role' | 'status' | 'bio' | 'photoAlt', string>>

/**
 * Validación de un usuario al guardarlo. `actor` es quien lo edita (sesión simulada):
 * - nombre obligatorio; mail válido y único (vacío = solo firma, sin acceso);
 * - solo un propietario asigna el perfil Propietario o edita a un propietario;
 * - siempre queda al menos un propietario activo con acceso;
 * - nadie se bloquea ni se quita el acceso a sí mismo.
 */
export function validateUser(user: CmsUser, all: CmsUser[], actor: CmsUser | null): UserErrors {
  const e: UserErrors = {}
  const prev = all.find((u) => u.id === user.id)
  if (!user.name.trim()) e.name = 'Poné el nombre (es el que aparece en la firma).'
  else if (user.name.length > USER_LIMITS.name) e.name = `Hasta ${USER_LIMITS.name} caracteres.`
  if (user.email) {
    if (!EMAIL.test(user.email)) e.email = 'Ese mail no es válido.'
    else if (all.some((u) => u.id !== user.id && u.email && u.email.toLowerCase() === user.email.toLowerCase())) e.email = 'Ya hay un usuario con ese mail.'
  } else if (user.status === 'invitado') e.email = 'Para invitar a alguien hace falta su mail.'
  if (user.bio.length > USER_LIMITS.bio) e.bio = `Hasta ${USER_LIMITS.bio} caracteres.`
  if ((user.photoAlt ?? '').length > USER_LIMITS.photoAlt) e.photoAlt = `Hasta ${USER_LIMITS.photoAlt} caracteres.`
  const actorIsOwner = actor?.role === 'propietario'
  if (!actorIsOwner && (user.role === 'propietario' || prev?.role === 'propietario')) e.role = 'Solo un propietario puede asignar o cambiar el perfil Propietario.'
  if (actor && user.id === actor.id && !canSignIn(user)) e.status = 'No podés bloquear ni quitarte el acceso a vos mismo.'
  if (!e.role && prev?.role === 'propietario' && canSignIn(prev) && (user.role !== 'propietario' || !canSignIn(user))) {
    const others = all.filter((u) => u.id !== user.id && u.role === 'propietario' && canSignIn(u))
    if (others.length === 0) e.role = 'Tiene que quedar al menos un propietario activo con acceso.'
  }
  return e
}

/** ¿Se puede eliminar? (las notas que firma se reasignan antes; ver UsuariosPage). */
export function deleteProblem(user: CmsUser, all: CmsUser[], actor: CmsUser | null): string | null {
  if (actor && user.id === actor.id) return 'No podés eliminar tu propio usuario.'
  if (user.role === 'propietario' && actor?.role !== 'propietario') return 'Solo un propietario puede eliminar a otro propietario.'
  if (user.role === 'propietario' && canSignIn(user) && !all.some((u) => u.id !== user.id && u.role === 'propietario' && canSignIn(u))) return 'Es el único propietario activo.'
  return null
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\(demo\)/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Clave para comparar nombres (sin acentos, mayúsculas ni signos). */
export const nameKey = fold

/** ¿Parecen la misma persona? Mismo nombre comparado sin acentos ni signos, o uno contiene al otro. */
export function looksSamePerson(a: string, b: string): boolean {
  const x = fold(a)
  const y = fold(b)
  if (!x || !y) return false
  if (x === y) return true
  const [short, long] = x.length <= y.length ? [x, y] : [y, x]
  return short.length >= 5 && (long.startsWith(`${short} `) || long.endsWith(` ${short}`))
}

export function filterUsers(users: CmsUser[], { query = '', role = '', status = '' }: { query?: string; role?: RoleId | ''; status?: UserStatus | '' }): CmsUser[] {
  const words = fold(query).split(' ').filter(Boolean)
  return users
    .filter((u) => (!role || u.role === role) && (!status || u.status === status) && words.every((w) => fold(`${u.name} ${u.email}`).includes(w)))
    .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) || a.name.localeCompare(b.name, 'es'))
}

/** Iniciales para el avatar (sin lo que va entre paréntesis, como “(demo)”). */
export function initialsOf(name: string): string {
  return (
    name
      .replace(/\(.*?\)/g, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || '?'
  )
}
