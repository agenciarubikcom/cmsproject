// /metricas · Métricas del sitio (ADR 0038): visitas por día, notas y secciones más leídas, de dónde llegan
// los lectores y desde qué dispositivo. Propias y sin cookies: sumas por día, sin datos personales.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Notice } from '../../components/ui/Notice'
import { PageHeader } from '../../components/ui/PageHeader'
import { surfaceClass, tabClass } from '../../components/ui/uiStyles'
import { api, STORAGE_MODE } from '../../lib/api'
import { useContenidos } from '../contenidos/contenidosStoreContext'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'

type Range = 7 | 30 | 90

interface Summary {
  from: string
  to: string
  totals: { views: number; visitors: number; entries: number }
  byDay: { day: string; views: number; visitors: number }[]
  topNotes: { noteId: string; views: number }[]
  topSections: { categoryId: string; views: number }[]
  referrers: { referrer: 'buscadores' | 'redes' | 'directo' | 'interno' | 'otros'; views: number }[]
  devices: { device: 'celular' | 'tablet' | 'escritorio'; views: number }[]
}

const REFERRER: Record<Summary['referrers'][number]['referrer'], string> = { buscadores: 'Buscadores', redes: 'Redes sociales', directo: 'Directo', otros: 'Otros sitios', interno: 'Desde el propio sitio' }
const DEVICE: Record<Summary['devices'][number]['device'], string> = { celular: 'Celular', tablet: 'Tablet', escritorio: 'Escritorio' }

const number = (n: number) => n.toLocaleString('es')
const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('es-UY', { day: '2-digit', month: 'short', timeZone: 'UTC' })

function Kpi({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <section className={`${surfaceClass} p-4`} aria-label={label}>
      <p className="text-xs font-semibold text-ink-2">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">{number(value)}</p>
      <p className="mt-1 text-xs text-ink-secondary">{hint}</p>
    </section>
  )
}

/** Lista con barras proporcionales (la más vista llena el ancho). */
function Ranking({ title, rows, empty }: { title: string; rows: { key: string; label: ReactNode; views: number }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.views))
  const total = rows.reduce((a, r) => a + r.views, 0)
  return (
    <section className={`${surfaceClass} p-4`} aria-label={title}>
      <h2 className="mb-3 text-sm font-semibold text-ink">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-ink-secondary">{empty}</p>
      ) : (
        <ol className="space-y-2">
          {rows.map((r) => (
            <li key={r.key}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-ink-2">{r.label}</span>
                <span className="shrink-0 text-xs text-ink-secondary tabular-nums">
                  {number(r.views)} · {Math.round((r.views / Math.max(1, total)) * 100)} %
                </span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-line-soft" aria-hidden>
                <div className="h-full rounded-full bg-ink-2" style={{ width: `${(r.views / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/** Visitas por día: barras (con el detalle al pasar el mouse) y la misma información en una tabla oculta. */
function DayChart({ days }: { days: Summary['byDay'] }) {
  const max = Math.max(1, ...days.map((d) => d.views))
  const every = days.length > 31 ? 14 : days.length > 8 ? 5 : 1
  return (
    <section className={`${surfaceClass} p-4`} aria-label="Visitas por día">
      <h2 className="mb-3 text-sm font-semibold text-ink">Páginas vistas por día</h2>
      <div className="flex h-40 items-end gap-px" aria-hidden data-testid="metrics-chart">
        {days.map((d) => (
          <div key={d.day} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${dayLabel(d.day)}: ${number(d.views)} páginas vistas · ${number(d.visitors)} visitantes`}>
            <div className="rounded-t-sm bg-ink-2" style={{ height: `${(d.views / max) * 100}%`, minHeight: d.views ? 2 : 0 }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-px text-2xs text-ink-secondary" aria-hidden>
        {days.map((d, i) => (
          <span key={d.day} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">
            {i % every === 0 ? dayLabel(d.day) : ''}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Páginas vistas y visitantes por día</caption>
        <thead>
          <tr>
            <th>Día</th>
            <th>Páginas vistas</th>
            <th>Visitantes</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.day}>
              <td>{dayLabel(d.day)}</td>
              <td>{d.views}</td>
              <td>{d.visitors}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

export function MetricsPage() {
  const [range, setRange] = useState<Range>(30)
  const [result, setResult] = useState<{ range: Range; data: Summary } | { range: Range; error: string } | null>(null)
  const { notes } = useContenidos()
  const { categories } = useTaxonomy()

  useEffect(() => {
    if (STORAGE_MODE !== 'api') return
    let alive = true
    void api<Summary>('GET', `/api/metrics?dias=${range}`).then((r) => {
      if (alive) setResult(r.ok ? { range, data: r.data } : { range, error: r.error })
    })
    return () => {
      alive = false
    }
  }, [range])

  const data = result && result.range === range && 'data' in result ? result.data : null
  const error = result && 'error' in result ? result.error : null
  const noteById = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes])
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        title="Métricas"
        description="Visitas del sitio: sin cookies ni datos personales (no se guardan direcciones). No cuenta robots ni el panel."
        tabs={
          <nav aria-label="Período" className="flex gap-6">
            {([7, 30, 90] as const).map((r) => (
              <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)} className={tabClass(range === r)} data-testid={`metrics-range-${r}`}>
                Últimos {r} días
              </button>
            ))}
          </nav>
        }
      />
      <div className="max-w-[1200px] space-y-4 p-5 sm:p-6">
        {STORAGE_MODE !== 'api' && <Notice>Las métricas están disponibles con la API local (los datos en la base).</Notice>}
        {error && (
          <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger-ink">
            {error}
          </p>
        )}
        {data && (
          <>
            <div className="grid gap-3 sm:grid-cols-3" data-testid="metrics-totals">
              <Kpi label="Páginas vistas" value={data.totals.views} hint="Cada página que se mostró en el sitio." />
              <Kpi label="Visitantes" value={data.totals.visitors} hint="Lectores distintos por día, sumados (quien vuelve otro día cuenta de nuevo)." />
              <Kpi label="Entradas desde afuera" value={data.totals.entries} hint="Llegadas desde buscadores, redes, otros sitios o directo." />
            </div>
            <DayChart days={data.byDay} />
            <div className="grid gap-4 lg:grid-cols-2">
              <Ranking
                title="Notas más leídas"
                empty="Todavía no hay visitas a notas en este período."
                rows={data.topNotes.map((r) => {
                  const n = noteById.get(r.noteId)
                  return {
                    key: r.noteId,
                    views: r.views,
                    label: n ? (
                      <Link to={`/contenidos/${n.id}`} className="hover:text-primary hover:underline">
                        {n.title || 'Sin título'}
                      </Link>
                    ) : (
                      'Nota eliminada'
                    ),
                  }
                })}
              />
              <Ranking title="Secciones" empty="Todavía no hay visitas a secciones en este período." rows={data.topSections.map((r) => ({ key: r.categoryId, views: r.views, label: categoryById.get(r.categoryId)?.name ?? 'Sección eliminada' }))} />
              <Ranking title="De dónde llegan" empty="Sin datos en este período." rows={data.referrers.map((r) => ({ key: r.referrer, views: r.views, label: REFERRER[r.referrer] ?? r.referrer }))} />
              <Ranking title="Dispositivos" empty="Sin datos en este período." rows={data.devices.map((r) => ({ key: r.device, views: r.views, label: DEVICE[r.device] ?? r.device }))} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
