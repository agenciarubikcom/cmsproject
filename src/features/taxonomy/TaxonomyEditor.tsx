// Formulario de una categoría o un tag (ADR 0012), en un diálogo. Valida igual que el store
// (validateCategory / validateTag): nombre obligatorio y dirección única. La dirección sigue al
// nombre en las nuevas hasta que se edita a mano.
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Checkbox, Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { ImageInput } from '../../components/ui/ImageInput'
import { Modal } from '../../components/ui/Modal'
import type { ImageRules } from '../../lib/imageSafety'
import { categoryPath, categoryTree, descendantIds, TAXONOMY_LIMITS, toSlug, validateCategory, validateTag, type TaxonomyErrors } from './model'
import { useTaxonomy } from './taxonomyStoreContext'
import { SectionTemplateField } from '../notetemplates/SectionTemplateField'
import { MenuOverrideSelect, MenusLink } from '../menus/MenuOverrideField'
import type { Category, Tag } from './types'

/** Imagen de una categoría o un tag: liviana, sin scripts (lib/imageSafety). */
const TAXONOMY_IMAGE_RULES: ImageRules = { formats: ['png', 'jpeg', 'webp', 'svg'], maxBytes: 300_000 }

type Props =
  | { kind: 'category'; initial: Category; isNew: boolean; onClose: () => void; onSaved: (c: Category) => void }
  | { kind: 'tag'; initial: Tag; isNew: boolean; onClose: () => void; onSaved: (t: Tag) => void }

function Counter({ value, max }: { value: number; max: number }) {
  return <span className={`text-[11px] tabular-nums ${value > max ? 'font-semibold text-danger-ink' : 'text-ink-secondary'}`}>{value}/{max}</span>
}

export function TaxonomyEditor(props: Props) {
  const { categories, tags, index, saveCategory, saveTag } = useTaxonomy()
  const [draft, setDraft] = useState<Category | Tag>(props.initial)
  const [slugTouched, setSlugTouched] = useState(!props.isNew)
  const [showErrors, setShowErrors] = useState(false)
  const [serverErrors, setServerErrors] = useState<TaxonomyErrors>({})
  const [saving, setSaving] = useState(false)
  const isCategory = props.kind === 'category'
  const cat = draft as Category
  const what = isCategory ? 'categoría' : 'tag'

  const errors: TaxonomyErrors = isCategory ? validateCategory(cat, categories) : validateTag(draft as Tag, tags)
  const shown = showErrors ? { ...errors, ...serverErrors } : {}
  const set = (patch: Partial<Category>) => {
    setServerErrors({})
    setDraft((d) => ({ ...d, ...patch }) as Category | Tag)
  }
  const setName = (name: string) => set(slugTouched ? { name } : { name, slug: toSlug(name) })

  // Padre posible: cualquiera menos ella misma y sus subcategorías (no se forman ciclos).
  const blocked = isCategory ? new Set(descendantIds(categories, draft.id)) : new Set<string>()
  const parents = categoryTree(categories).filter(({ category }) => !blocked.has(category.id))

  const submit = async () => {
    setShowErrors(true)
    if (Object.keys(errors).length) return
    setSaving(true)
    const result = isCategory ? await saveCategory(cat) : await saveTag(draft as Tag)
    setSaving(false)
    if (!result.ok) {
      setServerErrors(result.errors)
      return
    }
    if (props.kind === 'category') props.onSaved(cat)
    else props.onSaved(draft as Tag)
  }

  const id = (s: string) => `tx-${s}`
  return (
    <Modal
      open
      width="lg"
      title={props.isNew ? `Nueva ${isCategory ? 'categoría' : 'etiqueta (tag)'}` : `Editar ${isCategory ? 'categoría' : 'tag'}`}
      subtitle={props.isNew ? undefined : draft.name}
      onClose={props.onClose}
      footer={
        <>
          <Button onClick={props.onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void submit()} disabled={saving} data-testid="tx-save">
            {props.isNew ? `Crear ${what}` : 'Guardar cambios'}
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
        data-testid="tx-form"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre" htmlFor={id('name')} error={shown.name} aside={<Counter value={draft.name.length} max={TAXONOMY_LIMITS.name} />}>
            <TextInput id={id('name')} data-testid="tx-name" value={draft.name} maxLength={TAXONOMY_LIMITS.name + 20} onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(shown.name)} autoFocus />
          </Field>
          <Field label="Dirección (slug)" htmlFor={id('slug')} error={shown.slug} hint={slugTouched ? 'Única en el medio. Cambiarla en algo publicado rompe enlaces.' : 'Se genera del nombre; podés editarla.'}>
            <TextInput
              id={id('slug')}
              data-testid="tx-slug"
              value={draft.slug}
              maxLength={TAXONOMY_LIMITS.slug}
              spellCheck={false}
              onChange={(e) => {
                setSlugTouched(true)
                set({ slug: e.target.value.toLowerCase() })
              }}
              aria-invalid={Boolean(shown.slug)}
              className="font-mono text-xs"
            />
          </Field>
        </div>

        {isCategory && (
          <Field label="Categoría padre" htmlFor={id('parent')} error={shown.parentId} hint={`Opcional. Hasta ${TAXONOMY_LIMITS.depth} niveles.`}>
            <Select id={id('parent')} data-testid="tx-parent" value={cat.parentId ?? ''} onChange={(e) => set({ parentId: e.target.value || null })} aria-invalid={Boolean(shown.parentId)}>
              <option value="">Sin padre (primer nivel)</option>
              {parents.map(({ category }) => (
                <option key={category.id} value={category.id}>
                  {categoryPath(index, category.id)}
                  {category.active ? '' : ' (inactiva)'}
                </option>
              ))}
            </Select>
          </Field>
        )}

        {isCategory && <SectionTemplateField category={cat} categories={categories} onChange={(templateId) => set({ templateId })} />}

        {isCategory && (
          <Field label="Menú de la sección" htmlFor="tx-menu" hint={<>Lo usan las páginas de esta sección y de sus subcategorías que no elijan otro. <MenusLink /></>}>
            {/* Lo heredado se calcula con el padre elegido ahora y sin el menú propio. */}
            <MenuOverrideSelect
              id="tx-menu"
              data-testid="tx-menu"
              value={cat.menuId}
              onChange={(menuId) => set({ menuId })}
              subject={{ pageType: 'seccion', categoryId: cat.id }}
              categories={[...categories.filter((c) => c.id !== cat.id), { ...cat, menuId: undefined }]}
            />
          </Field>
        )}

        <Field label="Descripción" htmlFor={id('description')} error={shown.description} hint="Opcional. Texto plano." aside={<Counter value={draft.description.length} max={TAXONOMY_LIMITS.description} />}>
          <TextArea id={id('description')} data-testid="tx-description" rows={3} value={draft.description} onChange={(e) => set({ description: e.target.value })} aria-invalid={Boolean(shown.description)} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <ImageInput
            id="tx-image"
            label="Imagen (opcional)"
            value={draft.image}
            onChange={(image) => set({ image })}
            rules={TAXONOMY_IMAGE_RULES}
            hint="PNG, JPG, WebP o SVG (sin scripts), hasta 300 KB, o una URL https."
            previewClass="max-h-24"
            replaceLabel="Reemplazar imagen"
          />
          <Field label="Texto alternativo de la imagen" htmlFor={id('alt')} error={shown.imageAlt} hint={draft.image ? 'Describí la imagen para lectores de pantalla.' : 'Se usa si cargás una imagen.'} aside={<Counter value={draft.imageAlt.length} max={TAXONOMY_LIMITS.imageAlt} />}>
            <TextInput id={id('alt')} data-testid="tx-alt" value={draft.imageAlt} onChange={(e) => set({ imageAlt: e.target.value })} aria-invalid={Boolean(shown.imageAlt)} />
          </Field>
        </div>

        {isCategory && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Título SEO" htmlFor={id('seo-title')} error={shown.seoTitle} hint="Opcional. Vacío: se usa el nombre." aside={<Counter value={cat.seoTitle.length} max={TAXONOMY_LIMITS.seoTitle} />}>
              <TextInput id={id('seo-title')} data-testid="tx-seo-title" value={cat.seoTitle} onChange={(e) => set({ seoTitle: e.target.value })} aria-invalid={Boolean(shown.seoTitle)} />
            </Field>
            <Field label="Descripción SEO" htmlFor={id('seo-desc')} error={shown.seoDescription} hint="Opcional. Vacía: se usa la descripción." aside={<Counter value={cat.seoDescription.length} max={TAXONOMY_LIMITS.seoDescription} />}>
              <TextArea id={id('seo-desc')} data-testid="tx-seo-description" rows={2} value={cat.seoDescription} onChange={(e) => set({ seoDescription: e.target.value })} aria-invalid={Boolean(shown.seoDescription)} />
            </Field>
          </div>
        )}

        <Checkbox
          label={`Activa: se ofrece para asignar a notas${isCategory ? '' : ' (las notas que ya lo tienen lo conservan aunque esté inactivo)'}`}
          checked={draft.active}
          onChange={(e) => set({ active: e.target.checked })}
          data-testid="tx-active"
        />
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  )
}
