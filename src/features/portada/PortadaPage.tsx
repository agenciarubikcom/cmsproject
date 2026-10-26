import { AlertTriangle, CheckCircle2, CircleDot, Eye, MoreVertical, RotateCcw, Save, Undo2 } from 'lucide-react'
import { SAVED_IN } from '../../lib/api'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useSearchParams } from 'react-router-dom'
import { Button, IconButton } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { ContextMenu } from '../../components/ui/ContextMenu'
import { useContextMenu } from '../../components/ui/useContextMenu'
import { usePortada, type SaveStatus } from './portadaStoreContext'
import type { PortadaOutletContext } from './portadaOutlet'
import { useAccess } from '../usuarios/usuariosStoreContext'
import { SaveDialog } from './SaveDialog'

function StatusChip({ status, savedAt, pending }: { status: SaveStatus; savedAt: string | null; pending: number }) {
  const time = savedAt ? new Date(savedAt).toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit' }) : null
  const map: Record<SaveStatus, { icon: typeof Save; text: string; className: string }> = {
    clean: { icon: CheckCircle2, text: time ? `Guardado ${time}` : 'Datos de ejemplo sin cambios', className: 'text-success-ink' },
    dirty: { icon: CircleDot, text: pending === 1 ? '1 cambio sin guardar' : `${pending} cambios sin guardar`, className: 'text-warning-ink' },
    saving: { icon: Save, text: 'Guardando…', className: 'text-ink-secondary' },
    error: { icon: AlertTriangle, text: 'Error al guardar', className: 'text-danger-ink' },
  }
  const { icon: Icon, text, className } = map[status]
  return (
    <span role="status" data-testid="save-status" className={`flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${className}`}>
      <Icon className="size-3.5" aria-hidden /> {text}
    </span>
  )
}

/** Contenedor del módulo Portada: pestañas de modo y barra de guardado. */
export function PortadaPage() {
  const { can } = useAccess()
  const { status, savedAt, discard, restoreDemo, changes } = usePortada()
  const [saveOpen, setSaveOpen] = useState(false)
  const confirm = useConfirm()
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const menu = useContextMenu()
  const query = params.get('pagina') ? `?pagina=${params.get('pagina')}` : ''
  const dirty = status === 'dirty' || status === 'error'

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (dirty) setSaveOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dirty])

  const tab = (to: string, label: string) => (
    <NavLink
      to={`${to}${query}`}
      className={({ isActive }) =>
        `-mb-px border-b-2 px-3 pt-2 pb-2.5 text-sm font-semibold whitespace-nowrap transition-colors ${isActive ? 'border-primary text-primary' : 'border-transparent text-ink-secondary hover:text-ink'}`
      }
    >
      {label}
    </NavLink>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-end justify-between gap-x-4 border-b border-line-soft bg-white px-5 pt-2">
        <div className="flex items-end gap-5">
          <h1 className="pb-2.5 text-lg font-bold text-ink">Portada</h1>
          <nav aria-label="Modos de Portada" className="flex">
            {/* Cada modo según el perfil de la sesión (ADR 0017). */}
            {can('portada.editar') && tab('/portada/contenido', 'Modo Contenido')}
            {can('portada.estructura') && tab('/portada/template', 'Modo Template')}
          </nav>
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2 pb-2">
          <StatusChip status={status} savedAt={savedAt} pending={changes.total} />
          {!pathname.endsWith('vista-previa') && (
            <NavLink
              to={`/portada/vista-previa${query}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap text-ink-secondary hover:bg-hover hover:text-ink"
            >
              <Eye className="size-4" /> Vista previa
            </NavLink>
          )}
          <Button
            disabled={!dirty}
            onClick={async () => {
              const ok = await confirm({ title: 'Descartar cambios', message: 'Se perderán los cambios hechos desde el último guardado.', confirmLabel: 'Descartar' })
              if (ok) discard()
            }}
          >
            <Undo2 className="size-4" /> Descartar
          </Button>
          <Button variant="primary" onClick={() => setSaveOpen(true)} disabled={!dirty} title="Revisar y guardar (Ctrl+S)" data-testid="save-button">
            <Save className="size-4" /> Guardar
          </Button>
          <IconButton
            label="Más opciones de Portada"
            onClick={(e) => menu.openBelow(e.currentTarget, true)}
          >
            <MoreVertical className="size-4" />
          </IconButton>
        </div>
      </div>
      <Outlet context={{ openSave: () => setSaveOpen(true) } satisfies PortadaOutletContext} />
      {saveOpen && <SaveDialog onClose={() => setSaveOpen(false)} />}
      {menu.position && (
        <ContextMenu
          x={menu.position.x}
          y={menu.position.y}
          label="Más opciones"
          onClose={menu.close}
          items={[
            {
              label: 'Restaurar datos de ejemplo',
              icon: <RotateCcw className="size-4" />,
              danger: true,
              onSelect: async () => {
                const ok = await confirm({
                  title: 'Restaurar datos de ejemplo',
                  message: `Se borrará la portada guardada ${SAVED_IN} y se volverá a la de demostración inicial. Las noticias del módulo Contenidos no cambian.`,
                  confirmLabel: 'Restaurar',
                })
                if (ok) restoreDemo()
              },
            },
          ]}
        />
      )}
    </div>
  )
}
