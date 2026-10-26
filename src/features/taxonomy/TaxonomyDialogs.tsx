// Eliminar y unificar categorías o tags (ADR 0012). Nada se borra en silencio:
// - notas asociadas: se reasignan a otra categoría (obligatorio) o, en tags, se quitan o pasan a otro tag;
// - subcategorías: pasan a depender del padre de la eliminada (se avisa);
// - referencias en Portada, bloques, plantillas, módulos o menús: hay que cambiarlas antes (o desactivar en su lugar).
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Field, Select } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { Notice } from '../../components/ui/Notice'
import { useToast } from '../../components/ui/toastContext'
import { useContenidos } from '../contenidos/contenidosStoreContext'
import { useNoteTemplates } from '../notetemplates/noteTemplatesStoreContext'
import { usePortada } from '../portada/portadaStoreContext'
import { useModules } from '../reutilizables/modulesStoreContext'
import { useMenus } from '../menus/menusStoreContext'
import { categoryPath, categoryTree, childrenOf } from './model'
import { useTaxonomy } from './taxonomyStoreContext'
import type { TaxonomyKind } from './types'
import { noteCounts, taxonomyReferences } from './usage'

function useUsage() {
  const { notes } = useContenidos()
  const { data } = usePortada()
  const { templates } = useNoteTemplates()
  const { modules } = useModules()
  const { data: menus } = useMenus()
  return { notes, refs: (kind: TaxonomyKind, id: string) => taxonomyReferences(kind, id, { notes, portada: data, templates, modules, menus: menus.menus }), counts: (kind: TaxonomyKind) => noteCounts(notes, kind) }
}

function ReferencesBlock({ refs, what }: { refs: string[]; what: string }) {
  if (refs.length === 0) return null
  return (
    <div className="rounded-md bg-warning-soft p-3 text-sm text-warning-ink" data-testid="tx-refs">
      <p className="font-semibold">No se puede eliminar todavía: {what} se usa en {refs.length === 1 ? 'un lugar' : `${refs.length} lugares`} fuera de las notas.</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
        {refs.slice(0, 8).map((r) => (
          <li key={r}>{r}</li>
        ))}
        {refs.length > 8 && <li>y {refs.length - 8} más…</li>}
      </ul>
      <p className="mt-1.5 text-xs">Cambiá esas referencias (o desactivá en lugar de eliminar: deja de ofrecerse y no rompe nada).</p>
    </div>
  )
}

export function DeleteTaxonomyDialog({ kind, id, onClose }: { kind: TaxonomyKind; id: string; onClose: () => void }) {
  const { categories, tags, index, deleteCategory, deleteTag } = useTaxonomy()
  const { updateNotes } = useContenidos()
  const toast = useToast()
  const usage = useUsage()
  const [target, setTarget] = useState('')
  const [tagAction, setTagAction] = useState<'quitar' | 'pasar'>('quitar')
  const [busy, setBusy] = useState(false)
  const entity = kind === 'category' ? index.categories.get(id) : index.tags.get(id)
  if (!entity) return null
  const count = usage.counts(kind).get(id) ?? 0
  const refs = usage.refs(kind, id)
  const children = kind === 'category' ? childrenOf(categories, id) : []
  const parent = kind === 'category' ? index.categories.get(index.categories.get(id)?.parentId ?? '') : undefined
  const needsTarget = count > 0 && (kind === 'category' || tagAction === 'pasar')
  const canDelete = refs.length === 0 && (!needsTarget || Boolean(target))

  const run = async () => {
    setBusy(true)
    let moved = 0
    if (count > 0) {
      moved =
        kind === 'category'
          ? await updateNotes((n) => (n.categoryId === id ? { ...n, categoryId: target } : n))
          : await updateNotes((n) => {
              if (!n.tagIds.includes(id)) return n
              const rest = n.tagIds.filter((t) => t !== id)
              return { ...n, tagIds: tagAction === 'pasar' && !rest.includes(target) ? [...rest, target] : rest }
            })
      if (moved < 0) {
        setBusy(false)
        return
      }
    }
    const ok = kind === 'category' ? await deleteCategory(id) : await deleteTag(id)
    setBusy(false)
    if (ok) {
      toast.success(`Se eliminó “${entity.name}”${moved > 0 ? ` y se actualizaron ${moved} ${moved === 1 ? 'nota' : 'notas'}` : ''}.`)
      onClose()
    }
  }

  const what = kind === 'category' ? 'la categoría' : 'el tag'
  return (
    <Modal
      open
      title={`Eliminar ${kind === 'category' ? 'categoría' : 'tag'}`}
      subtitle={entity.name}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="danger" disabled={!canDelete || busy} onClick={() => void run()} data-testid="tx-delete-confirm">
            Eliminar
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-ink-2" data-testid="tx-delete-dialog">
        <ReferencesBlock refs={refs} what={what} />
        {count === 0 ? (
          <p>No tiene notas asociadas.</p>
        ) : kind === 'category' ? (
          <Field label={`Tiene ${count} ${count === 1 ? 'nota' : 'notas'}: pasarlas a`} htmlFor="tx-delete-target" hint="Toda nota necesita una sección.">
            <Select id="tx-delete-target" data-testid="tx-delete-target" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Elegí otra categoría…</option>
              {categoryTree(categories)
                .filter(({ category }) => category.id !== id)
                .map(({ category }) => (
                  <option key={category.id} value={category.id}>
                    {categoryPath(index, category.id)}
                    {category.active ? '' : ' (inactiva)'}
                  </option>
                ))}
            </Select>
          </Field>
        ) : (
          <fieldset className="space-y-1.5">
            <legend className="mb-1 font-semibold text-ink">
              Lo tienen {count} {count === 1 ? 'nota' : 'notas'}:
            </legend>
            <label className="flex items-center gap-2">
              <input type="radio" name="tag-action" checked={tagAction === 'quitar'} onChange={() => setTagAction('quitar')} className="accent-primary" data-testid="tx-tag-remove" />
              Quitar el tag de esas notas
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="tag-action" checked={tagAction === 'pasar'} onChange={() => setTagAction('pasar')} className="accent-primary" data-testid="tx-tag-move" />
              Reemplazarlo por otro tag
            </label>
            {tagAction === 'pasar' && (
              <Select aria-label="Tag de reemplazo" data-testid="tx-delete-target" value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">Elegí el tag…</option>
                {[...tags]
                  .filter((t) => t.id !== id)
                  .sort((a, b) => a.name.localeCompare(b.name, 'es'))
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                      {t.active ? '' : ' (inactivo)'}
                    </option>
                  ))}
              </Select>
            )}
          </fieldset>
        )}
        {children.length > 0 && (
          <Notice tone="warning">
            Sus {children.length} subcategorías ({children.map((c) => c.name).join(', ')}) pasan a {parent ? `depender de “${parent.name}”` : 'primer nivel'}.
          </Notice>
        )}
        <p className="text-xs text-ink-secondary">No se puede deshacer. El contenido de las notas no cambia, solo su clasificación.</p>
      </div>
    </Modal>
  )
}

/** Unificar dos categorías o tags que son lo mismo (posible duplicado de la migración o a mano). */
export function MergeTaxonomyDialog({ kind, ids, reviewId, onClose }: { kind: TaxonomyKind; ids: string[]; reviewId?: string; onClose: () => void }) {
  const { index, deleteCategory, deleteTag, dismissReview, categories } = useTaxonomy()
  const { updateNotes } = useContenidos()
  const toast = useToast()
  const usage = useUsage()
  const items = ids.map((id) => (kind === 'category' ? index.categories.get(id) : index.tags.get(id))).filter((x): x is NonNullable<typeof x> => Boolean(x))
  const [keep, setKeep] = useState(items[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const counts = usage.counts(kind)
  const others = items.filter((i) => i.id !== keep)
  const refs = others.flatMap((o) => usage.refs(kind, o.id))
  const kids = kind === 'category' ? others.flatMap((o) => childrenOf(categories, o.id)) : []

  const run = async () => {
    setBusy(true)
    const drop = new Set(others.map((o) => o.id))
    const moved =
      kind === 'category'
        ? await updateNotes((n) => (drop.has(n.categoryId) ? { ...n, categoryId: keep } : n))
        : await updateNotes((n) => {
            if (!n.tagIds.some((t) => drop.has(t))) return n
            const next = n.tagIds.map((t) => (drop.has(t) ? keep : t))
            return { ...n, tagIds: [...new Set(next)] }
          })
    if (moved < 0) {
      setBusy(false)
      return
    }
    for (const o of others) {
      if (kind === 'category') await deleteCategory(o.id)
      else await deleteTag(o.id)
    }
    if (reviewId) await dismissReview(reviewId)
    setBusy(false)
    toast.success(`Se unificó en “${items.find((i) => i.id === keep)?.name}”${moved > 0 ? ` (${moved} ${moved === 1 ? 'nota actualizada' : 'notas actualizadas'})` : ''}.`)
    onClose()
  }

  return (
    <Modal
      open
      title={`Unificar ${kind === 'category' ? 'categorías' : 'tags'}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" disabled={busy || refs.length > 0 || others.length === 0} onClick={() => void run()} data-testid="tx-merge-confirm">
            Unificar
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-ink-2" data-testid="tx-merge-dialog">
        <fieldset className="space-y-1.5">
          <legend className="mb-1 font-semibold text-ink">¿Cuál se conserva?</legend>
          {items.map((i) => (
            <label key={i.id} className="flex items-center gap-2">
              <input type="radio" name="merge-keep" checked={keep === i.id} onChange={() => setKeep(i.id)} className="accent-primary" data-testid={`tx-merge-keep-${i.id}`} />
              <span>
                <strong className="text-ink">{i.name}</strong> <span className="font-mono text-xs text-ink-secondary">/{i.slug}</span> · {counts.get(i.id) ?? 0} notas
              </span>
            </label>
          ))}
        </fieldset>
        <p>Las notas de {others.map((o) => `“${o.name}”`).join(', ')} pasan a la que se conserva, y {others.length === 1 ? 'esa se elimina' : 'esas se eliminan'}.</p>
        {kids.length > 0 && <Notice tone="warning">Sus subcategorías ({kids.map((c) => c.name).join(', ')}) pasan a depender del padre de la eliminada.</Notice>}
        <ReferencesBlock refs={refs} what={others.length === 1 ? `“${others[0].name}”` : 'alguna'} />
      </div>
    </Modal>
  )
}
