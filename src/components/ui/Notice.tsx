import { Info } from 'lucide-react'
import type { ReactNode } from 'react'

const TONES = {
  info: 'bg-primary-soft text-primary-hover',
  warning: 'bg-warning-soft text-warning-ink',
}

/** Aviso breve dentro de formularios y modales. */
export function Notice({ tone = 'info', className = '', children, ...rest }: { tone?: keyof typeof TONES; className?: string; children: ReactNode; 'data-testid'?: string }) {
  return (
    <p {...rest} className={`flex items-start gap-1.5 rounded-md p-2 text-xs ${TONES[tone]} ${className}`}>
      <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  )
}
