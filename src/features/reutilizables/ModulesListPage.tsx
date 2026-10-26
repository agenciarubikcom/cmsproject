// /modulos (ADR 0019): biblioteca de módulos reutilizables. Buscar, filtrar, crear, editar, duplicar
// (copia independiente), activar o desactivar y eliminar (solo si no se usa en ningún lugar).
import { Copy, Pencil, Plus, Puzzle, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { IconButton } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { control, Select } from '../../components/ui/Field'
import { PageHeader } from '../../components/ui/PageHeader'
import { Notice } from '../../components/ui/Notice'
import { widgetsMigrationReport } from './migration'
import { StatusLabel } from '../../components/ui/StatusLabel'
import { useToast } from '../../components/ui/toastContext'
import { buttonClass, filterLabelClass, surfaceClass } from '../../components/ui/uiStyles'
import { filterModules, MODULE_TYPES, PRESENTATIONS } from './model'
import { useModules } from './modulesStoreContext'
import type { ModuleType } from './types'

export function ModulesListPage() {
  const { modules, usage, duplicateModule, setActive, deleteModule } = useModules()
  const confirm = useConfirm()
  const toast = useToast()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [type, setType] = useState<ModuleType | ''>('')
  const [state, setState] = useState<'activos' | 'inactivos' | ''>('')
  const shown = filterModules(modules, { query, type, state })
  const report = widgetsMigrationReport()

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        title="Módulos"
        description="Componentes editoriales que se definen una vez y se colocan en Portada (Modo Template) y en las plantillas de notas y de secciones. Reemplazan a los widgets. Un cambio acá se ve en todos los lugares, salvo en lo que cada lugar ajustó."
        actions={
          <Link to="/modulos/nuevo" className={buttonClass('primary')} data-testid="module-new">
            <Plus className="size-4" aria-hidden /> Nuevo módulo
          </Link>
        }
      />
      <div className="max-w-[1200px] space-y-4 p-5 sm:p-6">
        {report && (report.converted.length > 0 || report.errors.length > 0) && (
          <Notice tone={report.errors.length ? 'warning' : 'info'} data-testid="widgets-report">
            {report.converted.length > 0 && <>Los widgets de Portada ahora son módulos: {report.converted.map((n) => `“${n}”`).join(', ')}. Quedó una copia de lo anterior en Respaldo de datos.</>}
            {[...report.notes.filter((n) => !n.startsWith('El widget')), ...report.errors.map((e) => `No se pudo convertir: ${e}`)].map((n) => (
              <span key={n} className="mt-1 block">
                {n}
              </span>
            ))}
          </Notice>
        )}
        {modules.length > 0 && (
          <section aria-label="Búsqueda y filtros" className={`flex flex-wrap items-end gap-3 p-3 ${surfaceClass}`}>
            <label className="relative min-w-56 flex-[2_1_14rem]">
              <span className={filterLabelClass}>Buscar</span>
              <Search className="pointer-events-none absolute bottom-2.5 left-3 size-4 text-ink-muted" aria-hidden />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nombre o descripción" aria-label="Buscar módulos" className={`${control} h-9 pl-9`} data-testid="modules-search" />
            </label>
            <label className="min-w-40 flex-1">
              <span className={filterLabelClass}>Tipo</span>
              <Select value={type} onChange={(e) => setType(e.target.value as ModuleType | '')} aria-label="Filtrar por tipo" data-testid="modules-filter-type">
                <option value="">Todos</option>
                {(Object.keys(MODULE_TYPES) as ModuleType[]).map((t) => (
                  <option key={t} value={t}>
                    {MODULE_TYPES[t].label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="min-w-36 flex-1">
              <span className={filterLabelClass}>Estado</span>
              <Select value={state} onChange={(e) => setState(e.target.value as typeof state)} aria-label="Filtrar por estado" data-testid="modules-filter-state">
                <option value="">Todos</option>
                <option value="activos">Activos</option>
                <option value="inactivos">Inactivos</option>
              </Select>
            </label>
          </section>
        )}

        <section aria-label="Módulos" className={`overflow-hidden ${surfaceClass}`}>
          {modules.length === 0 ? (
            <div className="px-6 py-14 text-center" data-testid="modules-empty">
              <Puzzle className="mx-auto size-8 text-ink-muted" aria-hidden />
              <p className="mt-2 font-semibold text-ink">Todavía no hay módulos</p>
              <p className="text-sm text-ink-secondary">Creá el primero con “Nuevo módulo”, por ejemplo unas “Últimas noticias” en tarjetas, y colocalo en Portada o en una plantilla de notas.</p>
            </div>
          ) : shown.length === 0 ? (
            <p className="p-8 text-center text-sm text-ink-secondary" data-testid="modules-no-results">
              Ningún módulo coincide con la búsqueda.
            </p>
          ) : (
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm" data-testid="modules-table">
                <thead className="border-b border-line bg-canvas/60 text-xs text-ink-secondary">
                  <tr>
                    <th className="py-2.5 pr-3 pl-4 font-semibold">Nombre</th>
                    <th className="px-3 py-2.5 font-semibold">Tipo</th>
                    <th className="px-3 py-2.5 font-semibold">Presentación</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Colocaciones</th>
                    <th className="px-3 py-2.5 font-semibold">Estado</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {shown.map((m) => {
                    const used = usage.get(m.id)?.length ?? 0
                    return (
                      <tr key={m.id} className="hover:bg-canvas/60" data-testid={`module-row-${m.id}`} data-name={m.name}>
                        <td className="py-2.5 pr-3 pl-4">
                          <Link to={`/modulos/${m.id}`} className="font-semibold text-ink hover:text-primary hover:underline">
                            {m.name}
                          </Link>
                          {m.description && <p className="line-clamp-1 text-xs text-ink-secondary">{m.description}</p>}
                        </td>
                        <td className="px-3 py-2.5 text-ink-2">{MODULE_TYPES[m.type].label}</td>
                        <td className="px-3 py-2.5 text-ink-2">
                          {PRESENTATIONS[m.presentation].label} · {m.news.selection.limit}
                        </td>
                        <td className="px-3 py-2.5 text-right text-ink-2 tabular-nums" data-testid="module-usage">
                          {used}
                        </td>
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={m.active}
                            aria-label={`${m.name}: ${m.active ? 'activo' : 'inactivo'}`}
                            onClick={async () => {
                              if (m.active && used > 0) {
                                const ok = await confirm({ title: 'Desactivar módulo', message: `“${m.name}” se usa en ${used} ${used === 1 ? 'lugar' : 'lugares'}. Desactivado deja de verse en el sitio (los editores lo marcan como inactivo); sus colocaciones y ajustes se conservan.`, confirmLabel: 'Desactivar', tone: 'primary' })
                                if (!ok) return
                              }
                              if (await setActive(m.id, !m.active)) toast.info(`“${m.name}” ${m.active ? 'se desactivó' : 'se activó'}.`)
                            }}
                            className="inline-flex h-7 items-center gap-2 rounded-md pr-1.5 text-label font-medium text-ink-2 hover:text-ink focus-visible:shadow-[var(--focus-ring)] focus-visible:outline-none"
                            data-testid={`module-toggle-${m.id}`}
                          >
                            <span className={`relative h-4 w-7 shrink-0 rounded-full transition-colors ${m.active ? 'bg-success' : 'bg-line'}`} aria-hidden>
                              <span className={`absolute top-0.5 left-0 size-3 rounded-full bg-white shadow-sm transition-transform ${m.active ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
                            </span>
                            <StatusLabel tone={m.active ? 'success' : 'neutral'}>{m.active ? 'Activo' : 'Inactivo'}</StatusLabel>
                          </button>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex justify-end gap-1">
                            <IconButton label={`Editar ${m.name}`} onClick={() => navigate(`/modulos/${m.id}`)}>
                              <Pencil className="size-4" />
                            </IconButton>
                            <IconButton
                              label={`Duplicar ${m.name}`}
                              onClick={async () => {
                                const copy = await duplicateModule(m.id)
                                if (copy) toast.success(`Se creó “${copy.name}” (copia independiente, sin colocaciones).`)
                              }}
                              data-testid={`module-duplicate-${m.id}`}
                            >
                              <Copy className="size-4" />
                            </IconButton>
                            <IconButton
                              label={`Eliminar ${m.name}`}
                              onClick={async () => {
                                if (used > 0) {
                                  await confirm({ title: 'El módulo está en uso', message: `“${m.name}” está colocado en ${used} ${used === 1 ? 'lugar' : 'lugares'}. Quitalo de esos lugares (lo ves en su editor) o desactivalo: así no queda ninguna referencia rota.`, confirmLabel: 'Entendido', tone: 'primary' })
                                  return
                                }
                                const ok = await confirm({ title: 'Eliminar módulo', message: `Se elimina “${m.name}”. No se puede deshacer.`, confirmLabel: 'Eliminar' })
                                if (!ok) return
                                const r = await deleteModule(m.id)
                                if (r.ok) toast.success(`Se eliminó “${m.name}”.`)
                                else toast.error(r.error)
                              }}
                              data-testid={`module-delete-${m.id}`}
                            >
                              <Trash2 className="size-4" />
                            </IconButton>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
