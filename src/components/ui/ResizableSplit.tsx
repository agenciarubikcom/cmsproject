// Dos columnas con un separador que se arrastra para cambiar el ancho de la lateral (derecha).
// - Mouse, lápiz o dedo: arrastrar el separador. Doble clic: vuelve al ancho original.
// - Teclado (el separador recibe el foco): ← / → de a 32 px (con Mayús, de a 128), Inicio = lo más
//   ancha posible, Fin = lo más angosta, Enter = ancho original.
// El ancho elegido se recuerda en este navegador (preferencia de interfaz, lib/localStore).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useElementWidth } from '../../lib/useElementWidth'
import { readUiPref, writeUiPref } from '../../lib/localStore'

const isWidth = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0

interface Props {
  /** Columna principal (izquierda). Debe ocupar el resto del ancho (`flex-1 min-w-0`). */
  main: ReactNode
  /** Columna lateral (derecha), con el ancho ajustable. */
  side: ReactNode
  /** Nombre de la preferencia guardada. */
  prefName: string
  /** Nombre accesible del separador. */
  label: string
  sideLabel: string
  sideClassName?: string
  /** Ancho inicial como fracción del total, acotado a [minSide, defaultMax]. */
  defaultRatio?: number
  defaultMax?: number
  minSide?: number
  minMain?: number
  testId?: string
}

export function ResizableSplit({ main, side, prefName, label, sideLabel, sideClassName = '', defaultRatio = 0.46, defaultMax = 760, minSide = 320, minMain = 420, testId }: Props) {
  const { ref, width: total } = useElementWidth<HTMLDivElement>(1200)
  const [pref, setPref] = useState<number | null>(() => readUiPref(prefName, isWidth))
  const [dragging, setDragging] = useState(false)
  const start = useRef<{ x: number; width: number } | null>(null)

  const max = Math.max(minSide, total - minMain)
  const clamp = useCallback((w: number) => Math.round(Math.min(max, Math.max(minSide, w))), [max, minSide])
  const fallback = Math.min(defaultMax, Math.max(minSide, Math.round(total * defaultRatio)))
  const width = clamp(pref ?? fallback)

  const commit = (w: number | null) => {
    setPref(w)
    writeUiPref(prefName, w)
  }

  // Mientras se arrastra, el cursor es el del separador en toda la página y no se selecciona texto.
  useEffect(() => {
    if (!dragging) return
    const { cursor, userSelect } = document.body.style
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    return () => {
      document.body.style.cursor = cursor
      document.body.style.userSelect = userSelect
    }
  }, [dragging])

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 128 : 32
    const next =
      e.key === 'ArrowLeft' ? width + step : e.key === 'ArrowRight' ? width - step : e.key === 'Home' ? max : e.key === 'End' ? minSide : e.key === 'Enter' ? null : undefined
    if (next === undefined) return
    e.preventDefault()
    commit(next === null ? null : clamp(next))
  }

  return (
    <div ref={ref} className="flex min-h-0 flex-1" data-testid={testId}>
      {main}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={label}
        aria-controls={`${prefName}-side`}
        aria-valuemin={minSide}
        aria-valuemax={max}
        aria-valuenow={width}
        aria-valuetext={`${width} píxeles`}
        tabIndex={0}
        title="Arrastrá para cambiar el ancho · doble clic: ancho original"
        onKeyDown={onKeyDown}
        onDoubleClick={() => commit(null)}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.preventDefault()
          e.currentTarget.setPointerCapture(e.pointerId)
          start.current = { x: e.clientX, width }
          setDragging(true)
        }}
        onPointerMove={(e) => {
          if (!start.current) return
          setPref(clamp(start.current.width - (e.clientX - start.current.x)))
        }}
        onPointerUp={(e) => {
          if (!start.current) return
          start.current = null
          setDragging(false)
          commit(clamp(width))
          e.currentTarget.releasePointerCapture(e.pointerId)
        }}
        onPointerCancel={() => {
          start.current = null
          setDragging(false)
        }}
        className="group relative z-10 -mx-1 w-2 shrink-0 cursor-col-resize touch-none focus-visible:outline-none"
        data-testid={testId ? `${testId}-handle` : undefined}
      >
        <span
          aria-hidden
          className={`absolute inset-y-0 left-1/2 -translate-x-1/2 transition-[width,background-color] duration-150 ${
            dragging ? 'w-1 bg-primary' : 'w-px bg-line group-hover:w-1 group-hover:bg-primary/60 group-focus-visible:w-1 group-focus-visible:bg-primary'
          }`}
        />
        <span aria-hidden className={`absolute top-1/2 left-1/2 h-8 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${dragging ? 'bg-primary' : 'bg-line group-hover:bg-primary/60'}`} />
      </div>
      <aside id={`${prefName}-side`} aria-label={sideLabel} style={{ width }} className={`flex min-h-0 shrink-0 flex-col ${sideClassName}`}>
        {side}
      </aside>
    </div>
  )
}
