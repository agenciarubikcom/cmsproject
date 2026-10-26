import { Code2, Copy, Image as ImageIcon, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react'
import { SAVED_IN } from '../../lib/api'
import { useEffect, useMemo, useRef } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button, IconButton } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { PageHeader } from '../../components/ui/PageHeader'
import { Badge, control, Select } from '../../components/ui/Field'
import { useToast } from '../../components/ui/toastContext'
import { usePortada } from '../portada/portadaStoreContext'
import { useBanners } from './bannersStoreContext'
import { formatLabel } from './model'
import { useAccess } from '../usuarios/usuariosStoreContext'
import { positionUsage, usagePageNames } from './placement'
import type { BannerPosition } from './types'

function formatDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('es-UY', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function typeOf(p: BannerPosition): 'imagen' | 'codigo' {
  return p.variants.desktop.contentType
}

/** /banners · Catálogo de posiciones publicitarias. */
export function BannersListPage() {
  const { positions, setEnabled, duplicatePosition, deletePosition, restoreDemo } = useBanners()
  const { data } = usePortada()
  const { can } = useAccess()
  const confirm = useConfirm()
  const toast = useToast()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const type = params.get('tipo') ?? ''
  const status = params.get('estado') ?? ''
  // Últimos parámetros escritos: dos cambios seguidos no deben partir de una URL desactualizada.
  const latest = useRef(params)
  useEffect(() => {
    latest.current = params
  }, [params])
  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(latest.current)
    if (value) next.set(key, value)
    else next.delete(key)
    latest.current = next
    setParams(next, { replace: true })
  }

  const usage = useMemo(() => new Map(positions.map((p) => [p.id, usagePageNames(positionUsage(data, p.id))])), [positions, data])
  const visible = positions.filter((p) => {
    const q = query.trim().toLowerCase()
    if (q && ![p.name, p.key, p.campaign].some((v) => v.toLowerCase().includes(q))) return false
    if (type && typeOf(p) !== type) return false
    if (status === 'activos' && !p.enabled) return false
    if (status === 'inactivos' && p.enabled) return false
    return true
  })

  const remove = async (p: BannerPosition) => {
    const pages = usage.get(p.id) ?? []
    if (pages.length > 0) {
      // Una posición en uso no se borra: se ofrece desactivarla, que la oculta sin romper las páginas.
      const ok = await confirm({
        title: 'La posición está en uso',
        message: `“${p.name}” se muestra en ${pages.join(', ')}. No se puede eliminar mientras haya módulos Banner que la usen (quitalos en Modo Template). Podés desactivarla: deja de mostrarse y conserva su configuración.`,
        confirmLabel: p.enabled ? 'Desactivar en su lugar' : 'Entendido',
        tone: 'primary',
      })
      if (ok && p.enabled && (await setEnabled(p.id, false))) toast.info(`Se desactivó “${p.name}”.`)
      return
    }
    const ok = await confirm({ title: 'Eliminar posición', message: `Se elimina “${p.name}” (${p.key}) con todas sus variantes y creatividades. No se puede deshacer.`, confirmLabel: 'Eliminar' })
    if (ok && (await deletePosition(p.id))) toast.success(`Se eliminó “${p.name}”.`)
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        title="Banners"
        description="Posiciones publicitarias reutilizables. Se colocan en las páginas con el objeto “Banner” de Modo Template."
        actions={
          <>
            <Button
              onClick={async () => {
                const ok = await confirm({ title: 'Restaurar banners de ejemplo', message: `Se borran las posiciones guardadas ${SAVED_IN} y se cargan las de ejemplo. Los módulos Banner de Portada que apunten a posiciones borradas quedan sin posición.`, confirmLabel: 'Restaurar' })
                if (ok) await restoreDemo()
              }}
            >
              <RotateCcw className="size-4" aria-hidden /> Restaurar ejemplos
            </Button>
            <Button variant="primary" onClick={() => navigate('/banners/nueva')} data-testid="banner-new">
              <Plus className="size-4" aria-hidden /> Nueva posición
            </Button>
          </>
        }
      />
      <div className="max-w-[1400px] space-y-4 p-5 sm:p-6">

        <section aria-label="Filtros" className="flex flex-wrap items-end gap-3 rounded-lg border border-line bg-surface p-3">
          <label className="relative min-w-60 flex-[2]">
            <span className="mb-1.5 block text-xs font-semibold text-ink-2">Buscar</span>
            <Search className="pointer-events-none absolute bottom-2.5 left-3 size-4 text-ink-muted" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setParam('q', e.target.value)}
              placeholder="Nombre, identificador o campaña"
              aria-label="Buscar banners"
              data-testid="banners-search"
              className={`${control} h-9 pl-9`}
            />
          </label>
          <label className="min-w-40 flex-1">
            <span className="mb-1.5 block text-xs font-semibold text-ink-2">Tipo</span>
            <Select value={type} onChange={(e) => setParam('tipo', e.target.value)} aria-label="Filtrar por tipo" data-testid="banners-type">
              <option value="">Todos</option>
              <option value="imagen">Imagen + enlace</option>
              <option value="codigo">Código publicitario</option>
            </Select>
          </label>
          <label className="min-w-40 flex-1">
            <span className="mb-1.5 block text-xs font-semibold text-ink-2">Estado</span>
            <Select value={status} onChange={(e) => setParam('estado', e.target.value)} aria-label="Filtrar por estado" data-testid="banners-status">
              <option value="">Todos</option>
              <option value="activos">Activos</option>
              <option value="inactivos">Inactivos</option>
            </Select>
          </label>
        </section>

        <section aria-label="Posiciones" className="overflow-hidden rounded-lg border border-line bg-surface">
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm" data-testid="banners-table">
              <thead className="border-b border-line bg-canvas/60 text-xs text-ink-secondary">
                <tr>
                  <th scope="col" className="py-2.5 pr-3 pl-4 font-semibold">
                    Posición
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Tipo
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Formato principal
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Uso
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    Estado
                  </th>
                  <th scope="col" className="hidden px-3 py-2.5 font-semibold lg:table-cell">
                    Modificado
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {visible.map((p) => {
                  const pages = usage.get(p.id) ?? []
                  const isCode = typeOf(p) === 'codigo'
                  return (
                    <tr key={p.id} className="align-top hover:bg-canvas/60" data-testid={`banner-row-${p.key}`}>
                      <td className="py-2.5 pr-3 pl-4">
                        <Link to={`/banners/${p.id}`} className="font-semibold text-ink hover:text-primary hover:underline">
                          {p.name}
                        </Link>
                        <p className="font-mono text-xs text-ink-secondary">{p.key}</p>
                        {p.campaign && <p className="text-xs text-ink-secondary">{p.campaign}</p>}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-ink-2">
                        <span className="inline-flex items-center gap-1.5">
                          {isCode ? <Code2 className="size-4 text-ink-secondary" aria-hidden /> : <ImageIcon className="size-4 text-ink-secondary" aria-hidden />}
                          {isCode ? (p.variants.desktop.code.provider === 'gpt' ? 'Código · Ad Manager' : 'Código · HTML') : 'Imagen + enlace'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-ink-2">{formatLabel(p.variants.desktop)}</td>
                      <td className="px-3 py-2.5">
                        {pages.length > 0 ? (
                          <Badge className="bg-primary-soft text-primary ring-primary/20">
                            <span title={pages.join(', ')} data-testid={`banner-usage-${p.key}`}>
                              En {pages.length} {pages.length === 1 ? 'página' : 'páginas'}
                            </span>
                          </Badge>
                        ) : (
                          <span className="text-xs text-ink-secondary" data-testid={`banner-usage-${p.key}`}>
                            Sin uso
                          </span>
                        )}
                        {pages.length > 0 && <p className="mt-0.5 max-w-48 truncate text-xs text-ink-secondary">{pages.join(', ')}</p>}
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={p.enabled}
                          aria-label={`${p.name}: ${p.enabled ? 'activa' : 'inactiva'}`}
                          onClick={async () => {
                            if (await setEnabled(p.id, !p.enabled)) toast.info(`“${p.name}” ${p.enabled ? 'se desactivó' : 'se activó'}.`)
                          }}
                          data-testid={`banner-toggle-${p.key}`}
                          className="inline-flex h-7 items-center gap-2 rounded-md pr-1.5 text-label font-medium text-ink-2 hover:text-ink focus-visible:shadow-[var(--focus-ring)] focus-visible:outline-none"
                        >
                          <span className={`relative h-4 w-7 shrink-0 rounded-full transition-colors ${p.enabled ? 'bg-success' : 'bg-line'}`} aria-hidden>
                            <span className={`absolute top-0.5 left-0 size-3 rounded-full bg-surface shadow-sm transition-transform ${p.enabled ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
                          </span>
                          {p.enabled ? 'Activa' : 'Inactiva'}
                        </button>
                      </td>
                      <td className="hidden px-3 py-2.5 text-xs whitespace-nowrap text-ink-secondary lg:table-cell">{formatDate(p.updatedAt)}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex justify-end gap-0.5">
                          <IconButton label={`Editar ${p.name}`} onClick={() => navigate(`/banners/${p.id}`)}>
                            <Pencil className="size-4" />
                          </IconButton>
                          <IconButton
                            label={`Duplicar ${p.name}`}
                            disabled={isCode && !can('banners.codigo')}
                            onClick={async () => {
                              const copy = await duplicatePosition(p.id)
                              if (copy) toast.success(`Se creó “${copy.name}” (desactivada) con el identificador ${copy.key}.`)
                            }}
                          >
                            <Copy className="size-4" />
                          </IconButton>
                          <IconButton label={`Eliminar ${p.name}`} onClick={() => void remove(p)}>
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
          {visible.length === 0 && (
            <p className="p-8 text-center text-sm text-ink-secondary" data-testid="banners-empty">
              {positions.length === 0 ? 'Todavía no hay posiciones. Creá la primera con “Nueva posición”.' : 'Ninguna posición coincide con los filtros.'}
            </p>
          )}
          <p className="border-t border-line-soft px-4 py-2 text-xs text-ink-secondary">
            {visible.length} de {positions.length} posiciones. El uso incluye los cambios sin guardar de Portada.
          </p>
        </section>
      </div>
    </div>
  )
}
