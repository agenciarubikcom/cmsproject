// Tarjeta de una fuente elegida de Google Fonts, dentro de General › Tipografías. Los pesos que se
// pueden marcar salen del catálogo; la URL se arma sola (normalizeExternalFont).
import { Trash2 } from 'lucide-react'
import { IconButton } from '../../../components/ui/Button'
import { Badge, Checkbox, Field, TextInput } from '../../../components/ui/Field'
import { normalizeExternalFont } from '../storage'
import type { ExternalFont } from '../types'
import type { GoogleFamily } from './model'

interface Props {
  font: ExternalFont
  index: number
  /** La familia en el catálogo (si ya cargó). */
  available?: GoogleFamily
  /** Usos de General que tienen asignada esta fuente. */
  usedBy: string[]
  /** Peso de los titulares, si los titulares usan esta fuente. */
  headingWeight?: number
  errors: Record<string, string>
  onChange: (font: ExternalFont) => void
  onRemove: () => void
}

export function GoogleFontCard({ font, index, available, usedBy, headingWeight, errors, onChange, onRemove }: Props) {
  const chosen = font.weights ?? []
  const weights = available ? available.weights : chosen
  const set = (patch: Partial<ExternalFont>) => onChange(normalizeExternalFont({ ...font, ...patch }))
  const missingHeading = headingWeight !== undefined && !chosen.includes(headingWeight)
  const err = (k: string) => errors[`typography.externalFonts.${index}.${k}`]
  return (
    <div className="space-y-3 rounded-md border border-line-soft p-3" data-testid={`ext-font-${index}`} data-provider="google">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
            <span style={{ fontFamily: font.enabled && usedBy.length ? `"${font.family}", ${font.fallback}` : undefined }}>{font.family}</span>
            <Badge className="bg-primary-soft text-primary">Google Fonts</Badge>
          </p>
          <p className="mt-0.5 text-xs text-ink-secondary" data-testid={`ext-font-${index}-usage`}>
            {usedBy.length ? `En uso: ${usedBy.join(', ')}.` : 'Sin uso asignado: no se descarga.'}
            {usedBy.length > 0 && !font.enabled && ' Desactivada: se ve con el respaldo.'}
          </p>
        </div>
        <IconButton label={`Quitar ${font.family}`} onClick={onRemove}>
          <Trash2 className="size-4" />
        </IconButton>
      </div>
      <fieldset>
        <legend className="mb-1 text-[13px] font-semibold text-ink">Pesos que se descargan</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {weights.map((w) => (
            <Checkbox
              key={w}
              label={String(w)}
              checked={chosen.includes(w)}
              onChange={(e) => set({ weights: e.target.checked ? [...chosen, w] : chosen.filter((x) => x !== w) })}
              data-testid={`ext-font-${index}-weight-${w}`}
            />
          ))}
        </div>
        {err('weights') && <p className="mt-1 text-xs text-danger-ink">{err('weights')}</p>}
        {missingHeading && !err('weights') && (
          <p className="mt-1 text-xs text-warning-ink" data-testid={`ext-font-${index}-heading-warning`}>
            Los titulares usan peso {headingWeight} y no está entre los descargados: el navegador lo imita{available && !available.weights.includes(headingWeight!) ? ' (esta familia no lo tiene)' : ''}.
          </p>
        )}
      </fieldset>
      {(available?.italic || font.italic) && <Checkbox label="Incluir itálicas" checked={font.italic === true} onChange={(e) => set({ italic: e.target.checked })} data-testid={`ext-font-${index}-italic`} />}
      <Field label="Respaldo" htmlFor={`ext-${font.id}-fallback`} error={err('fallback')} hint="Se usa mientras carga o si no hay conexión.">
        <TextInput id={`ext-${font.id}-fallback`} value={font.fallback} onChange={(e) => set({ fallback: e.target.value })} />
      </Field>
      {err('family') && <p className="text-xs text-danger-ink">{err('family')}</p>}
      <details className="text-xs text-ink-secondary">
        <summary className="cursor-pointer font-medium">Hoja de estilos (se arma sola)</summary>
        <p className="mt-1 font-mono break-all" data-testid={`ext-font-${index}-url`}>
          {font.url || '—'}
        </p>
      </details>
      <Checkbox label="Cargar esta fuente" checked={font.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
    </div>
  )
}
