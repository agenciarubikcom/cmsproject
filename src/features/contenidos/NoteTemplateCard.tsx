// Plantilla de diseño de una nota (ADR 0010). La nota guarda solo la referencia y, si hace falta,
// qué elementos de la plantilla no se muestran en ella (ajuste de esta nota; la plantilla no cambia).
// Elegir otra plantilla cambia cómo se ve, nunca su contenido.
import { ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Checkbox, Select } from '../../components/ui/Field'
import { allElements } from '../notetemplates/model'
import { ELEMENT_TYPES } from '../notetemplates/catalog'
import { useNoteTemplates } from '../notetemplates/noteTemplatesStoreContext'
import { authorPhotoOverride, hiddenTemplateElements } from './selectors'
import type { NoteDesignOverrides } from './types'

/** Elementos que tiene sentido ocultar en una nota puntual (no la estructura del sitio). */
const SKIP = new Set(['cabecera-sitio', 'pie-sitio', 'espacio', 'separador'])

interface Props {
  value: string | undefined
  overrides: NoteDesignOverrides | undefined
  onChange: (templateId: string | undefined, overrides: NoteDesignOverrides | undefined) => void
  /** Sin marco ni título (cuando va dentro de un panel que ya los tiene). */
  bare?: boolean
}

export function NoteTemplateCard({ value, overrides, onChange, bare = false }: Props) {
  const { templates, defaultId, templateFor } = useNoteTemplates()
  const def = templates.find((t) => t.id === defaultId)
  const assigned = templates.find((t) => t.id === value)
  const missing = Boolean(value) && !assigned
  const effective = templateFor(value)
  // Se ofrecen las activas; una desactivada solo aparece si es la que ya tiene la nota.
  // Solo plantillas de nota (las de sección son para las categorías, ADR 0020).
  const options = templates.filter((t) => t.pageType === 'articulo' && (t.active || t.id === value))
  // Solo cuentan los ocultos que existen en la plantilla actual (los de otra plantilla no aplican).
  const elements = effective.regions.flatMap((r) => allElements({ ...effective, regions: [r] }).filter((e) => !SKIP.has(e.type)).map((e) => ({ e, region: r.name })))
  const hidden = new Set(hiddenTemplateElements({ designOverrides: overrides }).filter((id) => elements.some(({ e }) => e.id === id)))
  const authorPhoto = authorPhotoOverride({ designOverrides: overrides })
  const hasMeta = elements.some(({ e }) => e.type === 'metadatos')
  // Abierto si la nota ya tiene ajustes; después lo maneja quien edita (no se cierra solo).
  const [open, setOpen] = useState(hidden.size > 0 || authorPhoto !== 'inherit')
  const setOverrides = (patch: Partial<NoteDesignOverrides>) => {
    const next: NoteDesignOverrides = {
      hiddenElements: [...hidden],
      authorPhoto,
      ...patch,
    }
    if (next.authorPhoto === 'inherit') delete next.authorPhoto
    if (!next.hiddenElements.length && !next.authorPhoto) return onChange(value, undefined)
    onChange(value, next)
  }
  const setHidden = (next: Set<string>) => setOverrides({ hiddenElements: [...next] })
  return (
    <section className={bare ? '' : 'rounded-lg border border-line-soft bg-white p-4 shadow-sm'} aria-label="Diseño de la nota" data-testid="note-template-card">
      {!bare && <h2 className="mb-3 text-sm font-semibold text-ink">Diseño de la nota</h2>}
      <label htmlFor="note-template" className="mb-1.5 block text-[13px] font-semibold text-ink">
        Plantilla
      </label>
      {/* Cambiar de plantilla descarta los ajustes de esta nota: se referían a elementos de la otra. */}
      <Select id="note-template" data-testid="note-template" value={assigned ? assigned.id : ''} onChange={(e) => onChange(e.target.value || undefined, undefined)}>
        <option value="">Predeterminada ({def?.name ?? '—'})</option>
        {options.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
            {t.active ? '' : ' (desactivada)'}
          </option>
        ))}
      </Select>
      {missing ? (
        <p className="mt-1 text-xs text-warning-ink" data-testid="note-template-missing">
          La plantilla que tenía asignada ya no existe: se muestra con la predeterminada.
        </p>
      ) : assigned && !assigned.active ? (
        <p className="mt-1 text-xs text-warning-ink">Esta plantilla está desactivada: la nota se sigue viendo con ella, pero conviene elegir otra.</p>
      ) : (
        <p className="mt-1 text-xs text-ink-secondary">Cambia solo el diseño: el contenido de la nota no se modifica. Mirá el resultado en la vista previa.</p>
      )}
      <Link to={`/disenos-notas/${effective.id}`} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline" data-testid="note-template-edit">
        Editar la plantilla “{effective.name}” <ExternalLink className="size-3" aria-hidden />
      </Link>
      {elements.length > 0 && (
        <details className="mt-3 border-t border-line-soft pt-2" open={open} onToggle={(e) => setOpen(e.currentTarget.open)} data-testid="note-overrides">
          <summary className="cursor-pointer text-[13px] font-semibold text-ink">
            Ajustes de esta nota{hidden.size > 0 ? ` · ${hidden.size} ${hidden.size === 1 ? 'elemento oculto' : 'elementos ocultos'}` : ''}
          </summary>
          <p className="mt-1 mb-2 text-xs text-ink-secondary">Mostrar u ocultar elementos de la plantilla solo en esta nota. La plantilla y las demás notas no cambian.</p>
          {hasMeta && (
            <div className="mb-3">
              <label htmlFor="note-author-photo" className="mb-1.5 block text-[13px] font-semibold text-ink">
                Foto del autor
              </label>
              <Select id="note-author-photo" value={authorPhoto} onChange={(e) => setOverrides({ authorPhoto: e.target.value as NoteDesignOverrides['authorPhoto'] })} data-testid="note-author-photo">
                <option value="inherit">Usar lo de la plantilla</option>
                <option value="show">Mostrar en esta nota</option>
                <option value="hide">Ocultar en esta nota</option>
              </Select>
              <p className="mt-1 text-xs text-ink-secondary">Solo afecta al bloque de metadatos de esta nota.</p>
            </div>
          )}
          <div className="space-y-1">
            {elements.map(({ e, region }) => (
              <Checkbox
                key={e.id}
                label={`${e.type === 'noticias' && e.config.title ? e.config.title : ELEMENT_TYPES[e.type].label} · ${region}`}
                checked={!hidden.has(e.id)}
                onChange={(ev) => {
                  const next = new Set(hidden)
                  if (ev.target.checked) next.delete(e.id)
                  else next.add(e.id)
                  setHidden(next)
                }}
                data-testid={`note-el-${e.id}`}
              />
            ))}
          </div>
          {(hidden.size > 0 || authorPhoto !== 'inherit') && (
            <button type="button" className="mt-2 text-xs font-semibold text-primary hover:underline" onClick={() => onChange(value, undefined)} data-testid="note-overrides-reset">
              Restablecer ajustes de esta nota
            </button>
          )}
        </details>
      )}
    </section>
  )
}
