// Reglas de la API para categorías, tags y notas (ADR 0023, etapa 2). Funciones puras: usan las mismas
// reglas del panel (taxonomy/model, usuarios/access) y se prueban sin base.
import { SLUG_PATTERN } from '../../src/features/contenidos/selectors'
import { isStoredNote } from '../../src/features/contenidos/shape'
import type { StoredNote } from '../../src/features/contenidos/types'
import { normalizeCategory, normalizeTag, validateCategory, validateTag } from '../../src/features/taxonomy/model'
import type { Category, Tag } from '../../src/features/taxonomy/types'
import { can, canDeleteNote, editNoteProblem, type AccessUser } from '../../src/features/usuarios/access'

/** Lo que cambió entre dos versiones de una nota (sin contar la fecha de modificación). */
function changedKeys(prev: StoredNote, next: StoredNote): Set<string> {
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)])
  keys.delete('updatedAt')
  return new Set([...keys].filter((k) => JSON.stringify((prev as unknown as Record<string, unknown>)[k]) !== JSON.stringify((next as unknown as Record<string, unknown>)[k])))
}

const only = (changed: Set<string>, allowed: string[]) => changed.size > 0 && [...changed].every((k) => allowed.includes(k))

/**
 * ¿Puede guardar este cambio? Igual que el panel: editar requiere poder editar la nota antes y
 * después (autoría, secciones asignadas, publicar). Dos excepciones de mantenimiento, que hace el panel
 * en bloque: quien gestiona categorías y tags reasigna sección y tags al eliminarlos, y quien gestiona
 * usuarios reasigna la firma al eliminar a alguien.
 */
export function noteChangeProblem(a: AccessUser, prev: StoredNote | undefined, next: StoredNote): string | null {
  if (!prev) {
    const problem = editNoteProblem(a, next)
    if (problem) return problem
    return can(a, 'contenidos.crear') || can(a, 'contenidos.editar') ? null : 'Tu perfil no permite crear notas.'
  }
  const changed = changedKeys(prev, next)
  if (changed.size === 0) return null
  if (can(a, 'taxonomia.gestionar') && only(changed, ['categoryId', 'tagIds'])) return null
  if (can(a, 'usuarios.gestionar') && only(changed, ['authorId'])) return null
  return editNoteProblem(a, prev) ?? editNoteProblem(a, next)
}

export function noteDeleteProblem(a: AccessUser, prev: StoredNote): string | null {
  return canDeleteNote(a, prev) ? null : 'Tu perfil no permite eliminar esta nota.'
}

/** Forma, slug y referencias (sección, tags y firma que existan). La validación editorial completa la hace el formulario. */
export function noteDataProblem(n: unknown, refs: { categories: ReadonlySet<string>; tags: ReadonlySet<string>; users: ReadonlySet<string> }): string | null {
  if (!isStoredNote(n)) return 'La noticia no tiene un formato válido.'
  if (!/^[\w-]{1,80}$/.test(n.id)) return 'El id de la noticia no es válido.'
  if (!n.title.trim()) return 'El título es obligatorio.'
  if (typeof n.slug !== 'string' || !SLUG_PATTERN.test(n.slug)) return `El slug de “${n.title}” no es válido.`
  if (n.categoryId && !refs.categories.has(n.categoryId)) return `La sección de “${n.title}” no existe.`
  if (n.authorId && !refs.users.has(n.authorId)) return `Quien firma “${n.title}” ya no existe.`
  if (n.tagIds.some((t) => typeof t !== 'string' || !refs.tags.has(t))) return `Una etiqueta de “${n.title}” no existe.`
  return null
}

export function cleanCategory(raw: unknown, now: string): Category | null {
  return normalizeCategory(raw, now)
}

export function cleanTag(raw: unknown, now: string): Tag | null {
  return normalizeTag(raw, now)
}

/** Errores de un conjunto de categorías y tags ya combinado (slug único, padre, sin ciclos, límites). */
export function taxonomyProblem(categories: Category[], tags: Tag[], changed: { categories: Set<string>; tags: Set<string> }): string | null {
  for (const c of categories.filter((x) => changed.categories.has(x.id))) {
    const e = Object.values(validateCategory(c, categories)).find(Boolean)
    if (e) return `Categoría “${c.name}”: ${e}`
  }
  for (const t of tags.filter((x) => changed.tags.has(x.id))) {
    const e = Object.values(validateTag(t, tags)).find(Boolean)
    if (e) return `Tag “${t.name}”: ${e}`
  }
  return null
}
