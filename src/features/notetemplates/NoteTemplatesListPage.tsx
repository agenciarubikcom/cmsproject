import { Copy, Pencil, Plus, Power, RotateCcw, Star, Trash2 } from 'lucide-react'
import { SAVED_IN } from '../../lib/api'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, IconButton } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusLabel } from '../../components/ui/StatusLabel'
import { Badge } from '../../components/ui/Field'
import { useToast } from '../../components/ui/toastContext'
import { useContenidos } from '../contenidos/contenidosStoreContext'
import { allElements } from './model'
import { useNoteTemplates } from './noteTemplatesStoreContext'
import type { NoteTemplate } from './types'

function formatDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('es-UY', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** /disenos-notas · Plantillas de la página de una nota (ADR 0010). */
export function NoteTemplatesListPage() {
  const { templates, defaultId, templateFor, createTemplate, duplicateTemplate, setActive, setDefault, deleteTemplate, restoreDemo } = useNoteTemplates()
  const { notes } = useContenidos()
  const confirm = useConfirm()
  const toast = useToast()
  const navigate = useNavigate()

  // Uso real: qué plantilla muestra cada nota (la asignada o la predeterminada).
  const usage = useMemo(() => {
    const m = new Map<string, { total: number; assigned: number }>()
    for (const n of notes) {
      const t = templateFor(n.templateId)
      const u = m.get(t.id) ?? { total: 0, assigned: 0 }
      u.total++
      if (n.templateId === t.id) u.assigned++
      m.set(t.id, u)
    }
    return m
  }, [notes, templateFor])
  const defaultName = templates.find((t) => t.id === defaultId)?.name ?? ''
  // Notas sin plantilla asignada (o con una que ya no existe): siguen a la predeterminada.
  const unassigned = notes.filter((n) => !templates.some((t) => t.id === n.templateId)).length

  const toggle = async (t: NoteTemplate) => {
    if (t.active) {
      const n = usage.get(t.id)?.assigned ?? 0
      const ok = await confirm({
        title: 'Desactivar plantilla',
        message:
          n > 0
            ? `${n} ${n === 1 ? 'nota tiene' : 'notas tienen'} asignada “${t.name}”. Siguen mostrándose con este diseño (nada se rompe), pero la plantilla ya no se ofrece para otras notas. Podés cambiarles la plantilla desde cada nota.`
            : `“${t.name}” deja de ofrecerse en el editor de notas. Se puede volver a activar.`,
        confirmLabel: 'Desactivar',
        tone: 'primary',
      })
      if (ok && (await setActive(t.id, false))) toast.info(`Se desactivó “${t.name}”.`)
    } else if (await setActive(t.id, true)) toast.success(`Se activó “${t.name}”.`)
  }

  const remove = async (t: NoteTemplate) => {
    const n = usage.get(t.id)?.assigned ?? 0
    const ok = await confirm({
      title: 'Eliminar plantilla',
      message: `${n > 0 ? `${n} ${n === 1 ? 'nota la usa' : 'notas la usan'}: van a pasar a mostrarse con la predeterminada (“${defaultName}”). Su contenido no cambia. ` : ''}Se elimina “${t.name}” con su diseño. No se puede deshacer.`,
      confirmLabel: 'Eliminar',
    })
    if (ok && (await deleteTemplate(t.id))) toast.success(`Se eliminó “${t.name}”.`)
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        title="Diseño de notas"
        description="Plantillas de la página de una nota: dónde va cada elemento y con qué estilo. Las notas solo eligen una plantilla; su contenido no se guarda acá. Las notas sin plantilla usan la predeterminada."
        actions={
          <>
            <Button
              onClick={async () => {
                const ok = await confirm({ title: 'Restaurar plantillas de ejemplo', message: `Se borran las plantillas guardadas ${SAVED_IN} (también las de sección) y se cargan las de ejemplo. Las notas con una plantilla que deje de existir pasan a la predeterminada, y las secciones, a la que heredan o la predeterminada.`, confirmLabel: 'Restaurar' })
                if (ok) await restoreDemo()
              }}
            >
              <RotateCcw className="size-4" aria-hidden /> Restaurar ejemplos
            </Button>
            <Button
              variant="primary"
              data-testid="nt-new"
              onClick={async () => {
                const t = await createTemplate('Plantilla nueva')
                if (t) navigate(`/disenos-notas/${t.id}`)
              }}
            >
              <Plus className="size-4" aria-hidden /> Nueva plantilla
            </Button>
          </>
        }
      />
      <div className="max-w-[1200px] space-y-4 p-5 sm:p-6">

        <ul className="grid gap-3 md:grid-cols-2" data-testid="nt-list">
          {templates.filter((t) => t.pageType === 'articulo').map((t) => {
            const u = usage.get(t.id) ?? { total: 0, assigned: 0 }
            const isDefault = t.id === defaultId
            return (
              <li key={t.id} className={`flex flex-col gap-3 rounded-lg border bg-surface p-4 ${t.active ? 'border-line-soft' : 'border-dashed border-line'}`} data-testid={`nt-row-${t.id}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link to={`/disenos-notas/${t.id}`} className="text-sm font-bold text-ink hover:text-primary hover:underline" data-testid={`nt-open-${t.id}`}>
                      {t.name}
                    </Link>
                    <p className="mt-0.5 line-clamp-2 text-xs text-ink-secondary">{t.description || 'Sin descripción.'}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1">
                    {isDefault && <Badge className="bg-primary-soft text-primary ring-primary/20">Predeterminada</Badge>}
                    {t.active ? <StatusLabel tone="success">Activa</StatusLabel> : <StatusLabel tone="neutral">Desactivada</StatusLabel>}
                  </div>
                </div>
                <p className="text-xs text-ink-secondary" data-testid={`nt-usage-${t.id}`}>
                  {t.regions.length} {t.regions.length === 1 ? 'región' : 'regiones'} · {allElements(t).length} elementos · usada por {u.total} {u.total === 1 ? 'nota' : 'notas'}
                  {isDefault && u.total > u.assigned ? ` (${u.total - u.assigned} sin plantilla asignada)` : ''} · modificada {formatDate(t.updatedAt)}
                </p>
                <div className="flex flex-wrap items-center gap-1 border-t border-line-soft pt-2">
                  <Button size="sm" onClick={() => navigate(`/disenos-notas/${t.id}`)}>
                    <Pencil className="size-3.5" aria-hidden /> Editar
                  </Button>
                  <IconButton
                    label={`Duplicar ${t.name}`}
                    data-testid={`nt-dup-${t.id}`}
                    onClick={async () => {
                      const copy = await duplicateTemplate(t.id)
                      if (copy) toast.success(`Se creó “${copy.name}”.`)
                    }}
                  >
                    <Copy className="size-4" />
                  </IconButton>
                  <IconButton label={isDefault ? 'La predeterminada no se puede desactivar' : t.active ? `Desactivar ${t.name}` : `Activar ${t.name}`} disabled={isDefault} onClick={() => toggle(t)} data-testid={`nt-toggle-${t.id}`}>
                    <Power className="size-4" />
                  </IconButton>
                  <IconButton
                    label={isDefault ? 'Ya es la predeterminada' : t.active ? `Usar ${t.name} como predeterminada` : 'Activala para usarla como predeterminada'}
                    disabled={isDefault || !t.active}
                    data-testid={`nt-default-${t.id}`}
                    onClick={async () => {
                      const ok = await confirm({ title: 'Cambiar la predeterminada', message: `Las notas sin plantilla asignada (${unassigned}) pasan a mostrarse con “${t.name}”. Las que tienen una asignada no cambian, y el contenido de ninguna se modifica.`, confirmLabel: 'Usar como predeterminada', tone: 'primary' })
                      if (ok && (await setDefault(t.id))) toast.success(`“${t.name}” es la predeterminada.`)
                    }}
                  >
                    <Star className="size-4" />
                  </IconButton>
                  <IconButton label={isDefault ? 'La predeterminada no se puede eliminar' : `Eliminar ${t.name}`} disabled={isDefault} onClick={() => remove(t)} className="ml-auto" data-testid={`nt-delete-${t.id}`}>
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
