// Calendario de próximas publicaciones (Inicio): funciones puras, sin React, sobre las notas que ya
// tiene el panel. Una nota programada con fecha futura es «lo próximo a publicar».
import type { Note } from '../contenidos/types'

/** Clave de un día en hora local (yyyy-mm-dd). No se usa UTC: una nota de las 23:00 debe caer en su día. */
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * Notas programadas cuya fecha todavía no llegó, agrupadas por día local y ordenadas por hora.
 * Las programadas que ya pasaron cuentan como publicadas (ver `effectiveStatus`) y no entran.
 */
export function scheduledByDay(notes: Note[], now = Date.now()): Map<string, Note[]> {
  const out = new Map<string, Note[]>()
  for (const note of notes) {
    if (note.status !== 'programada') continue
    const t = Date.parse(note.date)
    if (Number.isNaN(t) || t <= now) continue
    const key = dayKey(new Date(t))
    const list = out.get(key)
    if (list) list.push(note)
    else out.set(key, [note])
  }
  for (const list of out.values()) list.sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
  return out
}

export interface CalendarCell {
  /** yyyy-mm-dd del día. */
  key: string
  /** Número de día del mes. */
  day: number
  /** false en los días que completan la grilla y son de otro mes. */
  inMonth: boolean
  isToday: boolean
  notes: Note[]
}

/**
 * Grilla de un mes: 6 semanas de 7 días, empezando el lunes (como en el calendario local), con las
 * notas de cada día. Seis semanas fijas para que el alto no cambie al pasar de mes.
 */
export function monthGrid(year: number, month: number, byDay: Map<string, Note[]>, today = new Date()): CalendarCell[] {
  const first = new Date(year, month, 1)
  const offset = (first.getDay() + 6) % 7 // lunes = 0, domingo = 6
  const start = new Date(year, month, 1 - offset)
  const todayKey = dayKey(today)
  const cells: CalendarCell[] = []
  for (let i = 0; i < 42; i++) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
    const key = dayKey(date)
    cells.push({ key, day: date.getDate(), inMonth: date.getMonth() === month, isToday: key === todayKey, notes: byDay.get(key) ?? [] })
  }
  return cells
}

/** Mes anterior o siguiente, como par año/mes (0-11). */
export function addMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month + delta, 1)
  return { year: d.getFullYear(), month: d.getMonth() }
}
