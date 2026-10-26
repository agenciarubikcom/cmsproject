// Qué puede hacer la sesión (ADR 0017). Funciones puras que usan las pantallas para ocultar o
// deshabilitar acciones. ⚠️ No es seguridad: el servidor tiene que repetir estos controles.
import type { Category } from '../taxonomy/types'
import { canSignIn, rolePermissions } from './model'
import type { CmsUser, PermissionId, UsersData } from './types'

export interface AccessUser {
  user: CmsUser
  permissions: ReadonlySet<PermissionId>
  /** Categorías donde puede trabajar (con sus subcategorías); null = todas. */
  scope: ReadonlySet<string> | null
}

/** Ids de las categorías elegidas y todas sus subcategorías. */
export function withDescendants(ids: string[], categories: Pick<Category, 'id' | 'parentId'>[]): Set<string> {
  const out = new Set(ids)
  let grew = true
  while (grew) {
    grew = false
    for (const c of categories) {
      if (c.parentId && out.has(c.parentId) && !out.has(c.id)) {
        out.add(c.id)
        grew = true
      }
    }
  }
  return out
}

export function accessFor(user: CmsUser, data: Pick<UsersData, 'roles'>, categories: Pick<Category, 'id' | 'parentId'>[]): AccessUser {
  const permissions = new Set(canSignIn(user) ? rolePermissions(data.roles, user.role) : [])
  return { user, permissions, scope: user.categoryIds.length ? withDescendants(user.categoryIds, categories) : null }
}

export const can = (a: AccessUser, p: PermissionId) => a.permissions.has(p)

/** ¿La sección está dentro de las que puede trabajar? (sin sección: solo si no tiene restricción). */
export function inScope(a: AccessUser, categoryId: string): boolean {
  return !a.scope || (Boolean(categoryId) && a.scope.has(categoryId))
}

interface NoteLike {
  authorId: string
  categoryId: string
  /** Estado guardado: sin permiso de publicar, lo publicado o programado no se toca. */
  status?: string
}

/** Motivo por el que no puede editar la nota, o null si puede. */
export function editNoteProblem(a: AccessUser, note: NoteLike): string | null {
  const own = note.authorId === a.user.id
  if (!can(a, 'contenidos.editar') && !(own && can(a, 'contenidos.crear'))) return own ? 'Tu perfil no permite editar notas.' : 'Tu perfil solo permite editar las notas que firmás.'
  if (!inScope(a, note.categoryId)) return 'La nota es de una sección que no tenés asignada.'
  if (!can(a, 'contenidos.publicar') && (note.status === 'publicada' || note.status === 'programada')) return 'Está publicada o programada y tu perfil no permite publicar: pedile a un editor que la cambie.'
  return null
}

export function canPublishNote(a: AccessUser, note: NoteLike): boolean {
  return can(a, 'contenidos.publicar') && editNoteProblem(a, note) === null
}

export function canDeleteNote(a: AccessUser, note: NoteLike): boolean {
  return can(a, 'contenidos.eliminar') && editNoteProblem(a, note) === null
}
