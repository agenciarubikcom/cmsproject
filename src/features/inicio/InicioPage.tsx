// /inicio · Pantalla de arranque del panel: lo último que cargó quien entró, las métricas del sitio y
// un calendario con lo próximo a publicar. Antes el inicio llevaba directo a Portada.
import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, FileText, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { IconButton } from '../../components/ui/Button'
import { MediaImg } from '../../components/ui/MediaImg'
import { Notice } from '../../components/ui/Notice'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusLabel } from '../../components/ui/StatusLabel'
import { buttonClass, surfaceClass } from '../../components/ui/uiStyles'
import { STORAGE_MODE } from '../../lib/api'
import { formatInSiteZone } from '../../lib/dates'
import { useNow } from '../../lib/useNow'
import { NOTE_STATUS } from '../contenidos/catalog'
import { effectiveStatus, formatDateTime } from '../contenidos/selectors'
import { useContenidos } from '../contenidos/contenidosStoreContext'
import type { Note } from '../contenidos/types'
import { fetchMetricsSummary, metricsDayLabel, metricsNumber, type MetricsSummary } from '../metricas/summary'
import { ROLES } from '../usuarios/model'
import { useAccess } from '../usuarios/usuariosStoreContext'
import { addMonth, monthGrid, scheduledByDay } from './calendar'

/** Las últimas notas que cargó quien entró, de la más reciente a la más vieja. */
function MyNotesCard({ notes, userId }: { notes: Note[]; userId: string }) {
  const now = useNow()
  const mine = useMemo(
    () => notes.filter((n) => n.authorId === userId).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).slice(0, 6),
    [notes, userId],
  )
  return (
    <section className={`${surfaceClass} p-4`} aria-labelledby="inicio-mis-notas">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="inicio-mis-notas" className="text-sm font-semibold text-ink">
          Mis últimas noticias
        </h2>
        <Link to={`/contenidos?autor=${userId}`} className="text-sm font-medium text-primary hover:underline" data-testid="inicio-mis-notas-ver">
          Ver todas
        </Link>
      </div>
      {mine.length === 0 ? (
        <p className="text-sm text-ink-secondary" data-testid="inicio-mis-notas-vacio">
          Todavía no cargaste noticias. Cuando escribas una, va a aparecer acá.
        </p>
      ) : (
        <ul className="divide-y divide-line-soft" data-testid="inicio-mis-notas-lista">
          {mine.map((note) => {
            const status = effectiveStatus(note, now)
            return (
              <li key={note.id} className="flex gap-3 py-2.5 first:pt-0 last:pb-0">
                {note.image ? (
                  <MediaImg src={note.image} alt="" sizes="64px" className="mt-0.5 h-10 w-16 shrink-0 rounded object-cover" />
                ) : (
                  <span className="mt-0.5 flex h-10 w-16 shrink-0 items-center justify-center rounded bg-hover text-ink-muted" aria-hidden>
                    <FileText className="size-4" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  {note.volanta && <p className="text-xs font-semibold text-primary">{note.volanta}</p>}
                  <Link to={`/contenidos/${note.id}`} className="line-clamp-2 font-semibold text-ink hover:text-primary hover:underline">
                    {note.title || 'Sin título'}
                  </Link>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-secondary">
                    <StatusLabel tone={NOTE_STATUS[status].tone}>{NOTE_STATUS[status].label}</StatusLabel>
                    <span aria-hidden>·</span>
                    <time dateTime={note.updatedAt}>Actualizada {formatDateTime(note.updatedAt)}</time>
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** Métricas del sitio de los últimos 7 días (ADR 0038): números clave y su gráfico por día. */
function DashboardMetrics() {
  const [data, setData] = useState<MetricsSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    void fetchMetricsSummary(7).then((r) => {
      if (!alive) return
      if (r.ok) setData(r.data)
      else setError(r.error)
    })
    return () => {
      alive = false
    }
  }, [])
  const max = data ? Math.max(1, ...data.byDay.map((d) => d.views)) : 1
  const kpis = data
    ? [
        { label: 'Páginas vistas', value: data.totals.views, hint: 'Últimos 7 días' },
        { label: 'Visitantes', value: data.totals.visitors, hint: 'Lectores distintos por día, sumados' },
        { label: 'Entradas desde afuera', value: data.totals.entries, hint: 'Buscadores, redes y otros sitios' },
      ]
    : []
  return (
    <section className={`${surfaceClass} p-4`} aria-labelledby="inicio-metricas">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="inicio-metricas" className="text-sm font-semibold text-ink">
          Métricas del sitio
        </h2>
        <Link to="/metricas" className="text-sm font-medium text-primary hover:underline" data-testid="inicio-metricas-ver">
          Ver métricas
        </Link>
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger-ink">
          {error}
        </p>
      )}
      {!data && !error && (
        <p className="text-sm text-ink-secondary" role="status">
          Cargando…
        </p>
      )}
      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-3" data-testid="inicio-metricas-totales">
            {kpis.map((k) => (
              <div key={k.label} className="rounded-md bg-canvas/60 p-3">
                <p className="text-xs font-semibold text-ink-2">{k.label}</p>
                <p className="mt-0.5 text-xl font-semibold text-ink tabular-nums">{metricsNumber(k.value)}</p>
                <p className="text-xs text-ink-secondary">{k.hint}</p>
              </div>
            ))}
          </div>
          <div
            className="mt-3 flex h-20 items-end gap-1"
            role="img"
            aria-label={`Páginas vistas por día en los últimos 7 días. Total: ${metricsNumber(data.totals.views)}.`}
          >
            {data.byDay.map((d) => (
              <div key={d.day} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${metricsDayLabel(d.day)}: ${metricsNumber(d.views)} páginas vistas · ${metricsNumber(d.visitors)} visitantes`}>
                <div className="rounded-t-sm bg-ink-2" style={{ height: `${(d.views / max) * 100}%`, minHeight: d.views ? 2 : 0 }} />
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

const WEEKDAYS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do']

/** Calendario del mes con las notas programadas (lo próximo a publicar) y la lista de ese mes. */
function PublishCalendar({ notes }: { notes: Note[] }) {
  const now = useNow()
  const today = useMemo(() => new Date(now), [now])
  const byDay = useMemo(() => scheduledByDay(notes, now), [notes, now])
  const [cursor, setCursor] = useState(() => ({ year: today.getFullYear(), month: today.getMonth() }))
  const cells = useMemo(() => monthGrid(cursor.year, cursor.month, byDay, today), [cursor, byDay, today])
  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleDateString('es-UY', { month: 'long', year: 'numeric' })
  const monthNotes = useMemo(
    () => cells.filter((c) => c.inMonth).flatMap((c) => c.notes).sort((a, b) => Date.parse(a.date) - Date.parse(b.date)),
    [cells],
  )
  const weeks = useMemo(() => Array.from({ length: 6 }, (_, w) => cells.slice(w * 7, w * 7 + 7)), [cells])
  const move = (delta: number) => setCursor((c) => addMonth(c.year, c.month, delta))

  return (
    <section className={`${surfaceClass} h-fit p-4`} aria-labelledby="inicio-calendario">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="inicio-calendario" className="flex items-center gap-1.5 text-sm font-semibold text-ink">
          <CalendarDays className="size-4 text-ink-secondary" aria-hidden />
          Próximas publicaciones
        </h2>
        <div className="flex items-center gap-1">
          <IconButton label="Mes anterior" onClick={() => move(-1)} data-testid="inicio-mes-previo">
            <ChevronLeft className="size-4" />
          </IconButton>
          <span className="min-w-28 text-center text-xs font-semibold text-ink-2 capitalize" data-testid="inicio-mes" aria-live="polite">
            {monthLabel}
          </span>
          <IconButton label="Mes siguiente" onClick={() => move(1)} data-testid="inicio-mes-siguiente">
            <ChevronRight className="size-4" />
          </IconButton>
        </div>
      </div>
      <table className="w-full border-separate border-spacing-0.5" data-testid="inicio-calendario-grilla">
        <caption className="sr-only">Notas programadas de {monthLabel}</caption>
        <thead>
          <tr>
            {WEEKDAYS.map((d) => (
              <th key={d} scope="col" className="pb-1 text-2xs font-semibold text-ink-secondary">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, w) => (
            <tr key={w}>
              {week.map((cell) => (
                <td key={cell.key} className="p-0 align-top">
                  <div className={`flex h-9 flex-col items-center justify-center gap-0.5 rounded-md text-xs ${cell.inMonth ? 'text-ink-2' : 'text-ink-muted'} ${cell.notes.length > 0 ? 'bg-primary-soft font-semibold text-primary-hover' : ''} ${cell.isToday ? 'ring-1 ring-primary ring-inset' : ''}`}>
                    <span aria-hidden>{cell.day}</span>
                    {cell.notes.length > 0 && (
                      <span className="flex gap-0.5">
                        <span className="sr-only">{cell.notes.length === 1 ? '1 nota programada' : `${cell.notes.length} notas programadas`}</span>
                        <span className="flex gap-0.5" aria-hidden>
                          {cell.notes.slice(0, 3).map((n) => (
                            <span key={n.id} className="size-1 rounded-full bg-primary" />
                          ))}
                        </span>
                      </span>
                    )}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 border-t border-line-soft pt-3">
        {monthNotes.length === 0 ? (
          <p className="text-xs text-ink-secondary" data-testid="inicio-calendario-vacio">
            No hay publicaciones programadas este mes.
          </p>
        ) : (
          <ul className="space-y-1.5" data-testid="inicio-calendario-lista">
            {monthNotes.map((n) => {
              const d = new Date(n.date)
              return (
                <li key={n.id} className="flex items-baseline gap-2 text-xs">
                  <time dateTime={n.date} className="shrink-0 font-semibold text-ink-2 tabular-nums">
                    {String(d.getDate()).padStart(2, '0')} · {formatInSiteZone(d, { hour: '2-digit', minute: '2-digit', hour12: false })}
                  </time>
                  <Link to={`/contenidos/${n.id}`} className="min-w-0 truncate text-ink hover:text-primary hover:underline">
                    {n.title || 'Sin título'}
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        <Link to="/contenidos?estado=programada" className="mt-3 inline-block text-xs font-medium text-primary hover:underline">
          Ver todas las programadas
        </Link>
      </div>
    </section>
  )
}

export function InicioPage() {
  const access = useAccess()
  const { notes } = useContenidos()
  const canContenidos = access.can('contenidos.crear') || access.can('contenidos.editar')
  const canMetrics = STORAGE_MODE === 'api' && access.can('metricas.ver')

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        title={`Hola, ${access.user.name}`}
        description={`${ROLES[access.user.role].label} · Este es tu resumen: tus últimas noticias, las métricas del sitio y lo próximo a publicar.`}
        titleTestId="inicio-titulo"
        actions={
          access.can('contenidos.crear') && (
            <Link to="/contenidos/nueva" className={buttonClass('primary')} data-testid="inicio-nueva-noticia">
              <Plus className="size-4" aria-hidden /> Nueva noticia
            </Link>
          )
        }
      />
      <div className="mx-auto max-w-[1200px] space-y-4 p-5 sm:p-6">
        {!canContenidos && !canMetrics ? (
          <Notice>Tu perfil no tiene módulos asignados. Pedile a quien administra los usuarios que te dé acceso a Contenidos o a Métricas.</Notice>
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              {canContenidos && <MyNotesCard notes={notes} userId={access.user.id} />}
              {canMetrics && <DashboardMetrics />}
            </div>
            {canContenidos && <PublishCalendar notes={notes} />}
          </div>
        )}
      </div>
    </div>
  )
}
