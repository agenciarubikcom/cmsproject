// Campos con herencia (ADR 0010): muestran si el valor se hereda (y de dónde) o si está
// personalizado, con un botón para volver a heredar. Vacío = hereda.
import { RotateCcw } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Select, TextInput } from '../../../components/ui/Field'
import { HEX, normalizeHex } from '../../../lib/color'
import type { StyleSource } from '../styles'

function Label({ id, label, custom, from, onReset }: { id: string; label: string; custom: boolean; from?: StyleSource; onReset: () => void }) {
  return (
    <div className="mb-1 flex items-center justify-between gap-2">
      <label htmlFor={id} className="text-xs font-semibold text-ink-2">
        {label}
      </label>
      {custom ? (
        <button type="button" onClick={onReset} className="inline-flex items-center gap-1 rounded px-1 text-[11px] font-medium text-primary hover:bg-primary-soft" data-testid={`${id}-reset`} title="Volver a heredar">
          <RotateCcw className="size-3" aria-hidden /> Personalizado · heredar
        </button>
      ) : (
        <span className="text-[11px] text-ink-secondary" data-testid={`${id}-inherited`}>
          Hereda{from ? ` de ${from}` : ''}
        </span>
      )}
    </div>
  )
}

function HexText({ id, initial, onCommit }: { id: string; initial: string; onCommit: (v: string) => void }) {
  const [text, setText] = useState(initial)
  return (
    <TextInput
      id={id}
      data-testid={id}
      value={text}
      spellCheck={false}
      maxLength={7}
      onChange={(e) => {
        setText(e.target.value)
        const v = normalizeHex(e.target.value)
        if (HEX.test(v) && e.target.value.length >= 4) onCommit(v.toLowerCase())
      }}
      onBlur={() => setText(initial)}
      className="h-9 font-mono text-xs uppercase"
    />
  )
}

export function InheritColor({ id, label, value, inherited, onChange }: { id: string; label: string; value: string | undefined; inherited: { value: string; from: StyleSource }; onChange: (v: string | undefined) => void }) {
  const shown = value ?? inherited.value
  const commit = (v: string) => {
    // Elegir el mismo color que se hereda no lo “personaliza”.
    if (value === undefined && v.toLowerCase() === inherited.value.toLowerCase()) return
    onChange(v)
  }
  return (
    <div>
      <Label id={id} label={label} custom={value !== undefined} from={inherited.from} onReset={() => onChange(undefined)} />
      <div className="flex items-center gap-2">
        <input type="color" value={HEX.test(shown) ? shown : '#000000'} onChange={(e) => commit(e.target.value)} aria-label={`${label}: selector de color`} className="h-9 w-11 shrink-0 cursor-pointer rounded-md border-0 bg-white p-1 ring-1 ring-line ring-inset" />
        <HexText key={shown} id={id} initial={shown} onCommit={commit} />
      </div>
    </div>
  )
}

export function InheritNumber({
  id,
  label,
  value,
  inherited,
  onChange,
  range,
  unit = 'px',
}: {
  id: string
  label: string
  value: number | undefined
  inherited: { value: number; from: StyleSource }
  onChange: (v: number | undefined) => void
  range: readonly [number, number, number]
  unit?: string
}) {
  const [min, max, step] = range
  return (
    <div>
      <Label id={id} label={label} custom={value !== undefined} from={inherited.from} onReset={() => onChange(undefined)} />
      <div className="flex items-center gap-1.5">
        <TextInput
          id={id}
          data-testid={id}
          type="number"
          min={min}
          max={max}
          step={step}
          value={value ?? ''}
          placeholder={String(inherited.value)}
          onChange={(e) => onChange(e.target.value === '' || !Number.isFinite(e.target.valueAsNumber) ? undefined : e.target.valueAsNumber)}
          className="h-9 text-xs"
        />
        {unit && <span className="text-[11px] text-ink-secondary">{unit}</span>}
      </div>
    </div>
  )
}

export function InheritSelect<T extends string>({
  id,
  label,
  value,
  inherited,
  options,
  onChange,
}: {
  id: string
  label: string
  value: T | undefined
  inherited: { value: T; from: StyleSource }
  options: Array<{ value: T; label: string }>
  onChange: (v: T | undefined) => void
}) {
  const name = (v: T) => options.find((o) => o.value === v)?.label ?? v
  return (
    <div>
      <Label id={id} label={label} custom={value !== undefined} from={inherited.from} onReset={() => onChange(undefined)} />
      <Select id={id} data-testid={id} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : (e.target.value as T))} className="h-9 text-xs">
        <option value="">Heredar ({name(inherited.value)})</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </div>
  )
}

/** Grupo plegable del panel de propiedades. */
export function PanelGroup({ title, children, defaultOpen = true, testId }: { title: string; children: ReactNode; defaultOpen?: boolean; testId?: string }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="border-t border-line-soft" data-testid={testId}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-bold tracking-wide text-ink uppercase hover:bg-hover">
        {title}
        <span aria-hidden className="text-ink-secondary">
          {open ? '−' : '+'}
        </span>
      </button>
      {open && <div className="space-y-3 px-4 pb-4">{children}</div>}
    </section>
  )
}
