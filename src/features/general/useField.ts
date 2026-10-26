import { useSettings } from './settingsStoreContext'

type Path = string

export function getAt(obj: unknown, path: Path): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o == null ? undefined : (o as Record<string, unknown>)[k]), obj)
}

/** Escribe en una copia (el store ya clona el borrador antes de llamar). */
export function setAt<T>(obj: T, path: Path, value: unknown): T {
  const keys = path.split('.')
  let o = obj as Record<string, unknown>
  keys.slice(0, -1).forEach((k) => {
    o = o[k] as Record<string, unknown>
  })
  o[keys[keys.length - 1]] = value
  return obj
}

/** Valor, error y setter de un campo del borrador. */
export function useField<T>(path: Path): { value: T; error?: string; set: (v: T) => void; id: string } {
  const { draft, update, errors } = useSettings()
  return {
    value: getAt(draft, path) as T,
    error: errors[path],
    set: (v: T) => update((d) => setAt(d, path, v)),
    id: `f-${path.replace(/\./g, '-')}`,
  }
}

