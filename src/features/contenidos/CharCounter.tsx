/** Contador de caracteres junto a la etiqueta del campo (guía §8). */
export function CharCounter({ value, max, recommended }: { value: number; max: number; recommended?: number }) {
  const over = value > max
  const long = !over && recommended !== undefined && value > recommended
  const className = over ? 'font-semibold text-danger-ink' : long ? 'font-semibold text-warning-ink' : 'text-ink-secondary'
  const note = over ? ' · supera el máximo' : long ? ' · largo' : ''
  return (
    <span className={`shrink-0 text-[11px] tabular-nums ${className}`}>
      {value}/{recommended ?? max}
      {note}
    </span>
  )
}
