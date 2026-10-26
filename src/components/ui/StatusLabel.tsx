import type { ReactNode } from 'react'

/**
 * Estado como punto de color + texto (ADR 0015). Para listas y tablas: el texto lleva el significado
 * y el punto ayuda a recorrer la columna. Los chips con fondo quedan para marcas sueltas (Badge).
 */
const DOT = {
  neutral: 'bg-ink-muted',
  primary: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
} as const

export type StatusTone = keyof typeof DOT

export function StatusLabel({ tone, children, className = '' }: { tone: StatusTone; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-label font-medium whitespace-nowrap text-ink-2 ${className}`}>
      <span className={`size-2 shrink-0 rounded-full ${DOT[tone]}`} aria-hidden />
      {children}
    </span>
  )
}
