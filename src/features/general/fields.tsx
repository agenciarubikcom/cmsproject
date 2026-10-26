// Campos del módulo General conectados al borrador por ruta ('identity.name', 'theme.light.primary'…).
// Reutilizan Field, TextInput, Select y Checkbox del sistema de componentes del CMS.
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { ColorInput } from '../../components/ui/ColorInput'
import { ImageInput } from '../../components/ui/ImageInput'
import type { ImageRules } from '../../lib/imageSafety'
import { Button, IconButton } from '../../components/ui/Button'
import { Checkbox, Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { uid } from '../../lib/ids'
import { getAt, setAt, useField } from './useField'
import { useSettings } from './settingsStoreContext'
import type { LinkItem, SiteSettings } from './types'

type Path = string

const describedBy = (id: string, error?: string) => (error ? `${id}-error` : undefined)

export function TextField({ path, label, hint, placeholder, type = 'text', maxLength, spellCheck }: { path: Path; label: string; hint?: ReactNode; placeholder?: string; type?: string; maxLength?: number; spellCheck?: boolean }) {
  const f = useField<string>(path)
  return (
    <Field label={label} htmlFor={f.id} error={f.error} hint={hint} aside={maxLength ? <span className="text-xs text-ink-secondary tabular-nums">{f.value.length}/{maxLength}</span> : undefined}>
      <TextInput id={f.id} type={type} value={f.value} placeholder={placeholder} spellCheck={spellCheck} onChange={(e) => f.set(e.target.value)} aria-invalid={Boolean(f.error)} aria-describedby={describedBy(f.id, f.error)} />
    </Field>
  )
}

export function TextAreaField({ path, label, hint, maxLength, rows = 3 }: { path: Path; label: string; hint?: ReactNode; maxLength?: number; rows?: number }) {
  const f = useField<string>(path)
  return (
    <Field label={label} htmlFor={f.id} error={f.error} hint={hint} aside={maxLength ? <span className="text-xs text-ink-secondary tabular-nums">{f.value.length}/{maxLength}</span> : undefined}>
      <TextArea id={f.id} rows={rows} value={f.value} onChange={(e) => f.set(e.target.value)} aria-invalid={Boolean(f.error)} aria-describedby={describedBy(f.id, f.error)} />
    </Field>
  )
}

export function NumberField({ path, label, hint, min, max, step = 1, unit }: { path: Path; label: string; hint?: ReactNode; min: number; max: number; step?: number; unit?: string }) {
  const f = useField<number>(path)
  return (
    <Field label={label} htmlFor={f.id} error={f.error} hint={hint ?? `Entre ${min} y ${max}${unit ? ` ${unit}` : ''}.`}>
      <div className="flex items-center gap-2">
        <TextInput
          id={f.id}
          type="number"
          min={min}
          max={max}
          step={step}
          value={Number.isFinite(f.value) ? f.value : ''}
          onChange={(e) => f.set(e.target.valueAsNumber)}
          aria-invalid={Boolean(f.error)}
          aria-describedby={describedBy(f.id, f.error)}
          className="w-28"
        />
        {unit && <span className="text-xs text-ink-secondary">{unit}</span>}
      </div>
    </Field>
  )
}

export function SelectField({ path, label, hint, options }: { path: Path; label: string; hint?: ReactNode; options: Array<{ value: string | number; label: string }> }) {
  const f = useField<string | number>(path)
  return (
    <Field label={label} htmlFor={f.id} error={f.error} hint={hint}>
      <Select id={f.id} value={String(f.value)} onChange={(e) => f.set(typeof f.value === 'number' ? Number(e.target.value) : e.target.value)} aria-invalid={Boolean(f.error)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </Field>
  )
}

export function ToggleField({ path, label }: { path: Path; label: string }) {
  const f = useField<boolean>(path)
  return <Checkbox id={f.id} label={label} checked={f.value} onChange={(e) => f.set(e.target.checked)} />
}

/** Selector de color + HEX editable, conectado al borrador. */
export function ColorField({ path, label, hint }: { path: Path; label: string; hint?: string }) {
  const f = useField<string>(path)
  return <ColorInput id={f.id} label={label} value={f.value} onChange={f.set} error={f.error} hint={hint} />
}

const IMAGE_RULES: Record<'logo' | 'favicon' | 'social', ImageRules> = {
  logo: { formats: ['svg', 'png', 'jpeg', 'webp'], maxBytes: 300_000 },
  favicon: { formats: ['png', 'svg', 'ico'], maxBytes: 100_000 },
  social: { formats: ['png', 'jpeg', 'webp'], maxBytes: 500_000 },
}

/** Imagen por archivo o URL https (ImageInput), conectada al borrador. */
export function ImageSourceField({ path, label, kind, hint, previewClass }: { path: Path; label: string; kind: keyof typeof IMAGE_RULES; hint?: string; previewClass?: string }) {
  const f = useField<string>(path)
  return <ImageInput id={f.id} label={label} value={f.value} onChange={f.set} rules={IMAGE_RULES[kind]} error={f.error} hint={hint} previewClass={previewClass} />
}

/** Lista de enlaces (texto + destino) con agregar, quitar y reordenar. */
export function LinkListEditor({ path, label, addLabel = 'Agregar enlace', max = 12 }: { path: Path; label: string; addLabel?: string; max?: number }) {
  const { draft, update, errors } = useSettings()
  const list = (getAt(draft, path) as LinkItem[]) ?? []
  const set = (next: LinkItem[]) => update((d: SiteSettings) => setAt(d, path, next))
  const move = (i: number, delta: -1 | 1) => {
    const next = [...list]
    const [it] = next.splice(i, 1)
    next.splice(i + delta, 0, it)
    set(next)
  }
  return (
    <fieldset className="space-y-2" data-testid={`links-${path}`}>
      <legend className="mb-1 text-label font-semibold text-ink">{label}</legend>
      {list.length === 0 && <p className="text-xs text-ink-secondary">Sin enlaces.</p>}
      {list.map((l, i) => {
        const base = `${path}.${i}`
        return (
          <div key={l.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] items-start gap-2">
            <div>
              <TextInput value={l.label} placeholder="Texto" aria-label={`Texto del enlace ${i + 1}`} onChange={(e) => set(list.map((x) => (x.id === l.id ? { ...x, label: e.target.value } : x)))} aria-invalid={Boolean(errors[`${base}.label`])} className="h-9" />
              {errors[`${base}.label`] && <p className="mt-0.5 text-xs text-danger-ink">{errors[`${base}.label`]}</p>}
            </div>
            <div>
              <TextInput value={l.url} placeholder="/seccion, https://…, mailto:…" aria-label={`Destino del enlace ${i + 1}`} onChange={(e) => set(list.map((x) => (x.id === l.id ? { ...x, url: e.target.value } : x)))} aria-invalid={Boolean(errors[`${base}.url`])} className="h-9 text-xs" spellCheck={false} />
              {errors[`${base}.url`] && <p className="mt-0.5 text-xs text-danger-ink">{errors[`${base}.url`]}</p>}
            </div>
            <div className="flex">
              <IconButton label={`Subir ${l.label || 'enlace'}`} disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp className="size-4" />
              </IconButton>
              <IconButton label={`Bajar ${l.label || 'enlace'}`} disabled={i === list.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown className="size-4" />
              </IconButton>
              <IconButton label={`Quitar ${l.label || 'enlace'}`} onClick={() => set(list.filter((x) => x.id !== l.id))}>
                <Trash2 className="size-4" />
              </IconButton>
            </div>
          </div>
        )
      })}
      {errors[path] && <p className="text-xs text-danger-ink">{errors[path]}</p>}
      <Button size="sm" variant="ghost" disabled={list.length >= max} onClick={() => set([...list, { id: uid('enlace'), label: '', url: '' }])}>
        <Plus className="size-3.5" aria-hidden /> {addLabel}
      </Button>
    </fieldset>
  )
}

/** Tarjeta de formulario con título. */
export function FormCard({ title, description, children, testId }: { title: string; description?: string; children: ReactNode; testId?: string }) {
  return (
    <section className="rounded-lg border border-line bg-surface p-5" aria-label={title} data-testid={testId}>
      <h2 className="text-sm font-semibold text-ink">{title}</h2>
      {description && <p className="mt-0.5 text-xs text-ink-secondary">{description}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  )
}
