// Elegir el módulo de una colocación y sus ajustes propios (ADR 0019). Lo usan el editor de objetos de
// Portada y las propiedades de un elemento en Diseño de notas. Vacío = hereda del módulo.
import { Link } from 'react-router-dom'
import { Field, Select, TextInput } from '../../components/ui/Field'
import { Notice } from '../../components/ui/Notice'
import { LIMIT_RANGE } from '../contenidos/selection'
import { COLUMN_OPTIONS, MODULE_LIMITS, overridableFor, resolveModuleConfig } from './model'
import { useModules } from './modulesStoreContext'
import type { CardColumns, PlacementOverrides } from './types'

export interface PlacementValue {
  moduleId: string
  overrides: PlacementOverrides
}

const BOOLS: Array<{ key: 'showTitle' | 'showImage' | 'showCopete' | 'showAuthor' | 'showDate'; label: string }> = [
  { key: 'showTitle', label: 'Título del módulo' },
  { key: 'showImage', label: 'Imagen' },
  { key: 'showCopete', label: 'Bajada' },
  { key: 'showAuthor', label: 'Autor' },
  { key: 'showDate', label: 'Fecha' },
]

export function PlacementFields({ idPrefix, value, onChange, scope }: { idPrefix: string; value: PlacementValue; onChange: (v: PlacementValue) => void; scope: string }) {
  const { modules, moduleById } = useModules()
  const def = value.moduleId ? moduleById.get(value.moduleId) : undefined
  const base = def ? resolveModuleConfig(def) : null
  const allowed = new Set(def ? overridableFor(def.presentation) : [])
  const isGrid = def?.presentation === 'grid'
  const o = value.overrides
  const setO = (patch: PlacementOverrides) => {
    const next: PlacementOverrides = { ...o, ...patch }
    for (const k of Object.keys(next) as Array<keyof PlacementOverrides>) if (next[k] === undefined || next[k] === '') delete next[k]
    onChange({ ...value, overrides: next })
  }
  const id = (s: string) => `${idPrefix}-${s}`
  const yesNo = (b: boolean) => (b ? 'sí' : 'no')

  return (
    <div className="space-y-4" data-testid={id('fields')}>
      <Field label="Módulo" htmlFor={id('module')} hint={def ? def.description || 'Los cambios al módulo se ven en todos los lugares donde está colocado.' : undefined}>
        <Select id={id('module')} value={value.moduleId} onChange={(e) => onChange({ moduleId: e.target.value, overrides: value.overrides })} data-testid={id('module')}>
          {!value.moduleId && <option value="">Elegí un módulo…</option>}
          {value.moduleId && !def && <option value={value.moduleId}>(módulo eliminado)</option>}
          {modules
            .filter((m) => m.active || m.id === value.moduleId)
            .sort((a, b) => a.name.localeCompare(b.name, 'es'))
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.active ? '' : ' (inactivo)'}
              </option>
            ))}
        </Select>
      </Field>
      {modules.length === 0 && (
        <Notice tone="info">
          Todavía no hay módulos. Crealos en{' '}
          <Link to="/modulos/nuevo" className="font-semibold underline">
            Módulos
          </Link>
          .
        </Notice>
      )}
      {def && !def.active && <Notice tone="warning">El módulo está inactivo: no se muestra en el sitio hasta que se active.</Notice>}
      {def && base && (
        <fieldset className="space-y-3 rounded-md p-3 ring-1 ring-line" data-testid={id('overrides')}>
          <legend className="px-1 text-label font-semibold text-ink">Ajustes solo para {scope}</legend>
          <p className="text-xs text-ink-secondary">
            Vacío o “Como el módulo” = hereda. Lo que ajustes acá no cambia el módulo ni los demás lugares.
            {isGrid && ' La grilla (posiciones, cantidad y diseño) es del módulo: para otra distribución, duplicá el módulo.'}
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {!isGrid && (
            <Field label="Cantidad" htmlFor={id('count')} hint={`Del módulo: ${base.selection.limit}`}>
              <TextInput
                id={id('count')}
                type="number"
                min={LIMIT_RANGE[0]}
                max={LIMIT_RANGE[1]}
                value={o.itemCount ?? ''}
                placeholder={String(base.selection.limit)}
                onChange={(e) => {
                  const n = Number(e.target.value)
                  setO({ itemCount: e.target.value === '' || !Number.isInteger(n) ? undefined : Math.max(LIMIT_RANGE[0], Math.min(LIMIT_RANGE[1], n)) })
                }}
                data-testid={id('count')}
              />
            </Field>
            )}
            {!isGrid && (
            <Field label="Columnas" htmlFor={id('columns')}>
              <Select id={id('columns')} value={o.columns ?? ''} onChange={(e) => setO({ columns: e.target.value ? (Number(e.target.value) as CardColumns) : undefined })} data-testid={id('columns')}>
                <option value="">Como el módulo ({base.columns})</option>
                {COLUMN_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            )}
            <Field label="Título" htmlFor={id('title')}>
              <TextInput id={id('title')} value={o.title ?? ''} maxLength={MODULE_LIMITS.title} placeholder={base.title} onChange={(e) => setO({ title: e.target.value || undefined })} data-testid={id('title')} />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {BOOLS.filter(({ key }) => allowed.has(key)).map(({ key, label }) => (
              <Field key={key} label={label} htmlFor={id(key)}>
                <Select id={id(key)} value={o[key] === undefined ? '' : o[key] ? 'si' : 'no'} onChange={(e) => setO({ [key]: e.target.value === '' ? undefined : e.target.value === 'si' })} data-testid={id(key)}>
                  <option value="">{isGrid && key !== 'showTitle' ? 'Como en cada posición del módulo' : `Como el módulo (${yesNo(base[key])})`}</option>
                  {!(isGrid && key !== 'showTitle') && <option value="si">Mostrar</option>}
                  <option value="no">{isGrid && key !== 'showTitle' ? 'Ocultar en todas las posiciones' : 'Ocultar'}</option>
                </Select>
              </Field>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  )
}
