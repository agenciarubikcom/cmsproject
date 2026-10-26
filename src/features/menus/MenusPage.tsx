// /menus · Menús del sitio (ADR 0022): menús con categorías, páginas de Portada y enlaces internos o
// externos, y qué menú usa cada tipo de página. La vista previa usa la cabecera del sitio.
import { ArrowDown, ArrowUp, Copy, CornerDownRight, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button, IconButton } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { Badge, Checkbox, Field, Select, TextInput } from '../../components/ui/Field'
import { Notice } from '../../components/ui/Notice'
import { PageHeader } from '../../components/ui/PageHeader'
import { PendingDot } from '../../components/ui/PendingDot'
import { useToast } from '../../components/ui/toastContext'
import { surfaceClass } from '../../components/ui/uiStyles'
import { useSettings } from '../general/settingsStoreContext'
import { SiteHeader } from '../general/site/SiteChrome'
import { CategorySelect } from '../taxonomy/CategorySelect'
import { useMenus } from './menusStoreContext'
import { defaultLabel, emptyTarget, MENU_LIMITS, MENU_PAGE_TYPE_ORDER, MENU_PAGE_TYPES, MENU_TARGETS, menuOverrides, menuUsage, newMenuItem, resolveMenu, validateMenu, type MenuContext } from './model'
import type { MenuItem, MenuTarget, MenuTargetKind, SiteMenu } from './types'

export function MenusPage() {
  const { data, context, saved, createMenu } = useMenus()
  const [selectedId, setSelectedId] = useState(data.menus[0]?.id ?? '')
  const selected = data.menus.find((m) => m.id === selectedId) ?? data.menus[0]
  const [dirty, setDirty] = useState(false)
  const confirm = useConfirm()

  const select = async (id: string) => {
    if (id === selected?.id) return
    if (dirty && !(await confirm({ title: 'Cambios sin guardar', message: 'El menú que estás editando tiene cambios sin guardar. Si cambiás de menú, se pierden.', confirmLabel: 'Descartar cambios' }))) return
    setDirty(false)
    setSelectedId(id)
  }

  const create = async () => {
    if (dirty && !(await confirm({ title: 'Cambios sin guardar', message: 'El menú que estás editando tiene cambios sin guardar. Si creás otro, se pierden.', confirmLabel: 'Descartar cambios' }))) return
    const menu = await createMenu(`Menú ${data.menus.length + 1}`)
    if (menu) {
      setDirty(false)
      setSelectedId(menu.id)
    }
  }

  return (
    // Scroll propio, como las demás pantallas: el área del panel (AppLayout) no lo tiene.
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <PageHeader
        title="Menús"
        description="Menús del sitio con categorías, páginas de Portada y enlaces internos o externos. Elegí cuál usa cada tipo de página."
        actions={
          <Button variant="primary" onClick={() => void create()} disabled={data.menus.length >= MENU_LIMITS.menus} data-testid="menu-create">
            <Plus className="size-4" aria-hidden /> Nuevo menú
          </Button>
        }
      />
      <div className="grid flex-1 items-start gap-5 p-5 sm:p-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="space-y-5">
          {!saved && (
            <Notice tone="info" data-testid="menus-from-general">
              El menú principal sale del que estaba en General › Cabecera. Se guarda como menú propio la primera vez que cambies algo.
            </Notice>
          )}
          <AssignmentsCard />
          <section className={`${surfaceClass} p-4`} aria-label="Menús">
            <h2 className="mb-2 text-sm font-semibold text-ink">Menús</h2>
            <ul className="space-y-1" data-testid="menu-list">
              {data.menus.map((m) => {
                const usage = menuUsage(data, m.id)
                const overrides = menuOverrides(m.id, context).length
                const active = m.id === selected?.id
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => void select(m.id)}
                      aria-current={active ? 'true' : undefined}
                      className={`w-full rounded-md px-3 py-2 text-left transition-colors ${active ? 'bg-primary-soft text-primary' : 'text-ink hover:bg-hover'}`}
                      data-testid={`menu-list-${m.id}`}
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <span className="min-w-0 flex-1 truncate">{m.name}</span>
                        {active && dirty && <PendingDot />}
                      </span>
                      <span className="block text-xs text-ink-secondary">
                        {m.items.length} {m.items.length === 1 ? 'elemento' : 'elementos'} · {usage.length ? usage.map((t) => MENU_PAGE_TYPES[t].label).join(', ') : overrides ? '' : 'sin usar'}
                        {overrides ? `${usage.length ? ' · ' : ''}${overrides} ${overrides === 1 ? 'categoría o página' : 'categorías o páginas'}` : ''}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {data.menus.length === 0 && <p className="text-sm text-ink-secondary">Todavía no hay menús. Creá uno con “Nuevo menú”.</p>}
          </section>
        </div>
        {selected ? <MenuEditor key={selected.id} menu={selected} onDirty={setDirty} onDeleted={() => setSelectedId('')} /> : null}
      </div>
    </div>
  )
}

/** Qué menú usa cada tipo de página. Se guarda al elegir. */
function AssignmentsCard() {
  const { data, setAssignment } = useMenus()
  const toast = useToast()
  return (
    <section className={`${surfaceClass} space-y-4 p-4`} aria-label="Menú por tipo de página" data-testid="menu-assignments">
      <div>
        <h2 className="text-sm font-semibold text-ink">Menú por tipo de página</h2>
        <p className="mt-0.5 text-xs text-ink-secondary">
          La cabecera del sitio muestra el menú elegido para cada tipo de página. Una sección puede elegir otro en Categorías (lo heredan sus subcategorías) y una página de Portada, en Modo Template.
        </p>
      </div>
      {MENU_PAGE_TYPE_ORDER.map((t) => (
        <Field key={t} label={MENU_PAGE_TYPES[t].label} htmlFor={`menu-for-${t}`} hint={MENU_PAGE_TYPES[t].description}>
          <Select
            id={`menu-for-${t}`}
            value={data.assignments[t]}
            onChange={async (e) => {
              if (await setAssignment(t, e.target.value)) toast.success(`${MENU_PAGE_TYPES[t].label}: ${data.menus.find((m) => m.id === e.target.value)?.name ?? 'sin menú'}.`)
            }}
            data-testid={`menu-for-${t}`}
          >
            <option value="">Sin menú</option>
            {data.menus.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
      ))}
    </section>
  )
}

function MenuEditor({ menu, onDirty, onDeleted }: { menu: SiteMenu; onDirty: (dirty: boolean) => void; onDeleted: () => void }) {
  const { data, context, saveMenu, duplicateMenu, deleteMenu } = useMenus()
  const { saved: settings } = useSettings()
  const toast = useToast()
  const confirm = useConfirm()
  const [draft, setDraft] = useState(menu)
  const [showErrors, setShowErrors] = useState(false)
  const dirty = JSON.stringify(draft) !== JSON.stringify(menu)
  useEffect(() => onDirty(dirty), [dirty, onDirty])
  const errors = useMemo(() => validateMenu(draft, context), [draft, context])
  const shown = showErrors ? errors : {}
  const preview = useMemo(() => resolveMenu(draft, context), [draft, context])
  const usage = menuUsage(data, menu.id)
  const overrides = menuOverrides(menu.id, context)

  const setItems = (items: MenuItem[]) => setDraft((d) => ({ ...d, items }))
  const updateItem = (id: string, patch: Partial<MenuItem>) =>
    setItems(draft.items.map((i) => (i.id === id ? { ...i, ...patch } : { ...i, children: i.children.map((c) => (c.id === id ? { ...c, ...patch } : c)) })))
  const removeItem = (id: string) => setItems(draft.items.filter((i) => i.id !== id).map((i) => ({ ...i, children: i.children.filter((c) => c.id !== id) })))
  const move = (list: MenuItem[], index: number, delta: -1 | 1) => {
    const next = [...list]
    const [x] = next.splice(index, 1)
    next.splice(index + delta, 0, x)
    return next
  }
  const moveItem = (parentId: string | null, index: number, delta: -1 | 1) =>
    setItems(parentId ? draft.items.map((i) => (i.id === parentId ? { ...i, children: move(i.children, index, delta) } : i)) : move(draft.items, index, delta))
  const addChild = (parentId: string) => setItems(draft.items.map((i) => (i.id === parentId ? { ...i, children: [...i.children, newMenuItem('categoria')] } : i)))

  const save = async () => {
    if (Object.keys(errors).length) {
      setShowErrors(true)
      toast.error('Revisá los elementos marcados antes de guardar.')
      return
    }
    if (await saveMenu({ ...draft, name: draft.name.trim() })) {
      setShowErrors(false)
      toast.success(`Se guardó “${draft.name.trim()}”.`)
    }
  }

  const remove = async () => {
    if (usage.length || overrides.length) {
      const where = [...usage.map((t) => MENU_PAGE_TYPES[t].label), ...overrides].join(', ')
      await confirm({
        title: 'El menú está en uso',
        message: `“${menu.name}” lo usa: ${where}. Elegí otro menú (o “Sin menú”) en esos lugares antes de eliminarlo: los tipos de página acá, las categorías en Categorías y las páginas en Modo Template.`,
        confirmLabel: 'Entendido',
      })
      return
    }
    if (!(await confirm({ title: 'Eliminar menú', message: `Se elimina “${menu.name}” con todos sus elementos. No se puede deshacer.`, confirmLabel: 'Eliminar' }))) return
    if (await deleteMenu(menu.id)) {
      toast.success(`Se eliminó “${menu.name}”.`)
      onDeleted()
    }
  }

  return (
    <section className="min-w-0 space-y-5" aria-label={`Editar ${menu.name}`} data-testid="menu-editor">
      <div className={`${surfaceClass} space-y-4 p-4`}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1">
            <Field label="Nombre del menú" htmlFor="menu-name" error={shown.name}>
              <TextInput id="menu-name" value={draft.name} maxLength={MENU_LIMITS.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} aria-invalid={Boolean(shown.name)} data-testid="menu-name" />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {dirty && <PendingDot />}
            <Button onClick={() => setDraft(menu)} disabled={!dirty}>
              Descartar
            </Button>
            <Button variant="primary" onClick={() => void save()} disabled={!dirty} data-testid="menu-save">
              Guardar
            </Button>
            <IconButton label="Duplicar menú" onClick={async () => (await duplicateMenu(menu.id)) && toast.success(`Se duplicó “${menu.name}”.`)}>
              <Copy className="size-4" aria-hidden />
            </IconButton>
            <IconButton label="Eliminar menú" onClick={() => void remove()} data-testid="menu-delete">
              <Trash2 className="size-4" aria-hidden />
            </IconButton>
          </div>
        </div>
        <p className="text-xs text-ink-secondary" data-testid="menu-usage">
          {usage.length || overrides.length ? `Lo usan: ${[...usage.map((t) => MENU_PAGE_TYPES[t].label), ...overrides].join(', ')}.` : 'Nadie usa este menú todavía: elegilo en “Menú por tipo de página”, en una categoría o en una página de Portada.'}
        </p>
      </div>

      <div className={`${surfaceClass} overflow-hidden`}>
        <p className="border-b border-line px-4 py-2 text-xs font-semibold text-ink-2">Vista previa (cabecera del sitio)</p>
        <div className="bg-site-bg font-site-body text-site-text" data-testid="menu-preview">
          <SiteHeader settings={{ ...settings, header: { ...settings.header, sticky: false, showNav: true } }} menu={preview} />
          {preview.length === 0 && <p className="px-4 py-3 text-center font-site-meta text-xs text-site-text-secondary">Sin elementos para mostrar.</p>}
        </div>
      </div>

      <div className="space-y-3" data-testid="menu-items">
        {draft.items.map((item, i) => (
          <div key={item.id} className={`${surfaceClass} p-4`}>
            <ItemFields item={item} index={i} count={draft.items.length} error={shown[item.id]} context={context} onChange={(patch) => updateItem(item.id, patch)} onMove={(d) => moveItem(null, i, d)} onRemove={() => removeItem(item.id)} />
            {item.target.kind !== 'buscador' && (
              <div className="mt-4 space-y-3 border-t border-line pt-3 pl-4 sm:pl-6">
                {item.children.map((child, j) => (
                  <div key={child.id} className="flex gap-2">
                    <CornerDownRight className="mt-2 size-4 shrink-0 text-ink-secondary" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <ItemFields item={child} index={j} count={item.children.length} error={shown[child.id]} context={context} child onChange={(patch) => updateItem(child.id, patch)} onMove={(d) => moveItem(item.id, j, d)} onRemove={() => removeItem(child.id)} />
                    </div>
                  </div>
                ))}
                <Button size="sm" variant="ghost" onClick={() => addChild(item.id)} disabled={item.children.length >= MENU_LIMITS.children} data-testid={`menu-add-child-${item.id}`}>
                  <Plus className="size-3.5" aria-hidden /> Agregar al submenú
                </Button>
              </div>
            )}
          </div>
        ))}
        <Button onClick={() => setItems([...draft.items, newMenuItem('categoria')])} disabled={draft.items.length >= MENU_LIMITS.items} data-testid="menu-add-item">
          <Plus className="size-4" aria-hidden /> Agregar elemento
        </Button>
        {draft.items.length >= MENU_LIMITS.items && <p className="text-xs text-ink-secondary">Llegaste al máximo de {MENU_LIMITS.items} elementos de primer nivel.</p>}
      </div>
    </section>
  )
}

function ItemFields({
  item,
  index,
  count,
  error,
  context,
  child = false,
  onChange,
  onMove,
  onRemove,
}: {
  item: MenuItem
  index: number
  count: number
  error?: string
  context: MenuContext
  child?: boolean
  onChange: (patch: Partial<MenuItem>) => void
  onMove: (delta: -1 | 1) => void
  onRemove: () => void
}) {
  const t = item.target
  const id = (f: string) => `menu-${item.id}-${f}`
  const setTarget = (target: MenuTarget) => onChange({ target })
  const fallback = defaultLabel(t, context)
  return (
    <div className="space-y-3" data-testid={`menu-item-${item.id}`}>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-48">
          <Field label={child ? 'Tipo (submenú)' : 'Tipo'} htmlFor={id('kind')}>
            <Select id={id('kind')} value={t.kind} onChange={(e) => setTarget(emptyTarget(e.target.value as MenuTargetKind))} data-testid={`menu-kind-${item.id}`}>
              {(Object.keys(MENU_TARGETS) as MenuTargetKind[]).map((k) => (
                <option key={k} value={k}>
                  {MENU_TARGETS[k].label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="min-w-0 flex-1 basis-56">
          {t.kind === 'categoria' && (
            <Field label="Categoría" htmlFor={id('category')}>
              <CategorySelect id={id('category')} value={t.categoryId} onChange={(categoryId) => setTarget({ ...t, categoryId })} emptyLabel="Elegí una categoría…" aria-invalid={Boolean(error)} data-testid={`menu-category-${item.id}`} />
            </Field>
          )}
          {t.kind === 'pagina' && (
            <Field label="Página de Portada" htmlFor={id('page')}>
              <Select id={id('page')} value={t.pageId} onChange={(e) => setTarget({ ...t, pageId: e.target.value })} aria-invalid={Boolean(error)}>
                <option value="">Elegí una página…</option>
                {!context.pages.some((p) => p.id === t.pageId) && t.pageId && <option value={t.pageId}>(página eliminada)</option>}
                {context.pages
                  .filter((p) => p.kind === 'page')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </Select>
            </Field>
          )}
          {t.kind === 'ruta' && (
            <Field label="Dirección en este sitio" htmlFor={id('path')}>
              <TextInput id={id('path')} value={t.path} maxLength={MENU_LIMITS.path} placeholder="/contacto" spellCheck={false} onChange={(e) => setTarget({ ...t, path: e.target.value.trim() })} aria-invalid={Boolean(error)} data-testid={`menu-path-${item.id}`} />
            </Field>
          )}
          {t.kind === 'buscador' && (
            <Field label="Cómo se ve" htmlFor={id('display')}>
              <Select id={id('display')} value={t.display} onChange={(e) => setTarget({ ...t, display: e.target.value === 'caja' ? 'caja' : 'icono' })} data-testid={`menu-search-display-${item.id}`}>
                <option value="icono">Ícono (lupa)</option>
                <option value="caja">Caja para escribir</option>
              </Select>
            </Field>
          )}
          {t.kind === 'externo' && (
            <Field label="Dirección externa" htmlFor={id('url')}>
              <TextInput id={id('url')} type="url" value={t.url} placeholder="https://…" spellCheck={false} onChange={(e) => setTarget({ ...t, url: e.target.value })} aria-invalid={Boolean(error)} data-testid={`menu-url-${item.id}`} />
            </Field>
          )}
        </div>
        <div className="min-w-0 flex-1 basis-48">
          <Field label="Texto" htmlFor={id('label')}>
            <TextInput id={id('label')} value={item.label} maxLength={MENU_LIMITS.label} placeholder={fallback || 'Texto del enlace'} onChange={(e) => onChange({ label: e.target.value })} data-testid={`menu-label-${item.id}`} />
          </Field>
        </div>
        <div className="flex items-center">
          <IconButton label="Subir" onClick={() => onMove(-1)} disabled={index === 0}>
            <ArrowUp className="size-4" aria-hidden />
          </IconButton>
          <IconButton label="Bajar" onClick={() => onMove(1)} disabled={index === count - 1}>
            <ArrowDown className="size-4" aria-hidden />
          </IconButton>
          <IconButton label="Quitar" onClick={onRemove} data-testid={`menu-remove-${item.id}`}>
            <Trash2 className="size-4" aria-hidden />
          </IconButton>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {t.kind === 'categoria' && !child && <Checkbox label="Sumar sus subcategorías al submenú" checked={t.withChildren} onChange={(e) => setTarget({ ...t, withChildren: e.target.checked })} />}
        {t.kind === 'externo' && <Checkbox label="Abrir en una pestaña nueva" checked={t.newTab} onChange={(e) => setTarget({ ...t, newTab: e.target.checked })} />}
        {t.kind === 'buscador' && t.display === 'caja' && (
          <div className="w-full sm:w-72">
            <Field label="Texto de ayuda en la caja" htmlFor={id('placeholder')}>
              <TextInput id={id('placeholder')} value={t.placeholder} maxLength={MENU_LIMITS.placeholder} placeholder="Buscar noticias" onChange={(e) => setTarget({ ...t, placeholder: e.target.value })} data-testid={`menu-search-placeholder-${item.id}`} />
            </Field>
          </div>
        )}
        {fallback && !item.label.trim() && <Badge className="bg-canvas text-ink-secondary ring-line">Usa el nombre: {fallback}</Badge>}
      </div>
      {error ? (
        <p className="text-xs text-danger-ink" role="alert">
          {error}
        </p>
      ) : (
        <p className="text-xs text-ink-secondary">{MENU_TARGETS[t.kind].hint}</p>
      )}
    </div>
  )
}
