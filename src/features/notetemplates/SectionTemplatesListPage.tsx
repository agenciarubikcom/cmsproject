import { Copy, Pencil, Plus, Power, Star, Trash2 } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, IconButton } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { Badge, Field, Select } from '../../components/ui/Field'
import { surfaceClass } from '../../components/ui/uiStyles'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusLabel } from '../../components/ui/StatusLabel'
import { useToast } from '../../components/ui/toastContext'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import { allElements, resolveSectionTemplate } from './model'
import { useNoteTemplates } from './noteTemplatesStoreContext'
import { sectionPreviewPath } from './section'
import type { NoteTemplate } from './types'

/**
 * Plantillas de las páginas de tags y de autores (ADR 0035): usan las de sección, con su encabezado y su
 * listado filtrado por el tag o la firma. Sin elegir, la predeterminada de secciones.
 */
function ListingTemplatesCard({ sections, defaultName }: { sections: NoteTemplate[]; defaultName: string }) {
  const { tagTemplateId, authorTemplateId, setListingTemplate } = useNoteTemplates()
  const toast = useToast()
  const active = sections.filter((t) => t.active)
  const choose = async (kind: 'tag' | 'autor', id: string) => {
    if (await setListingTemplate(kind, id)) toast.success(kind === 'tag' ? 'Se cambió la plantilla de las páginas de tags.' : 'Se cambió la plantilla de las páginas de autores.')
  }
  const select = (kind: 'tag' | 'autor', value: string, label: string) => (
    <Field label={label} htmlFor={`st-listing-${kind}`}>
      <Select id={`st-listing-${kind}`} value={active.some((t) => t.id === value) ? value : ''} onChange={(e) => void choose(kind, e.target.value)} data-testid={`st-listing-${kind}`}>
        <option value="">La predeterminada de secciones{defaultName ? ` (${defaultName})` : ''}</option>
        {active.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </Select>
    </Field>
  )
  return (
    <section className={`${surfaceClass} space-y-3 p-4`} aria-labelledby="st-listing-title" data-testid="st-listing">
      <div>
        <h2 id="st-listing-title" className="text-sm font-semibold text-ink">
          Páginas de tags y de autores
        </h2>
        <p className="text-xs text-ink-secondary">En el sitio, /tag/… y /autor/… usan una plantilla de sección: su encabezado muestra el tag o la firma, y el listado, sus noticias.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {select('tag', tagTemplateId, 'Plantilla de las páginas de tags')}
        {select('autor', authorTemplateId, 'Plantilla de las páginas de autores')}
      </div>
    </section>
  )
}

/** /disenos-secciones · Plantillas de la página de una sección (categoría, ADR 0020). */
export function SectionTemplatesListPage() {
  const { templates, defaultSectionId, createTemplate, duplicateTemplate, setActive, setDefault, deleteTemplate } = useNoteTemplates()
  const { categories } = useTaxonomy()
  const confirm = useConfirm()
  const toast = useToast()
  const navigate = useNavigate()
  const sections = templates.filter((t) => t.pageType === 'seccion')

  // Qué plantilla muestra cada categoría: la elegida, la heredada o la predeterminada.
  const usage = useMemo(() => {
    const m = new Map<string, { own: string[]; inherited: string[] }>()
    for (const c of categories) {
      const r = resolveSectionTemplate(c.id, categories, templates, defaultSectionId)
      if (!r) continue
      const u = m.get(r.template.id) ?? { own: [], inherited: [] }
      if (r.source === 'propia') u.own.push(c.name)
      else u.inherited.push(c.name)
      m.set(r.template.id, u)
    }
    return m
  }, [categories, templates, defaultSectionId])
  const chosenBy = (t: NoteTemplate) => categories.filter((c) => c.templateId === t.id).length
  const defaultName = sections.find((t) => t.id === defaultSectionId)?.name ?? ''

  const toggle = async (t: NoteTemplate) => {
    if (t.active) {
      const n = chosenBy(t)
      const ok = await confirm({
        title: 'Desactivar plantilla',
        message: n > 0 ? `${n} ${n === 1 ? 'categoría la eligió' : 'categorías la eligieron'}: mientras esté desactivada, usan la que heredan (o la predeterminada). Se puede volver a activar.` : `“${t.name}” deja de ofrecerse en Categorías. Se puede volver a activar.`,
        confirmLabel: 'Desactivar',
        tone: 'primary',
      })
      if (ok && (await setActive(t.id, false))) toast.info(`Se desactivó “${t.name}”.`)
    } else if (await setActive(t.id, true)) toast.success(`Se activó “${t.name}”.`)
  }

  const remove = async (t: NoteTemplate) => {
    const n = chosenBy(t)
    const ok = await confirm({
      title: 'Eliminar plantilla',
      message: `${n > 0 ? `${n} ${n === 1 ? 'categoría la eligió' : 'categorías la eligieron'}: van a usar la que heredan o la predeterminada (“${defaultName}”). ` : ''}Se elimina “${t.name}” con su diseño. No se puede deshacer.`,
      confirmLabel: 'Eliminar',
    })
    if (ok && (await deleteTemplate(t.id))) toast.success(`Se eliminó “${t.name}”.`)
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        title="Diseño de secciones"
        description="Plantillas de la página de una sección (categoría): encabezado, noticias de la sección, módulos y banners. Cada categoría elige la suya en Categorías; si no elige, hereda la de su categoría superior o usa la predeterminada."
        actions={
          <Button
            variant="primary"
            data-testid="st-new"
            onClick={async () => {
              const t = await createTemplate('Plantilla de sección nueva', 'seccion')
              if (t) navigate(`/disenos-secciones/${t.id}`)
            }}
          >
            <Plus className="size-4" aria-hidden /> Nueva plantilla
          </Button>
        }
      />
      <div className="max-w-[1200px] space-y-4 p-5 sm:p-6">
        <ListingTemplatesCard sections={sections} defaultName={defaultName} />
        <ul className="grid gap-3 md:grid-cols-2" data-testid="st-list">
          {sections.map((t) => {
            const u = usage.get(t.id) ?? { own: [], inherited: [] }
            const isDefault = t.id === defaultSectionId
            const total = u.own.length + u.inherited.length
            const sample = categories.find((c) => resolveSectionTemplate(c.id, categories, templates, defaultSectionId)?.template.id === t.id)
            return (
              <li key={t.id} className={`flex flex-col gap-3 rounded-lg border bg-surface p-4 ${t.active ? 'border-line-soft' : 'border-dashed border-line'}`} data-testid={`st-row-${t.id}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link to={`/disenos-secciones/${t.id}`} className="text-sm font-bold text-ink hover:text-primary hover:underline" data-testid={`st-open-${t.id}`}>
                      {t.name}
                    </Link>
                    <p className="mt-0.5 line-clamp-2 text-xs text-ink-secondary">{t.description || 'Sin descripción.'}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1">
                    {isDefault && <Badge className="bg-primary-soft text-primary ring-primary/20">Predeterminada</Badge>}
                    {t.active ? <StatusLabel tone="success">Activa</StatusLabel> : <StatusLabel tone="neutral">Desactivada</StatusLabel>}
                  </div>
                </div>
                <p className="text-xs text-ink-secondary" data-testid={`st-usage-${t.id}`}>
                  {t.regions.length} {t.regions.length === 1 ? 'región' : 'regiones'} · {allElements(t).length} elementos · {total === 0 ? 'ninguna sección la usa' : `la usan ${total} ${total === 1 ? 'sección' : 'secciones'}`}
                  {u.own.length > 0 && ` (elegida en ${u.own.join(', ')})`}
                  {u.inherited.length > 0 && u.own.length > 0 && ` y ${u.inherited.length} por herencia o predeterminada`}
                </p>
                <div className="flex flex-wrap items-center gap-1 border-t border-line-soft pt-2">
                  <Button size="sm" onClick={() => navigate(`/disenos-secciones/${t.id}`)}>
                    <Pencil className="size-3.5" aria-hidden /> Editar
                  </Button>
                  {sample && (
                    <Link to={sectionPreviewPath(sample.id)} className="inline-flex h-8 items-center rounded-md px-2.5 text-xs font-semibold text-ink-2 hover:bg-hover" data-testid={`st-preview-${t.id}`}>
                      Ver en “{sample.name}”
                    </Link>
                  )}
                  <IconButton
                    label={`Duplicar ${t.name}`}
                    data-testid={`st-dup-${t.id}`}
                    onClick={async () => {
                      const copy = await duplicateTemplate(t.id)
                      if (copy) toast.success(`Se creó “${copy.name}”.`)
                    }}
                  >
                    <Copy className="size-4" />
                  </IconButton>
                  <IconButton label={isDefault ? 'La predeterminada no se puede desactivar' : t.active ? `Desactivar ${t.name}` : `Activar ${t.name}`} disabled={isDefault} onClick={() => toggle(t)} data-testid={`st-toggle-${t.id}`}>
                    <Power className="size-4" />
                  </IconButton>
                  <IconButton
                    label={isDefault ? 'Ya es la predeterminada' : t.active ? `Usar ${t.name} como predeterminada` : 'Activala para usarla como predeterminada'}
                    disabled={isDefault || !t.active}
                    data-testid={`st-default-${t.id}`}
                    onClick={async () => {
                      const ok = await confirm({ title: 'Cambiar la predeterminada', message: `Las secciones que no eligen plantilla ni la heredan pasan a mostrarse con “${t.name}”.`, confirmLabel: 'Usar como predeterminada', tone: 'primary' })
                      if (ok && (await setDefault(t.id))) toast.success(`“${t.name}” es la predeterminada de secciones.`)
                    }}
                  >
                    <Star className="size-4" />
                  </IconButton>
                  <IconButton label={isDefault ? 'La predeterminada no se puede eliminar' : `Eliminar ${t.name}`} disabled={isDefault} onClick={() => remove(t)} className="ml-auto" data-testid={`st-delete-${t.id}`}>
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
