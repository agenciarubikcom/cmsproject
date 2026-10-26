// /datos · Respaldo de datos (ADR 0011): qué hay guardado de cada módulo, exportar e importar todo en
// JSON y las copias de respaldo de datos que no se pudieron leer. Nada se borra sin confirmación.
import { Download, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Notice } from '../../components/ui/Notice'
import { STORAGE_MODE } from '../../lib/api'
import { PageHeader } from '../../components/ui/PageHeader'
import { useConfirm } from '../../components/ui/confirmContext'
import { useToast } from '../../components/ui/toastContext'
import { discardRecovery, listRecoveries, readRawStored, removeStored } from '../../lib/localStore'
import { STORAGE_MODULE_LABELS } from '../../lib/storageKeys'
import { currentTenant } from '../../lib/tenant'
import { applyImport, buildExport, moduleStatuses, parseImport } from './backup'

function formatDate(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('es-UY', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const kb = (n: number) => (n === 0 ? '—' : n < 1024 ? `${n} B` : `${Math.round(n / 102.4) / 10} KB`)

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const STATE_LABEL = { guardado: 'Guardado en este navegador', ejemplo: 'Datos de ejemplo (sin guardar)', ilegible: 'No se pudo leer (hay copia de respaldo)' } as const

export function DatosPage() {
  const confirm = useConfirm()
  const toast = useToast()
  const tenant = currentTenant()
  // Se vuelve a leer al cambiar algo en esta pantalla (descartar una copia, importar).
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const statuses = moduleStatuses()
  const recoveries = listRecoveries()
  const fileRef = useRef<HTMLInputElement>(null)
  void version

  const onImport = async (file: File) => {
    const text = await file.text()
    const parsed = parseImport(text)
    if (!parsed.ok) {
      toast.error(parsed.error)
      return
    }
    const names = parsed.modules.map((m) => STORAGE_MODULE_LABELS[m]).join(', ')
    const ok = await confirm({
      title: 'Importar datos',
      message: `Se reemplazan los datos de: ${names}. Lo que hay ahora se copia a “Copias de respaldo” antes de importar. Los cambios sin guardar en otras pantallas se pierden. La aplicación se recarga al terminar.`,
      confirmLabel: 'Importar',
      tone: 'primary',
    })
    if (!ok) return
    try {
      applyImport(parsed.file, parsed.modules)
    } catch (err) {
      toast.error(`No se pudo importar: ${err instanceof Error ? err.message : String(err)}.`)
      refresh()
      return
    }
    window.location.reload()
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        title="Respaldo de datos"
        description="Los datos del prototipo viven en este navegador. Acá podés ver qué hay guardado, exportarlo a un archivo, volver a importarlo y recuperar datos que no se pudieron leer."
      />
      <div className="max-w-[1000px] space-y-5 p-5 sm:p-6">
        {STORAGE_MODE === 'api' && (
          <Notice tone="info" data-testid="datos-api-note">
            Con la API local, todos los datos del medio están en la base (ADR 0023). “Exportar datos” descarga la copia que haya quedado en este navegador de antes, para pasarla a la base con `npm run db:import -- archivo.json`; las imágenes y videos que quedaron en este navegador se copian desde Archivos. Las copias de la base se hacen con las herramientas de PostgreSQL.
          </Notice>
        )}

        <section className="rounded-lg border border-line bg-surface p-4" aria-label="Medio" data-testid="datos-tenant">
          <h2 className="text-sm font-semibold text-ink">Medio</h2>
          <p className="mt-1 text-sm text-ink-2">
            {tenant.name} <span className="font-mono text-xs text-ink-secondary">({tenant.id})</span>
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Cada módulo guardado indica a qué medio pertenece, para migrar a la base de datos sin adivinar. No es aislamiento ni seguridad: cualquiera con acceso a este navegador ve estos datos. El aislamiento real entre medios lo hará el servidor.
          </p>
        </section>

        <section className="rounded-lg border border-line bg-surface" aria-label="Módulos">
          <h2 className="px-4 pt-4 text-sm font-semibold text-ink">Qué hay guardado</h2>
          <table className="mt-2 w-full text-left text-sm" data-testid="datos-modules">
            <thead className="border-y border-line bg-canvas/60 text-xs text-ink-secondary">
              <tr>
                <th className="px-4 py-2 font-semibold">Módulo</th>
                <th className="px-4 py-2 font-semibold">Estado</th>
                <th className="px-4 py-2 font-semibold">Versión de esquema</th>
                <th className="px-4 py-2 font-semibold">Guardado</th>
                <th className="px-4 py-2 text-right font-semibold">Tamaño</th>
              </tr>
            </thead>
            <tbody>
              {statuses.map((s) => (
                <tr key={s.module} className="border-b border-line-soft last:border-0" data-testid={`datos-row-${s.module}`} data-state={s.state}>
                  <td className="px-4 py-2 font-medium text-ink">{s.label}</td>
                  <td className={`px-4 py-2 text-xs ${s.state === 'ilegible' ? 'font-semibold text-warning-ink' : 'text-ink-2'}`}>{STATE_LABEL[s.state]}</td>
                  <td className="px-4 py-2 text-xs text-ink-2 tabular-nums">{s.schemaVersion ?? '—'}</td>
                  <td className="px-4 py-2 text-xs text-ink-2">{formatDate(s.savedAt)}</td>
                  <td className="px-4 py-2 text-right text-xs text-ink-2 tabular-nums">{kb(s.bytes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-line bg-surface p-4">
            <h2 className="text-sm font-semibold text-ink">Exportar</h2>
            <p className="mt-1 mb-3 text-xs text-ink-secondary">Un archivo JSON con todos los módulos guardados, el medio y la versión de esquema de cada uno. Los que usan datos de ejemplo no se incluyen.</p>
            <p className="mb-3 text-xs text-ink-secondary" data-testid="datos-archivos-note">
              De la biblioteca de Archivos se exportan los datos (nombre, texto alternativo, crédito), no las imágenes ni los videos: esos quedan guardados en este navegador.
            </p>
            <Button
              variant="primary"
              data-testid="datos-export"
              disabled={STORAGE_MODE === 'api' ? false : !statuses.some((s) => s.state === 'guardado')}
              title={STORAGE_MODE === 'api' || statuses.some((s) => s.state === 'guardado') ? undefined : 'Todavía no hay datos guardados'}
              onClick={() => {
                const file = buildExport()
                if (Object.keys(file.modules).length === 0) {
                  toast.info('No quedan datos de antes en este navegador: no hay nada para exportar.')
                  return
                }
                download(`redaccion-cms-${tenant.slug}-${file.exportedAt.slice(0, 10)}.json`, JSON.stringify(file, null, 2))
                toast.success(`Se exportaron ${Object.keys(file.modules).length} módulos.`)
              }}
            >
              <Download className="size-4" aria-hidden /> Exportar datos
            </Button>
          </div>
          <div className="rounded-lg border border-line bg-surface p-4">
            <h2 className="text-sm font-semibold text-ink">Importar</h2>
            <p className="mt-1 mb-3 text-xs text-ink-secondary">Reemplaza los módulos que trae el archivo. Antes se guarda una copia de lo actual, y cada módulo se vuelve a validar al cargar.</p>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              data-testid="datos-import-file"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) void onImport(f)
              }}
            />
            <Button onClick={() => fileRef.current?.click()} data-testid="datos-import">
              <Upload className="size-4" aria-hidden /> Importar archivo…
            </Button>
          </div>
        </section>

        <section className="rounded-lg border border-line bg-surface p-4" aria-label="Copias de respaldo" data-testid="datos-recoveries">
          <h2 className="text-sm font-semibold text-ink">Copias de respaldo</h2>
          <p className="mt-1 text-xs text-ink-secondary">Cuando algo guardado no se puede leer (dañado, de otra versión o de otro medio) o se reemplaza al importar, se copia acá antes de usar otros datos. Nada se pierde en silencio.</p>
          {recoveries.length === 0 ? (
            <p className="mt-3 text-sm text-ink-secondary" data-testid="datos-no-recoveries">
              No hay copias de respaldo.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {recoveries.map((r) => (
                <li key={r.key} className="flex flex-wrap items-center gap-3 rounded-md px-3 py-2 ring-1 ring-line-soft" data-testid={`datos-recovery-${r.module}`}>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink">{r.label}</p>
                    <p className="text-xs text-ink-secondary">
                      {r.reason} · {formatDate(r.savedAt)} · {kb(r.raw.length)}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => download(`respaldo-${r.module}-${r.savedAt.slice(0, 10)}.json`, r.raw)} data-testid={`datos-recovery-download-${r.module}`}>
                    <Download className="size-3.5" aria-hidden /> Descargar
                  </Button>
                  <Button
                    size="sm"
                    data-testid={`datos-recovery-discard-${r.module}`}
                    onClick={async () => {
                      // Si el módulo sigue ilegible con ese mismo dato, se borra también: pasa a los datos de ejemplo.
                      const stillBroken = statuses.find((s) => s.module === r.module)?.state === 'ilegible' && readRawStored(r.key) === r.raw
                      const ok = await confirm({
                        title: 'Descartar copia',
                        message: `Se borra la copia de respaldo de ${r.label}${stillBroken ? ' y el dato dañado que sigue guardado: el módulo vuelve a los datos de ejemplo (recargá la página para verlos)' : ''}. Si no la descargaste, no se puede recuperar.`,
                        confirmLabel: 'Descartar',
                      })
                      if (!ok) return
                      if (stillBroken) removeStored(r.key)
                      discardRecovery(r.key)
                      refresh()
                    }}
                  >
                    <Trash2 className="size-3.5" aria-hidden /> Descartar
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
