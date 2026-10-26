import { ArrowLeft, EyeOff, Monitor, Pencil, Smartphone, Tablet } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useElementWidth } from '../../lib/useElementWidth'
import { useContenidos } from '../contenidos/contenidosStoreContext'
import { useSettings } from '../general/settingsStoreContext'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import { BREAKPOINTS } from './catalog'
import { resolveSectionTemplate } from './model'
import { useNoteTemplates } from './noteTemplatesStoreContext'
import { NoteTemplateView } from './NoteTemplateView'
import { sectionSubject } from './section'
import type { Breakpoint } from './types'

const ICON = { desktop: Monitor, tablet: Tablet, mobile: Smartphone }

/**
 * /categorias/:categoryId/vista-previa · La página de una sección como en el sitio (ADR 0020), con la
 * plantilla que le corresponde: la propia, la heredada o la predeterminada.
 */
export function SectionPreviewPage() {
  const { categoryId = '' } = useParams()
  const { categories } = useTaxonomy()
  const { notes } = useContenidos()
  const { templates, defaultSectionId } = useNoteTemplates()
  const { saved: settings } = useSettings()
  const [device, setDevice] = useState<Breakpoint | 'auto'>('auto')
  const { ref, width } = useElementWidth<HTMLDivElement>(1200)
  const subject = sectionSubject(categoryId, categories)
  const choice = subject ? resolveSectionTemplate(categoryId, categories, templates, defaultSectionId) : null
  if (!subject || !choice) {
    return (
      <div className="p-10 text-sm text-ink-secondary">
        No existe la sección.{' '}
        <Link to="/categorias" className="font-medium text-primary underline">
          Volver a Categorías
        </Link>
      </div>
    )
  }
  const { tablet, desktop } = settings.layout.breakpoints
  const bp: Breakpoint = device !== 'auto' ? device : width >= desktop ? 'desktop' : width >= tablet ? 'tablet' : 'mobile'
  const frameWidth = device !== 'auto' ? BREAKPOINTS.find((b) => b.id === device)!.width : 0
  const zoom = frameWidth ? Math.min(1, Math.max(0.25, width / frameWidth)) : 1
  const view = <NoteTemplateView key={categoryId} template={choice.template} section={subject} notes={notes} settings={settings} breakpoint={bp} testId="section-preview" />
  const source = choice.source === 'propia' ? 'elegida en la categoría' : choice.source === 'heredada' ? `heredada de “${choice.from?.name}”` : 'predeterminada de secciones'
  return (
    <div key={categoryId} className="min-h-0 flex-1 overflow-y-auto bg-line-soft p-5">
      <div className="mx-auto mb-3 flex max-w-5xl flex-wrap items-center justify-between gap-3">
        <Link to="/categorias" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> Volver a Categorías
        </Link>
        <p className="text-xs text-ink-secondary" data-testid="section-preview-template" data-template={choice.template.id} data-source={choice.source}>
          Plantilla: <strong className="text-ink">{choice.template.name}</strong> ({source})
        </p>
        <div className="flex items-center gap-2">
          <div className="flex rounded-md bg-hover p-0.5" role="radiogroup" aria-label="Tamaño de pantalla">
            {(['auto', 'desktop', 'tablet', 'mobile'] as const).map((d) => {
              const Icon = d === 'auto' ? null : ICON[d]
              return (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={device === d}
                  onClick={() => setDevice(d)}
                  data-testid={`section-preview-${d}`}
                  className={`inline-flex h-8 items-center gap-1 rounded px-2.5 text-xs font-semibold ${device === d ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
                >
                  {Icon ? <Icon className="size-4" aria-hidden /> : null}
                  {d === 'auto' ? 'Ancho disponible' : <span className="sr-only">{BREAKPOINTS.find((b) => b.id === d)!.label}</span>}
                </button>
              )
            })}
          </div>
          <Link to={`/disenos-secciones/${choice.template.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            <Pencil className="size-4" aria-hidden /> Editar la plantilla
          </Link>
        </div>
      </div>
      {!subject.category.active && (
        <p className="mx-auto mb-3 flex max-w-5xl items-center gap-1.5 rounded-md bg-warning-soft px-3 py-2 text-xs font-medium text-warning-ink" data-testid="section-preview-inactive">
          <EyeOff className="size-3.5 shrink-0" aria-hidden /> La categoría está inactiva.
        </p>
      )}
      <div ref={ref} className="w-full">
        {frameWidth ? (
          <div style={{ width: frameWidth, zoom }} className="mx-auto overflow-hidden bg-white shadow-sm ring-1 ring-line-soft" data-testid="section-preview-frame" data-device={device}>
            {view}
          </div>
        ) : (
          <div className="overflow-hidden shadow-sm">{view}</div>
        )}
      </div>
    </div>
  )
}
