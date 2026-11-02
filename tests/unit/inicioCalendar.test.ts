// Calendario de Inicio: lo próximo a publicar agrupado por día y la grilla del mes (funciones puras).
import { describe, expect, it } from 'vitest'
import { addMonth, dayKey, monthGrid, scheduledByDay } from '../../src/features/inicio/calendar'
import type { Note } from '../../src/features/contenidos/types'

/** Nota mínima para el calendario: solo mira `status` y `date`. */
const nota = (date: Date | string, status: Note['status'] = 'programada'): Note =>
  ({ id: typeof date === 'string' ? date : date.toISOString(), status, date: typeof date === 'string' ? date : date.toISOString() }) as Note

describe('dayKey', () => {
  it('usa el día local, no UTC', () => {
    // 23:30 local sigue siendo el mismo día (en UTC ya sería el siguiente).
    expect(dayKey(new Date(2026, 4, 10, 23, 30))).toBe('2026-05-10')
    expect(dayKey(new Date(2026, 0, 1, 0, 15))).toBe('2026-01-01')
  })
})

describe('scheduledByDay', () => {
  it('agrupa las programadas futuras por día y las ordena por hora', () => {
    const now = new Date(2026, 4, 1, 0, 0).getTime()
    const tarde = nota(new Date(2026, 4, 10, 15, 0))
    const manana = nota(new Date(2026, 4, 10, 9, 0))
    const otroDia = nota(new Date(2026, 4, 11, 8, 0))
    const byDay = scheduledByDay([tarde, manana, otroDia], now)
    expect([...byDay.keys()].sort()).toEqual(['2026-05-10', '2026-05-11'])
    expect(byDay.get('2026-05-10')!.map((n) => n.id)).toEqual([manana.id, tarde.id])
    expect(byDay.get('2026-05-11')).toHaveLength(1)
  })

  it('deja afuera las que ya pasaron y las que no están programadas', () => {
    const now = new Date(2026, 4, 10, 12, 0).getTime()
    const pasada = nota(new Date(2026, 4, 10, 9, 0))
    const futura = nota(new Date(2026, 4, 10, 15, 0))
    const publicada = nota(new Date(2026, 4, 20, 9, 0), 'publicada')
    const byDay = scheduledByDay([pasada, futura, publicada], now)
    expect([...byDay.keys()]).toEqual(['2026-05-10'])
    expect(byDay.get('2026-05-10')!.map((n) => n.id)).toEqual([futura.id])
  })

  it('ignora fechas inválidas', () => {
    expect(scheduledByDay([nota('no-es-fecha')], Date.now()).size).toBe(0)
  })
})

describe('monthGrid', () => {
  it('arma 6 semanas desde el lunes, con el mes marcado y las notas en su día', () => {
    const may = nota(new Date(2026, 4, 10, 15, 0))
    const byDay = scheduledByDay([may], new Date(2026, 4, 1, 0, 0).getTime())
    const cells = monthGrid(2026, 4, byDay, new Date(2026, 4, 10, 12, 0))
    expect(cells).toHaveLength(42)
    // 2026-05-01 es viernes: la grilla arranca el lunes 27 de abril.
    expect(cells[0].key).toBe('2026-04-27')
    expect(cells[3].inMonth).toBe(false)
    expect(cells[4].key).toBe('2026-05-01')
    expect(cells[4].inMonth).toBe(true)
    // 31 días desde el índice 4: el último de mayo es el 34; el 35 ya es junio.
    expect(cells[34].key).toBe('2026-05-31')
    expect(cells[35].inMonth).toBe(false)
    // Un solo “hoy”, con las notas de ese día.
    expect(cells.filter((c) => c.isToday)).toHaveLength(1)
    const hoy = cells.find((c) => c.isToday)!
    expect(hoy.key).toBe('2026-05-10')
    expect(hoy.notes.map((n) => n.id)).toEqual([may.id])
  })
})

describe('addMonth', () => {
  it('avanza y retrocede meses, cambiando de año', () => {
    expect(addMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 })
    expect(addMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 })
    expect(addMonth(2026, 4, 2)).toEqual({ year: 2026, month: 6 })
  })
})
