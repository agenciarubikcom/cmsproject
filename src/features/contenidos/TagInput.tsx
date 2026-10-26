import { X } from 'lucide-react'
import { useId, useState, type KeyboardEvent } from 'react'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import { LIMITS } from './catalog'
import { normalizeTag } from './selectors'

interface TagInputProps {
  id: string
  /** Ids de tags (ADR 0012). */
  value: string[]
  onChange: (tagIds: string[]) => void
  invalid?: boolean
  describedBy?: string
}

/**
 * Etiquetas como chips: Enter o coma agregan, Retroceso borra la última, × quita una. Se eligen tags
 * del módulo Tags; si se escribe uno que no existe, se crea con las mismas validaciones de ese módulo.
 */
export function TagInput({ id, value, onChange, invalid, describedBy }: TagInputProps) {
  const { tags, index, createTag } = useTaxonomy()
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const listId = useId()
  const full = value.length >= LIMITS.tags.max
  const suggestions = tags.filter((t) => t.active && !value.includes(t.id)).map((t) => t.name).sort((a, b) => a.localeCompare(b, 'es'))

  const add = async (raw: string) => {
    const name = normalizeTag(raw)
    setText('')
    if (!name || busy) return
    setError(null)
    // Sin duplicados, sin distinguir mayúsculas: si existe, se usa ese tag.
    const existing = tags.find((t) => t.name.toLocaleLowerCase('es') === name.toLocaleLowerCase('es'))
    if (existing) {
      if (!existing.active) {
        setError(`El tag “${existing.name}” está inactivo: activalo en Tags para usarlo.`)
        return
      }
      if (!value.includes(existing.id)) onChange([...value, existing.id])
      return
    }
    setBusy(true)
    const result = await createTag(name)
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    if (!value.includes(result.tag.id)) onChange([...value, result.tag.id])
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      void add(text)
    } else if (e.key === 'Backspace' && !text && value.length > 0) {
      onChange(value.slice(0, -1))
    }
  }

  return (
    <div>
      <div
        className={`flex min-h-10 flex-wrap items-center gap-1.5 rounded-md bg-white px-2 py-1.5 ring-1 ring-inset focus-within:ring-2 focus-within:ring-primary ${invalid ? 'ring-danger' : 'ring-line'}`}
      >
        <ul className="contents" aria-label="Etiquetas agregadas">
          {value.map((tagId) => {
            const tag = index.tags.get(tagId)
            const name = tag?.name ?? '(tag eliminado)'
            return (
              <li key={tagId} className="inline-flex items-center gap-1 rounded-full bg-hover py-0.5 pr-1 pl-2.5 text-xs font-medium text-ink-2" data-tag-id={tagId}>
                {name}
                {tag && !tag.active && <span className="text-[10px] text-ink-secondary">(inactivo)</span>}
                <button
                  type="button"
                  onClick={() => onChange(value.filter((t) => t !== tagId))}
                  aria-label={`Quitar etiqueta ${name}`}
                  className="flex size-4 items-center justify-center rounded-full text-ink-secondary hover:bg-line hover:text-ink"
                >
                  <X className="size-3" aria-hidden />
                </button>
              </li>
            )
          })}
        </ul>
        <input
          id={id}
          value={text}
          list={listId}
          disabled={full || busy}
          onChange={(e) => {
            // Elegir una sugerencia del datalist reemplaza el texto completo: se agrega directamente.
            const next = e.target.value
            const inputType = (e.nativeEvent as InputEvent).inputType
            if (suggestions.includes(next) && (inputType === undefined || inputType === 'insertReplacementText')) void add(next)
            else setText(next)
          }}
          onKeyDown={onKeyDown}
          onBlur={() => text && void add(text)}
          placeholder={full ? `Máximo ${LIMITS.tags.max} etiquetas` : value.length === 0 ? 'Escribí y presioná Enter' : 'Agregar…'}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          maxLength={LIMITS.tag.max}
          className="h-7 min-w-32 flex-1 border-0 bg-transparent px-1 text-sm text-ink placeholder:text-ink-muted no-focus-halo focus:outline-none"
        />
        <datalist id={listId}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>
      {error && (
        <p className="mt-1 text-xs text-danger-ink" role="alert" data-testid="tag-input-error">
          {error}
        </p>
      )}
    </div>
  )
}
