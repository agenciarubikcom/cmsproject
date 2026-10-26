import { useEffect, useState } from 'react'

/**
 * Hora actual que se actualiza cada `intervalMs`. Sirve para que los estados que dependen del
 * tiempo (p. ej. una nota programada que llega a su fecha) se recalculen sin recargar.
 */
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}
