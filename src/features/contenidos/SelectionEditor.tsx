// Configuración del motor de selección (ADR 0009): modo, inclusiones, exclusiones, coincidencia de
// tags, orden, cantidad y desplazamiento. La comparten el editor de objetos de Portada y los bloques
// insertados en las notas. No calcula resultados: eso lo hace selection.ts.
import { X } from 'lucide-react'
import { Checkbox, Field, Select, TextInput } from '../../components/ui/Field'
import { CONTEXT_VALUE, LIMIT_RANGE, OFFSET_RANGE, type FilterOption, type FilterSet, type SelectionConfig, type SelectionMode, type SelectionOptions, type SelectionOrder } from './selection'

export type { SelectionOptions }

/** Qué significa “la del contexto” en cada criterio (si no se indica, esa opción no se ofrece). */
export interface ContextLabels {
  author?: string
  section?: string
  tags?: string
}

const MODE_HELP: Record<SelectionMode, string> = {
  manual: 'Elegís exactamente qué noticias se muestran y en qué orden.',
  automatico: 'Las noticias salen de los filtros: siempre las publicadas más recientes que cumplen las condiciones.',
  mixto: 'Fijás algunas noticias (en tu orden) y el resto de los lugares se completa con los filtros.',
}

const ORDER_LABEL: Record<SelectionOrder, string> = {
  'publicacion-desc': 'Publicación: más recientes primero',
  'publicacion-asc': 'Publicación: más antiguas primero',
  'actualizacion-desc': 'Actualización: últimas actualizadas primero',
}

function MultiSelect({ id, label, values, options, contextLabel, onChange, tone }: { id: string; label: string; values: string[]; options: FilterOption[]; contextLabel?: string; onChange: (v: string[]) => void; tone: 'include' | 'exclude' }) {
  // Los valores son ids (categorías y tags) o nombres (autores); se muestra siempre el nombre.
  const byValue = new Map(options.map((o) => [o.value, o]))
  const name = (v: string) => (v === CONTEXT_VALUE ? contextLabel ?? 'la del contexto' : byValue.get(v)?.label ?? '(eliminado)')
  const available = [...(contextLabel ? [{ value: CONTEXT_VALUE, label: contextLabel }] : []), ...options].filter((o) => !values.includes(o.value))
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-ink-2">
        {label}
      </label>
      <div className="flex flex-wrap gap-1.5" data-testid={`${id}-values`}>
        {values.map((v) => (
          <span key={v} className={`inline-flex items-center gap-1 rounded-full py-0.5 pr-1 pl-2 text-xs font-medium ring-1 ring-inset ${tone === 'include' ? 'bg-primary-soft text-primary ring-primary/20' : 'bg-danger-soft text-danger-ink ring-danger/30'}`}>
            {tone === 'exclude' && <span aria-hidden>−</span>}
            {name(v)}
            <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={`Quitar ${name(v)} de ${label.toLowerCase()}`} className="rounded-full p-0.5 hover:bg-white/60">
              <X className="size-3" aria-hidden />
            </button>
          </span>
        ))}
        <Select
          id={id}
          value=""
          onChange={(e) => e.target.value && onChange([...values, e.target.value])}
          className="h-8 w-auto max-w-56 py-1 text-xs"
          aria-label={`Agregar a ${label.toLowerCase()}`}
          data-testid={id}
          disabled={available.length === 0}
        >
          <option value="">{values.length ? 'Agregar otro…' : 'Sin restricción · agregar…'}</option>
          {available.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
              {o.inactive ? ' (inactiva)' : ''}
            </option>
          ))}
        </Select>
      </div>
    </div>
  )
}

interface SelectionEditorProps {
  idPrefix: string
  value: SelectionConfig
  onChange: (next: SelectionConfig) => void
  options: SelectionOptions
  context?: ContextLabels
  /** Modos ofrecidos (p. ej. los bloques de una nota no tienen modo manual sin notas fijadas). */
  modes?: SelectionMode[]
  /** Cuántas noticias hay fijadas a mano (para explicar el modo mixto). */
  pinnedCount?: number
  /** Etiqueta de la cantidad. */
  limitLabel?: string
  errors?: Partial<Record<'limit' | 'offset', string>>
  /** Id del campo de cantidad (para conservar ids existentes). */
  limitId?: string
}

export function SelectionEditor({ idPrefix, value, onChange, options, context = {}, modes = ['manual', 'automatico', 'mixto'], pinnedCount, limitLabel = 'Cantidad máxima', errors = {}, limitId }: SelectionEditorProps) {
  const set = (patch: Partial<SelectionConfig>) => onChange({ ...value, ...patch })
  const setFilter = (kind: 'include' | 'exclude', key: keyof FilterSet, v: string[]) => set({ [kind]: { ...value[kind], [key]: v } })
  const auto = value.mode !== 'manual'
  const id = (s: string) => `${idPrefix}-${s}`
  return (
    <div className="space-y-4" data-testid={id('selection')}>
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-semibold text-ink">Modo de selección</legend>
        <div className="flex flex-wrap gap-1 rounded-md bg-hover p-0.5" role="radiogroup" aria-label="Modo de selección">
          {modes.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={value.mode === m}
              onClick={() => set({ mode: m })}
              data-testid={id(`mode-${m}`)}
              className={`h-8 flex-1 rounded px-3 text-xs font-semibold ${value.mode === m ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
            >
              {{ manual: 'Manual', automatico: 'Automático', mixto: 'Mixto' }[m]}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-ink-secondary">
          {MODE_HELP[value.mode]}
          {value.mode === 'mixto' && pinnedCount !== undefined && ` Hoy hay ${pinnedCount} ${pinnedCount === 1 ? 'fijada' : 'fijadas'}.`}
        </p>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={limitLabel} htmlFor={limitId ?? id('limit')} error={errors.limit} hint={`Entre ${LIMIT_RANGE[0]} y ${LIMIT_RANGE[1]}. Se respeta en todos los modos.`}>
          <TextInput id={limitId ?? id('limit')} type="number" min={LIMIT_RANGE[0]} max={LIMIT_RANGE[1]} value={Number.isFinite(value.limit) ? value.limit : ''} onChange={(e) => set({ limit: e.target.valueAsNumber })} aria-invalid={Boolean(errors.limit)} data-testid={id('limit')} />
        </Field>
        {auto && (
          <Field label="Orden de las automáticas" htmlFor={id('order')} hint={value.mode === 'mixto' ? 'Las fijadas conservan tu orden y van primero.' : undefined}>
            <Select id={id('order')} value={value.order} onChange={(e) => set({ order: e.target.value as SelectionOrder })} data-testid={id('order')}>
              {(Object.keys(ORDER_LABEL) as SelectionOrder[]).map((o) => (
                <option key={o} value={o}>
                  {ORDER_LABEL[o]}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {auto && (
          <Field label="Desplazamiento" htmlFor={id('offset')} error={errors.offset} hint="Saltea las primeras N automáticas (0 = desde la más reciente).">
            <TextInput id={id('offset')} type="number" min={OFFSET_RANGE[0]} max={OFFSET_RANGE[1]} value={Number.isFinite(value.offset) ? value.offset : ''} onChange={(e) => set({ offset: e.target.valueAsNumber })} aria-invalid={Boolean(errors.offset)} data-testid={id('offset')} />
          </Field>
        )}
      </div>

      {auto && (
        <>
          <fieldset className="space-y-3 rounded-md p-3 ring-1 ring-primary/25" data-testid={id('include')}>
            <legend className="px-1 text-[13px] font-semibold text-ink">Incluir solo noticias de…</legend>
            <p className="text-xs text-ink-secondary">Un criterio vacío no restringe. Con varios valores alcanza con uno (una noticia tiene un solo autor y una sola sección).</p>
            <MultiSelect id={id('inc-authors')} label="Autores" tone="include" values={value.include.authors} options={options.authors} contextLabel={context.author} onChange={(v) => setFilter('include', 'authors', v)} />
            <MultiSelect id={id('inc-sections')} label="Secciones o categorías" tone="include" values={value.include.sections} options={options.sections} contextLabel={context.section} onChange={(v) => setFilter('include', 'sections', v)} />
            <MultiSelect id={id('inc-tags')} label="Tags" tone="include" values={value.include.tags} options={options.tags} contextLabel={context.tags} onChange={(v) => setFilter('include', 'tags', v)} />
            {value.include.tags.length > 1 && (
              <fieldset>
                <legend className="mb-1 text-xs font-semibold text-ink-2">Con varios tags</legend>
                <div className="flex flex-col gap-1">
                  <label className="flex items-start gap-2 text-sm text-ink-2">
                    <input type="radio" name={id('tagsmatch')} checked={value.tagsMatch === 'any'} onChange={() => set({ tagsMatch: 'any' })} className="mt-1 accent-primary" data-testid={id('tags-any')} />
                    <span>
                      <strong>Alguno (ANY):</strong> alcanza con que la noticia tenga uno de los tags. Da más resultados.
                    </span>
                  </label>
                  <label className="flex items-start gap-2 text-sm text-ink-2">
                    <input type="radio" name={id('tagsmatch')} checked={value.tagsMatch === 'all'} onChange={() => set({ tagsMatch: 'all' })} className="mt-1 accent-primary" data-testid={id('tags-all')} />
                    <span>
                      <strong>Todos (ALL):</strong> la noticia tiene que tener todos los tags elegidos. Da menos resultados, más específicos.
                    </span>
                  </label>
                </div>
              </fieldset>
            )}
          </fieldset>

          <fieldset className="space-y-3 rounded-md p-3 ring-1 ring-danger/30" data-testid={id('exclude')}>
            <legend className="px-1 text-[13px] font-semibold text-ink">Excluir noticias de…</legend>
            <p className="text-xs text-ink-secondary">Las exclusiones ganan: una noticia que cumple cualquiera de estas condiciones no aparece, aunque cumpla las de arriba.</p>
            <MultiSelect id={id('exc-authors')} label="Autores" tone="exclude" values={value.exclude.authors} options={options.authors} contextLabel={context.author} onChange={(v) => setFilter('exclude', 'authors', v)} />
            <MultiSelect id={id('exc-sections')} label="Secciones o categorías" tone="exclude" values={value.exclude.sections} options={options.sections} contextLabel={context.section} onChange={(v) => setFilter('exclude', 'sections', v)} />
            <MultiSelect id={id('exc-tags')} label="Tags" tone="exclude" values={value.exclude.tags} options={options.tags} contextLabel={context.tags} onChange={(v) => setFilter('exclude', 'tags', v)} />
            {value.mode === 'mixto' && (
              <Checkbox
                label="Excepción editorial: mostrar las fijadas aunque cumplan una exclusión"
                checked={value.pinnedIgnoreExclusions}
                onChange={(e) => set({ pinnedIgnoreExclusions: e.target.checked })}
                data-testid={id('pinned-exception')}
              />
            )}
          </fieldset>
          <Checkbox
            label="Si los filtros no alcanzan, completar con las últimas publicadas (respetando las exclusiones)"
            checked={value.fillWithLatest}
            onChange={(e) => set({ fillWithLatest: e.target.checked })}
            data-testid={id('fill')}
          />
        </>
      )}
    </div>
  )
}
