// Plantilla de la página de una sección, en el formulario de la categoría (ADR 0020). Vacío = hereda:
// la de la categoría superior más cercana que eligió una o, si ninguna, la predeterminada de secciones.
import { Link } from 'react-router-dom'
import { Field, Select } from '../../components/ui/Field'
import type { Category } from '../taxonomy/types'
import { resolveSectionTemplate } from './model'
import { useNoteTemplates } from './noteTemplatesStoreContext'

export function SectionTemplateField({ category, categories, onChange }: { category: Category; categories: Category[]; onChange: (templateId: string | undefined) => void }) {
  const { templates, defaultSectionId } = useNoteTemplates()
  const sections = templates.filter((t) => t.pageType === 'seccion')
  // Lo que heredaría con el padre elegido ahora (la categoría puede ser nueva o haber cambiado de padre).
  const others = categories.filter((c) => c.id !== category.id)
  const inherited = resolveSectionTemplate(category.id, [...others, { ...category, templateId: undefined }], templates, defaultSectionId)
  const inheritLabel = inherited ? `Heredar: ${inherited.template.name} (${inherited.source === 'heredada' ? `de ${inherited.from?.name}` : 'predeterminada'})` : 'Heredar'
  const chosen = category.templateId ? sections.find((t) => t.id === category.templateId) : undefined
  return (
    <Field
      label="Plantilla de la sección"
      htmlFor="tx-template"
      hint={
        <>
          Cómo se ve la página de esta sección.{' '}
          <Link to="/disenos-secciones" className="font-medium text-primary hover:underline">
            Diseño de secciones
          </Link>
        </>
      }
      error={category.templateId && (!chosen || !chosen.active) ? 'Esa plantilla ya no está disponible: se usa la heredada.' : undefined}
    >
      <Select id="tx-template" data-testid="tx-template" value={category.templateId ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
        <option value="">{inheritLabel}</option>
        {category.templateId && !chosen && <option value={category.templateId}>(plantilla eliminada)</option>}
        {sections
          .filter((t) => t.active || t.id === category.templateId)
          .map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {t.id === defaultSectionId ? ' (predeterminada)' : ''}
              {t.active ? '' : ' (inactiva)'}
            </option>
          ))}
      </Select>
    </Field>
  )
}
