// /sistema · Estado del sistema (ADR 0037): base de datos, disco, archivos, última copia de seguridad y el
// registro de errores (API, sitio, panel y avisos del sistema). Solo con la API local.
import { RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { Notice } from '../../components/ui/Notice'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusLabel, type StatusTone } from '../../components/ui/StatusLabel'
import { useToast } from '../../components/ui/toastContext'
import { surfaceClass } from '../../components/ui/uiStyles'
import { api, STORAGE_MODE } from '../../lib/api'
import { formatBytes } from '../archivos/model'
import { formatDateTime } from '../contenidos/selectors'

interface ErrorEvent {
  id: number
  source: 'api' | 'sitio' | 'panel' | 'sistema'
  message: string
  detail: string
  path: string
  count: number
  firstAt: string
  lastAt: string
}

interface Status {
  database: { ok: boolean; latencyMs: number | null; sizeBytes: number | null }
  disk: { totalBytes: number; freeBytes: number; freePct: number } | null
  media: { files: number; bytes: number }
  backup: { at: string; folder: string } | null
  uptimeSeconds: number
  errors: ErrorEvent[]
}

const SOURCE: Record<ErrorEvent['source'], string> = { api: 'API', sitio: 'Sitio (navegador)', panel: 'Panel (navegador)', sistema: 'Sistema' }

const days = (iso: string) => Math.floor((Date.now() - Date.parse(iso)) / 86_400_000)

function uptime(seconds: number): string {
  const d = Math.floor(seconds / 86_400)
  const h = Math.floor((seconds % 86_400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return d > 0 ? `${d} d ${h} h` : h > 0 ? `${h} h ${m} min` : `${m} min`
}

function Card({ title, tone, state, children }: { title: string; tone: StatusTone; state: string; children?: ReactNode }) {
  return (
    <section className={`${surfaceClass} space-y-1.5 p-4`} aria-label={title}>
      <h2 className="text-sm font-semibold text-ink">{title}</h2>
      <StatusLabel tone={tone}>{state}</StatusLabel>
      {children && <div className="text-xs text-ink-secondary">{children}</div>}
    </section>
  )
}

export function SystemStatusPage() {
  const [status, setStatus] = useState<Status | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const confirm = useConfirm()
  const toast = useToast()

  const load = useCallback(async () => {
    const r = await api<Status>('GET', '/api/system/status')
    if (r.ok) {
      setStatus(r.data)
      setError(null)
    } else setError(r.error)
  }, [])

  useEffect(() => {
    if (STORAGE_MODE !== 'api') return
    let alive = true
    void api<Status>('GET', '/api/system/status').then((r) => {
      if (!alive) return
      if (r.ok) setStatus(r.data)
      else setError(r.error)
    })
    return () => {
      alive = false
    }
  }, [])

  const clear = async () => {
    if (!(await confirm({ title: 'Vaciar el registro de errores', message: 'Se borran todos los errores registrados. Los que vuelvan a pasar se registran de nuevo.', confirmLabel: 'Vaciar' }))) return
    const r = await api('DELETE', '/api/system/errors')
    if (!r.ok) return toast.error(r.error)
    toast.success('Se vació el registro de errores.')
    void load()
  }

  const disk = status?.disk
  const diskTone: StatusTone = !disk ? 'neutral' : disk.freePct < 5 ? 'danger' : disk.freePct < 10 ? 'warning' : 'success'
  const backupAge = status?.backup ? days(status.backup.at) : null
  const backupTone: StatusTone = backupAge === null ? 'danger' : backupAge > 2 ? 'warning' : 'success'

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        title="Estado del sistema"
        description="Base de datos, disco, archivos, copias de seguridad y errores recientes de la API, del sitio y del panel."
        actions={
          STORAGE_MODE === 'api' && (
            <Button onClick={() => void load()} data-testid="system-refresh">
              <RefreshCw className="size-4" aria-hidden /> Actualizar
            </Button>
          )
        }
      />
      <div className="max-w-[1200px] space-y-5 p-5 sm:p-6">
        {STORAGE_MODE !== 'api' && <Notice>El estado del sistema está disponible con la API local (los datos en la base).</Notice>}
        {error && (
          <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger-ink">
            {error}
          </p>
        )}
        {status && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="system-cards">
              <Card title="Base de datos" tone={status.database.ok ? 'success' : 'danger'} state={status.database.ok ? 'Responde' : 'No responde'}>
                {status.database.ok && (
                  <>
                    {status.database.latencyMs} ms · {status.database.sizeBytes !== null ? formatBytes(status.database.sizeBytes) : '—'}
                  </>
                )}
              </Card>
              <Card title="Disco" tone={diskTone} state={disk ? `${disk.freePct.toLocaleString('es')} % libre` : 'Sin datos'}>
                {disk && `${formatBytes(disk.freeBytes)} libres de ${formatBytes(disk.totalBytes)}.`} Con menos del 5 %, el estado responde con error y el monitor avisa.
              </Card>
              <Card title="Archivos" tone="neutral" state={`${status.media.files} archivos`}>
                {formatBytes(status.media.bytes)} (sin contar los tamaños generados de las fotos).
              </Card>
              <Card title="Copia de seguridad" tone={backupTone} state={status.backup ? (backupAge === 0 ? 'Hoy' : `Hace ${backupAge} ${backupAge === 1 ? 'día' : 'días'}`) : 'No hay copias'}>
                {status.backup ? `Última: ${formatDateTime(status.backup.at)}.` : 'Corré npm run db:backup (o programalo).'}
              </Card>
            </div>
            <p className="text-xs text-ink-secondary">
              La API funciona desde hace {uptime(status.uptimeSeconds)}. Para que te avisen si el sitio se cae, configurá un monitor externo (UptimeRobot o Cloudflare) que revise <code>/healthz</code> del sitio.
            </p>

            <section className={`${surfaceClass} overflow-hidden`} aria-labelledby="system-errors-title">
              <div className="flex items-center justify-between gap-3 border-b border-line p-3">
                <h2 id="system-errors-title" className="text-sm font-semibold text-ink">
                  Errores recientes <span className="font-normal text-ink-secondary">({status.errors.length})</span>
                </h2>
                {status.errors.length > 0 && (
                  <Button size="sm" variant="ghost" onClick={() => void clear()} data-testid="system-clear">
                    <Trash2 className="size-3.5" aria-hidden /> Vaciar el registro
                  </Button>
                )}
              </div>
              {status.errors.length === 0 ? (
                <p className="p-4 text-sm text-ink-secondary" data-testid="system-no-errors">
                  Sin errores registrados en los últimos 30 días.
                </p>
              ) : (
                <ul className="divide-y divide-line" data-testid="system-errors">
                  {status.errors.map((e) => (
                    <li key={e.id} className="p-3">
                      <button type="button" className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-1 text-left" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? null : e.id)}>
                        <span className="text-xs font-semibold text-ink-2">{SOURCE[e.source]}</span>
                        <span className="min-w-0 flex-1 text-sm text-ink">{e.message}</span>
                        <span className="text-xs text-ink-secondary">
                          {e.count > 1 ? `${e.count} veces · ` : ''}
                          {formatDateTime(e.lastAt)}
                        </span>
                      </button>
                      {e.path && <p className="mt-1 font-mono text-xs text-ink-secondary">{e.path}</p>}
                      {open === e.id && e.detail && <pre className="mt-2 max-h-48 overflow-auto rounded bg-canvas p-2 text-xs whitespace-pre-wrap text-ink-2">{e.detail}</pre>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}
