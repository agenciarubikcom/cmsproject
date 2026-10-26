// Traducción de nombres de sección y tag a ids (ADR 0012), para las migraciones de los módulos que
// guardaban textos. Lo implementa la migración de arranque (taxonomy/migration.ts), que crea las
// categorías y los tags que falten. Funciones puras.
import { CONTEXT_VALUE } from '../contenidos/selection'

export interface NameResolver {
  /** Id de la categoría con ese nombre ('' si el nombre está vacío). */
  category(name: string): string
  /** Id del tag con ese nombre ('' si el nombre está vacío). */
  tag(name: string): string
}

type Raw = Record<string, unknown>
const obj = (v: unknown): Raw | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : null)

function mapList(v: unknown, fn: (name: string) => string): unknown {
  if (!Array.isArray(v)) return v
  const out: string[] = []
  for (const x of v) {
    if (typeof x !== 'string') continue
    const id = x === CONTEXT_VALUE ? x : fn(x)
    if (id && !out.includes(id)) out.push(id)
  }
  return out
}

function mapFilterSet(v: unknown, r: NameResolver): unknown {
  const f = obj(v)
  if (!f) return v
  return { ...f, sections: mapList(f.sections, (n) => r.category(n)), tags: mapList(f.tags, (n) => r.tag(n)) }
}

/**
 * Una configuración de selección guardada con nombres → con ids. Los autores siguen por nombre.
 * No toca nada más de la configuración (modo, orden, límite…).
 */
export function selectionNamesToIds(selection: unknown, r: NameResolver): unknown {
  const s = obj(selection)
  if (!s) return selection
  return { ...s, ...(s.include !== undefined ? { include: mapFilterSet(s.include, r) } : {}), ...(s.exclude !== undefined ? { exclude: mapFilterSet(s.exclude, r) } : {}) }
}
