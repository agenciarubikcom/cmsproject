// Línea de tiempo para elegir qué tramo del video repite la promo (ADR 0014).
// La duración la avisa el reproductor de la vista de la promo (sin API de YouTube ni claves). Mientras
// no se conoce, se puede escribir el inicio a mano. El tramo se aplica al soltar, para no recargar el
// reproductor en cada paso del arrastre.
import { useEffect, useRef, useState } from 'react'
import { TextInput } from '../../components/ui/Field'
import { formatClock, parseClock } from './promo'

interface Props {
  /** Duración del video en segundos (undefined: todavía no se conoce). */
  duration?: number
  start: number
  length: number
  onChange: (start: number) => void
}

export function SegmentTimeline({ duration, start, length, onChange }: Props) {
  const [draft, setDraft] = useState(start)
  const [text, setText] = useState(formatClock(start))
  const [textError, setTextError] = useState<string>()
  // Si el inicio cambia desde afuera (por ejemplo, otro enlace), se toma el nuevo.
  const [seen, setSeen] = useState(start)
  if (seen !== start) {
    setSeen(start)
    setDraft(start)
    setText(formatClock(start))
  }

  const known = duration !== undefined
  const max = known ? Math.max(0, Math.floor(duration - length)) : undefined
  const commit = (value: number) => {
    const v = Math.max(0, Math.round(max !== undefined ? Math.min(value, max) : value))
    setDraft(v)
    setText(formatClock(v))
    if (v !== start) onChange(v)
  }
  // Con el teclado se aplica medio segundo después de la última tecla (no recarga en cada paso).
  const keyTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(keyTimer.current), [])
  const commitSoon = (value: number) => {
    window.clearTimeout(keyTimer.current)
    keyTimer.current = window.setTimeout(() => commit(value), 500)
  }
  const pct = (sec: number) => (known && duration ? `${Math.min(100, (sec / duration) * 100)}%` : '0%')
  const label = `${formatClock(draft)} a ${formatClock(draft + length)}`

  return (
    <div className="space-y-2" data-testid="segment-timeline">
      <div className="flex items-baseline justify-between text-[13px]">
        <span className="font-semibold text-ink">Tramo que se repite</span>
        <span className="text-ink-2" data-testid="segment-label">
          {label}
        </span>
      </div>
      {known ? (
        <div>
          {/* El control real es un deslizador nativo (teclado y lectores de pantalla), invisible sobre la barra. */}
          <div className="relative h-8">
            <input
              type="range"
              min={0}
              max={max}
              step={1}
              value={draft}
              onChange={(e) => setDraft(Number(e.target.value))}
              onPointerUp={(e) => commit(Number(e.currentTarget.value))}
              onKeyUp={(e) => commitSoon(Number(e.currentTarget.value))}
              onBlur={(e) => {
                window.clearTimeout(keyTimer.current)
                commit(Number(e.currentTarget.value))
              }}
              className="peer absolute inset-0 z-10 size-full cursor-grab appearance-none opacity-0 active:cursor-grabbing"
              aria-label="Inicio del tramo"
              aria-valuetext={label}
              data-testid="segment-range"
            />
            <div className="absolute inset-0 rounded bg-canvas ring-1 ring-line peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary" aria-hidden>
              <div
                className="absolute inset-y-0 rounded bg-primary-soft ring-2 ring-primary"
                style={{
                  left: pct(draft),
                  width: pct(Math.min(length, duration)),
                }}
                data-testid="segment-window"
              />
            </div>
          </div>
          <div className="mt-1 flex justify-between text-xs text-ink-secondary">
            <span>0:00</span>
            <span>{formatClock(duration)}</span>
          </div>
        </div>
      ) : (
        <p className="text-xs text-ink-secondary" data-testid="segment-waiting">
          La línea de tiempo aparece cuando el video carga en “Así se ve agrupada” (con “reducir movimiento” activado en tu sistema no carga). Mientras tanto podés escribir desde qué segundo empieza.
        </p>
      )}
      <div className="flex items-center gap-2">
        <label htmlFor="field-promoVideoStart" className="shrink-0 text-xs whitespace-nowrap text-ink-2">
          Empieza en
        </label>
        <div className="w-24 shrink-0">
          <TextInput
            id="field-promoVideoStart"
            value={text}
            inputMode="numeric"
            placeholder="0:00"
            onChange={(e) => {
              setText(e.target.value)
              setTextError(undefined)
            }}
            onBlur={() => {
              const v = parseClock(text)
              if (v === null) return setTextError('Escribilo como 1:05 (minutos:segundos).')
              commit(v)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
            aria-invalid={Boolean(textError)}
            aria-describedby={textError ? 'field-promoVideoStart-error' : undefined}
            data-testid="segment-start"
          />
        </div>
        {textError && (
          <span id="field-promoVideoStart-error" className="text-xs text-danger-ink">
            {textError}
          </span>
        )}
      </div>
    </div>
  )
}
