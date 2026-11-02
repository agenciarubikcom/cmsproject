// /categorias y /tags (ADR 0012): listado con búsqueda, filtros, orden y cantidad real de notas;
// crear, editar, activar o desactivar, ordenar (categorías), eliminar resolviendo relaciones y
// revisar posibles duplicados.
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Eye, Merge, Pencil, Plus, Power, Search, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { resolveSectionTemplate } from '../notetemplates/model'
import { useNoteTemplates } from '../notetemplates/noteTemplatesStoreContext'
import { sectionPreviewPath } from '../notetemplates/section'
import { useMemo, useState } from 'react'
import { Button, IconButton } from '../../components/ui/Button'
import { control, Select } from '../../components/ui/Field'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusLabel } from '../../components/ui/StatusLabel'
import { useToast } from '../../components/ui/toastContext'
import { uid } from '../../lib/ids'
import { pageNumbers } from '../../lib/pagination'
import { PAGE_SIZES } from '../contenidos/catalog'
import { useContenidos } from '../contenidos/contenidosStoreContext'
import { categoryPath, categoryTree, childrenOf, emptyCategory, emptyTag } from './model'
import { DeleteTaxonomyDialog, MergeTaxonomyDialog } from './TaxonomyDialogs'
import { TaxonomyEditor } from './TaxonomyEditor'
import { useTaxonomy } from './taxonomyStoreContext'
import type { Category, Tag, TaxonomyKind } from './types'
import { noteCounts } from './usage'
import { MediaImg } from '../../components/ui/MediaImg'

type Row = { id: string; name: string; path: string; slug: string; description: string; image: string; imageAlt: string; active: boolean; depth: number; updatedAt: string; entity: Category | Tag }
type Sort = 'orden' | 'nombre' | 'notas' | 'actualizacion'
type Dialog = { type: 'edit'; entity: Category | Tag; isNew: boolean } | { type: 'delete'; id: string } | { type: 'merge'; ids: string[]; reviewId?: string } | null

const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('es')

export function CategoriesPage() {
  return <TaxonomyPage kind="category" />
}

export function TagsPage() {
  return <TaxonomyPage kind="tag" />
}

function TaxonomyPage({ kind }: { kind: TaxonomyKind }) {
  const { categories, tags, index, review, setActive, moveCategory, dismissReview } = useTaxonomy()
  const { notes } = useContenidos()
  const { templates, defaultSectionId } = useNoteTemplates()
  const toast = useToast()
  const isCat = kind === 'category'
  const [query, setQuery] = useState('')
  const [state, setState] = useState<'todas' | 'activas' | 'inactivas'>('todas')
  const [use, setUse] = useState<'todas' | 'con' | 'sin'>('todas')
  const [sort, setSort] = useState<Sort>(isCat ? 'orden' : 'nombre')
  const [dialog, setDialog] = useState<Dialog>(null)
  const [mergeIds, setMergeIds] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZES[0])
  const counts = useMemo(() => noteCounts(notes, kind), [notes, kind])

  const rows: Row[] = useMemo(() => {
    if (isCat) return categoryTree(categories).map(({ category: c, depth }) => ({ id: c.id, name: c.name, path: categoryPath(index, c.id), slug: c.slug, description: c.description, image: c.image, imageAlt: c.imageAlt, active: c.active, depth, updatedAt: c.updatedAt, entity: c }))
    return tags.map((t) => ({ id: t.id, name: t.name, path: t.name, slug: t.slug, description: t.description, image: t.image, imageAlt: t.imageAlt, active: t.active, depth: 0, updatedAt: t.updatedAt, entity: t }))
  }, [isCat, categories, tags, index])

  const q = normalize(query.trim())
  const shown = rows
    .filter((r) => !q || normalize(r.name).includes(q) || r.slug.includes(q))
    .filter((r) => state === 'todas' || (state === 'activas' ? r.active : !r.active))
    .filter((r) => use === 'todas' || (use === 'con' ? (counts.get(r.id) ?? 0) > 0 : (counts.get(r.id) ?? 0) === 0))
  const sorted =
    sort === 'orden'
      ? shown
      : [...shown].sort((a, b) =>
          sort === 'nombre' ? a.name.localeCompare(b.name, 'es') : sort === 'notas' ? (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || a.name.localeCompare(b.name, 'es') : Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
        )
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const current = Math.min(page, pages)
  const visible = sorted.slice((current - 1) * pageSize, current * pageSize)
  const first = sorted.length === 0 ? 0 : (current - 1) * pageSize + 1
  const last = Math.min(current * pageSize, sorted.length)
  const pending = review.filter((r) => r.kind === kind)
  const label = isCat ? { one: 'categoría', many: 'categorías', title: 'Categorías', newLabel: 'Nueva categoría' } : { one: 'tag', many: 'tags', title: 'Tags', newLabel: 'Nuevo tag' }

  const toggle = async (r: Row) => {
    if (await setActive(kind, r.id, !r.active)) toast.success(`“${r.name}” ${r.active ? 'quedó inactiva: no se ofrece para nuevas notas' : 'está activa'}.`)
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        title={label.title}
        description={<>{isCat ? 'Secciones y categorías del sitio, con jerarquía y orden editorial. Cada nota tiene una categoría principal.' : 'Etiquetas para clasificar y relacionar notas. Las notas las referencian por id: cambiar el nombre se refleja en todas.'} Desactivar no quita nada de las notas: solo deja de ofrecerse para asignar.</>}
        actions={
          <>
            {mergeIds.length >= 2 && (
              <Button onClick={() => setDialog({ type: 'merge', ids: mergeIds })} data-testid="tx-merge-selected">
                <Merge className="size-4" aria-hidden /> Unificar {mergeIds.length}
              </Button>
            )}
            <Button
              variant="primary"
              data-testid="tx-new"
              onClick={() => {
                const now = new Date().toISOString()
                const entity = isCat ? emptyCategory(uid('cat'), now, childrenOf(categories, null).length + 1) : emptyTag(uid('tag'), now)
                setDialog({ type: 'edit', entity, isNew: true })
              }}
            >
              <Plus className="size-4" aria-hidden /> {label.newLabel}
            </Button>
          </>
        }
      />
      <div className="max-w-[1200px] space-y-4 p-5 sm:p-6">

        {pending.length > 0 && (
          <section className="rounded-lg border border-warning/40 bg-warning-soft p-4" aria-label="Posibles duplicados" data-testid="tx-review">
            <h2 className="text-sm font-semibold text-warning-ink">
              {pending.length} {pending.length === 1 ? 'posible duplicado' : 'posibles duplicados'} para revisar
            </h2>
            <p className="mb-2 text-xs text-warning-ink">Tienen la misma dirección y no se unificaron solos: decidí si son lo mismo.</p>
            <ul className="space-y-1.5">
              {pending.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-md bg-white px-3 py-2 text-sm text-ink-2" data-testid={`tx-review-${r.id}`}>
                  <span className="min-w-0 flex-1">{r.reason}</span>
                  <Button size="sm" onClick={() => setDialog({ type: 'merge', ids: r.ids, reviewId: r.id })} data-testid="tx-review-merge">
                    Unificar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    data-testid="tx-review-dismiss"
                    onClick={async () => {
                      if (await dismissReview(r.id)) toast.info('Marcados como distintos.')
                    }}
                  >
                    Son distintos
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="flex flex-wrap items-end gap-3 rounded-lg border border-line bg-surface p-3">
          <label className="min-w-56 flex-[2]">
            <span className="mb-1.5 block text-xs font-semibold text-ink-2">Buscar</span>
            <span className="relative block">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setPage(1)
                }}
                placeholder="Nombre o dirección"
                aria-label={`Buscar ${label.many}`}
                data-testid="tx-search"
                className={`${control} h-9 pl-9`}
              />
            </span>
          </label>
          <label className="min-w-36 flex-1">
            <span className="mb-1.5 block text-xs font-semibold text-ink-2">Estado</span>
            <Select value={state} onChange={(e) => { setState(e.target.value as typeof state); setPage(1) }} data-testid="tx-filter-state">
              <option value="todas">Todos</option>
              <option value="activas">Activos</option>
              <option value="inactivas">Inactivos</option>
            </Select>
          </label>
          <label className="min-w-36 flex-1">
            <span className="mb-1.5 block text-xs font-semibold text-ink-2">Uso</span>
            <Select value={use} onChange={(e) => { setUse(e.target.value as typeof use); setPage(1) }} data-testid="tx-filter-use">
              <option value="todas">Todos</option>
              <option value="con">Con notas</option>
              <option value="sin">Sin notas</option>
            </Select>
          </label>
          <label className="min-w-40 flex-1">
            <span className="mb-1.5 block text-xs font-semibold text-ink-2">Orden</span>
            <Select value={sort} onChange={(e) => { setSort(e.target.value as Sort); setPage(1) }} data-testid="tx-sort">
              {isCat && <option value="orden">Orden editorial (árbol)</option>}
              <option value="nombre">Nombre</option>
              <option value="notas">Más notas</option>
              <option value="actualizacion">Últimas modificadas</option>
            </Select>
          </label>
        </div>

        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          {rows.length === 0 ? (
            <p className="p-8 text-center text-sm text-ink-secondary" data-testid="tx-empty">
              Todavía no hay {label.many}. Creá {isCat ? 'la primera' : 'el primero'} con “{label.newLabel}”.
            </p>
          ) : sorted.length === 0 ? (
            <p className="p-8 text-center text-sm text-ink-secondary" data-testid="tx-no-results">
              Ningún resultado con estos filtros.
            </p>
          ) : (
            <table className="w-full text-left text-sm" data-testid="tx-table">
              <thead className="border-b border-line bg-canvas/60 text-xs text-ink-secondary">
                <tr>
                  <th className="w-8 px-3 py-2.5">
                    <span className="sr-only">Seleccionar para unificar</span>
                  </th>
                  <th className="px-3 py-2.5 font-semibold">Nombre</th>
                  <th className="hidden px-3 py-2.5 font-semibold md:table-cell">Dirección</th>
                  {isCat && <th className="hidden px-3 py-2.5 font-semibold lg:table-cell">Plantilla</th>}
                  <th className="px-3 py-2.5 text-right font-semibold">Notas</th>
                  <th className="px-3 py-2.5 font-semibold">Estado</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => {
                  const n = counts.get(r.id) ?? 0
                  const siblings = isCat ? childrenOf(categories, (r.entity as Category).parentId) : []
                  const pos = siblings.findIndex((s) => s.id === r.id)
                  return (
                    <tr key={r.id} className="border-b border-line-soft last:border-0 hover:bg-canvas/60" data-testid={`tx-row-${r.id}`} data-name={r.name}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label={`Elegir ${r.name} para unificar`}
                          checked={mergeIds.includes(r.id)}
                          onChange={(e) => setMergeIds((ids) => (e.target.checked ? [...ids, r.id] : ids.filter((x) => x !== r.id)))}
                          className="accent-primary"
                          data-testid={`tx-pick-${r.id}`}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2.5" style={sort === 'orden' ? { paddingLeft: r.depth * 20 } : undefined}>
                          {r.image ? (
                            <MediaImg src={r.image} alt={r.imageAlt} sizes="36px" className="size-9 shrink-0 rounded object-cover ring-1 ring-line-soft" data-testid={`tx-thumb-${r.id}`} />
                          ) : (
                            <span className="size-9 shrink-0 rounded bg-hover" aria-hidden />
                          )}
                          <div className="min-w-0">
                            <button type="button" className="font-semibold text-ink hover:text-primary hover:underline" onClick={() => setDialog({ type: 'edit', entity: r.entity, isNew: false })} data-testid={`tx-open-${r.id}`}>
                              {sort === 'orden' || !isCat ? r.name : r.path}
                            </button>
                            {r.description && <p className="line-clamp-1 text-xs text-ink-secondary">{r.description}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="hidden px-3 py-2 font-mono text-xs text-ink-secondary md:table-cell">/{r.slug}</td>
                      {isCat && (
                        <td className="hidden px-3 py-2 text-xs lg:table-cell" data-testid={`tx-template-${r.id}`}>
                          {(() => {
                            const choice = resolveSectionTemplate(r.id, categories, templates, defaultSectionId)
                            if (!choice) return '—'
                            return (
                              <>
                                <span className="font-medium text-ink-2">{choice.template.name}</span>
                                <span className="block text-ink-secondary">{choice.source === 'propia' ? 'Elegida' : choice.source === 'heredada' ? `Heredada de ${choice.from?.name}` : 'Predeterminada'}</span>
                              </>
                            )
                          })()}
                        </td>
                      )}
                      <td className="px-3 py-2 text-right tabular-nums text-ink-2" data-testid={`tx-count-${r.id}`}>
                        {n}
                      </td>
                      <td className="px-3 py-2">
                        {r.active ? <StatusLabel tone="success">Activo</StatusLabel> : <StatusLabel tone="neutral">Inactivo</StatusLabel>}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex justify-end gap-0.5">
                          {isCat && sort === 'orden' && (
                            <>
                              <IconButton label={`Subir ${r.name}`} disabled={pos <= 0} onClick={() => void moveCategory(r.id, -1)}>
                                <ArrowUp className="size-4" />
                              </IconButton>
                              <IconButton label={`Bajar ${r.name}`} disabled={pos < 0 || pos >= siblings.length - 1} onClick={() => void moveCategory(r.id, 1)}>
                                <ArrowDown className="size-4" />
                              </IconButton>
                            </>
                          )}
                          {isCat && (
                            <Link to={sectionPreviewPath(r.id)} aria-label={`Ver la sección ${r.name}`} title="Ver la sección con su plantilla" className="inline-flex size-8 items-center justify-center rounded-md text-ink-secondary hover:bg-hover hover:text-ink" data-testid={`tx-view-${r.id}`}>
                              <Eye className="size-4" aria-hidden />
                            </Link>
                          )}
                          <IconButton label={`Editar ${r.name}`} onClick={() => setDialog({ type: 'edit', entity: r.entity, isNew: false })}>
                            <Pencil className="size-4" />
                          </IconButton>
                          <IconButton label={r.active ? `Desactivar ${r.name}` : `Activar ${r.name}`} onClick={() => void toggle(r)} data-testid={`tx-toggle-${r.id}`}>
                            <Power className="size-4" />
                          </IconButton>
                          <IconButton label={`Eliminar ${r.name}`} onClick={() => setDialog({ type: 'delete', id: r.id })} data-testid={`tx-delete-${r.id}`}>
                            <Trash2 className="size-4" />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          {sorted.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft px-4 py-2.5 text-xs text-ink-secondary">
              <p role="status" data-testid="tx-range">
                Mostrando {first}–{last} de {sorted.length}
              </p>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2">
                  Filas por página
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value))
                      setPage(1)
                    }}
                    data-testid="tx-page-size"
                    className="h-8 rounded-md border-0 bg-surface pr-8 pl-2.5 text-xs text-ink ring-1 ring-line ring-inset focus:ring-2 focus:ring-primary focus:outline-none"
                  >
                    {PAGE_SIZES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <nav aria-label="Paginación" className="flex items-center gap-1">
                  <IconButton label="Página anterior" disabled={current <= 1} onClick={() => setPage(current - 1)}>
                    <ChevronLeft className="size-4" />
                  </IconButton>
                  {pageNumbers(current, pages).map((n, i) =>
                    n === '…' ? (
                      <span key={`gap-${i}`} className="px-1" aria-hidden>
                        …
                      </span>
                    ) : (
                      <button
                        key={n}
                        type="button"
                        aria-current={n === current ? 'page' : undefined}
                        aria-label={`Página ${n}`}
                        onClick={() => setPage(n)}
                        className={`size-8 rounded-md text-xs font-semibold ${n === current ? 'bg-primary text-white' : 'text-ink-2 hover:bg-hover'}`}
                      >
                        {n}
                      </button>
                    ),
                  )}
                  <IconButton label="Página siguiente" disabled={current >= pages} onClick={() => setPage(current + 1)}>
                    <ChevronRight className="size-4" />
                  </IconButton>
                </nav>
              </div>
            </div>
          )}
        </div>
        <p className="text-xs text-ink-secondary" data-testid="tx-summary">
          {rows.length} {rows.length === 1 ? label.one : label.many} · {rows.filter((r) => r.active).length} activos · {rows.filter((r) => (counts.get(r.id) ?? 0) === 0).length} sin notas
        </p>
      </div>

      {dialog?.type === 'edit' &&
        (isCat ? (
          <TaxonomyEditor
            kind="category"
            initial={dialog.entity as Category}
            isNew={dialog.isNew}
            onClose={() => setDialog(null)}
            onSaved={(c) => {
              toast.success(dialog.isNew ? `Se creó “${c.name.trim()}”.` : 'Cambios guardados.')
              setDialog(null)
            }}
          />
        ) : (
          <TaxonomyEditor
            kind="tag"
            initial={dialog.entity as Tag}
            isNew={dialog.isNew}
            onClose={() => setDialog(null)}
            onSaved={(t) => {
              toast.success(dialog.isNew ? `Se creó “${t.name.trim()}”.` : 'Cambios guardados.')
              setDialog(null)
            }}
          />
        ))}
      {dialog?.type === 'delete' && <DeleteTaxonomyDialog kind={kind} id={dialog.id} onClose={() => setDialog(null)} />}
      {dialog?.type === 'merge' && (
        <MergeTaxonomyDialog
          kind={kind}
          ids={dialog.ids}
          reviewId={dialog.reviewId}
          onClose={() => {
            setDialog(null)
            setMergeIds([])
          }}
        />
      )}
    </div>
  )
}
