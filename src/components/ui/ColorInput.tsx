import { useState } from 'react'
import { HEX, normalizeHex } from '../../lib/color'
import { TextInput } from './Field'

interface ColorInputProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  hint?: string
  disabled?: boolean
}

/** Selector de color + HEX editable. El HEX se normaliza al salir del campo (#abc → #aabbcc). */
export function ColorInput({ id, label, value, onChange, error, hint, disabled }: ColorInputProps) {
  const [text, setText] = useState(value)
  const [last, setLast] = useState(value)
  // Si el valor cambia desde afuera (restaurar, descartar), el campo de texto lo sigue.
  if (value !== last) {
    setLast(value)
    setText(value)
  }
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-semibold text-ink">
          {label}
        </label>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={HEX.test(value) ? value : '#000000'}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`${label}: selector de color`}
          disabled={disabled}
          className="h-10 w-12 shrink-0 cursor-pointer rounded-md border-0 bg-white p-1 ring-1 ring-line ring-inset disabled:cursor-not-allowed disabled:opacity-50"
        />
        <TextInput
          id={id}
          value={text}
          spellCheck={false}
          maxLength={7}
          disabled={disabled}
          onChange={(e) => {
            setText(e.target.value)
            const v = normalizeHex(e.target.value)
            if (HEX.test(v) || e.target.value.length >= 7) onChange(HEX.test(v) ? v : e.target.value)
          }}
          onBlur={() => {
            const v = normalizeHex(text)
            onChange(HEX.test(v) ? v : text)
            setText(HEX.test(v) ? v : text)
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className="font-mono text-xs uppercase"
        />
      </div>
      {error ? (
        <p className="mt-1 text-xs text-danger-ink" id={`${id}-error`}>
          {error}
        </p>
      ) : (
        hint && <p className="mt-1 text-xs text-ink-secondary">{hint}</p>
      )}
    </div>
  )
}
