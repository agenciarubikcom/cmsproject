import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'

/** Campos del panel: 36 px de alto, borde de 1 px, foco azul con halo (ADR 0015). */
export const control =
  'block w-full rounded-md border-0 bg-surface px-3 py-2 text-sm text-ink ring-1 ring-inset ring-line placeholder:text-ink-muted hover:ring-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary disabled:bg-canvas disabled:text-ink-muted aria-[invalid=true]:ring-danger'

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  aside,
}: {
  label: string
  hint?: ReactNode
  error?: string
  children: ReactNode
  htmlFor: string
  /** Contenido a la derecha de la etiqueta (p. ej. un contador de caracteres). */
  aside?: ReactNode
  /** Sin efecto desde ADR 0015: todas las etiquetas van en tipo oración (se mantiene por compatibilidad). */
  caps?: boolean
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="block text-label font-semibold text-ink">
          {label}
        </label>
        {aside}
      </div>
      {children}
      {error ? (
        <p className="mt-1 text-xs text-danger-ink" id={`${htmlFor}-error`}>
          {error}
        </p>
      ) : (
        hint && <p className="mt-1 text-xs text-ink-secondary">{hint}</p>
      )}
    </div>
  )
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${control} h-9 ${props.className ?? ''}`} />
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...props} className={`${control} resize-y ${props.className ?? ''}`} />
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${control} h-9 pr-9 ${props.className ?? ''}`} />
}

export function Checkbox({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="flex items-center gap-2 text-sm text-ink-2">
      <input type="checkbox" {...props} className="size-4 rounded border-line accent-primary" />
      {label}
    </label>
  )
}

/** Marca breve (estado, contador). Con `dot`, un punto del color del texto adelante: para estados. */
export function Badge({ children, className = '', dot = false }: { children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={`inline-flex h-6 items-center gap-1.5 rounded-md px-2 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${className}`}>
      {dot && <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  )
}
