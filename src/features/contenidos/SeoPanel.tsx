import { AlertTriangle, CheckCircle2, RefreshCw, XCircle } from 'lucide-react'
import { IconButton } from '../../components/ui/Button'
import { Field, TextArea, TextInput } from '../../components/ui/Field'
import { useSettings } from '../general/settingsStoreContext'
import { applyTitleTemplate } from '../general/theme'
import { siteBase } from '../../site/seo'
import { CharCounter } from './CharCounter'
import { LIMITS } from './catalog'
import { noteSlug, seoChecks, seoDescriptionOf, seoScore, seoTitleOf, type NoteErrors, type NoteField, type SeoLevel } from './selectors'
import type { Note } from './types'

const LEVEL: Record<SeoLevel, { icon: typeof CheckCircle2; className: string; label: string }> = {
  ok: { icon: CheckCircle2, className: 'text-success-ink', label: 'Correcto' },
  warning: { icon: AlertTriangle, className: 'text-warning-ink', label: 'Advertencia' },
  error: { icon: XCircle, className: 'text-danger-ink', label: 'Error' },
}

function scoreClass(score: number): string {
  if (score >= 80) return 'bg-success-soft text-success-ink ring-success/30'
  if (score >= 50) return 'bg-warning-soft text-warning-ink ring-warning/30'
  return 'bg-danger-soft text-danger-ink ring-danger/30'
}

interface SeoPanelProps {
  note: Note
  errors: NoteErrors
  onSlugChange: (slug: string) => void
  onRegenerateSlug: () => void
  onSeoChange: (seo: Note['seo']) => void
  onFocusField: (field: NoteField) => void
}

/** Slug, metadatos y recomendaciones SEO (guía §8: compacto, fuera del área de escritura). */
export function SeoPanel({ note, errors, onSlugChange, onRegenerateSlug, onSeoChange, onFocusField }: SeoPanelProps) {
  const checks = seoChecks(note)
  const score = seoScore(checks)
  const title = seoTitleOf(note)
  const description = seoDescriptionOf(note)
  const suggested = noteSlug(note.title)
  // Valores globales de General (SEO y compartición): la nota los reemplaza con sus propios metadatos.
  const { saved: settings } = useSettings()
  const base = siteBase(settings)
  const host = (() => {
    try {
      return new URL(base).host
    } catch {
      return base
    }
  })()
  const fullTitle = applyTitleTemplate(settings, title)
  const shownDescription = description || settings.seo.defaultDescription

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-ink-secondary">Cómo se verá en buscadores</p>
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${scoreClass(score)}`} data-testid="seo-score">
          SEO {score}/100
        </span>
      </div>
      <div className="rounded-md border border-line-soft bg-canvas p-3" aria-label="Vista previa en buscadores">
        <p className="truncate text-[11px] text-ink-secondary" data-testid="snippet-url">
          {host} › {note.section.toLowerCase()} › {note.slug || '…'}
        </p>
        <p className="mt-0.5 line-clamp-2 text-sm leading-snug font-semibold text-primary-hover" data-testid="snippet-title" title={fullTitle}>
          {fullTitle.length > 60 ? `${fullTitle.slice(0, 60)}…` : fullTitle}
        </p>
        <p className="mt-0.5 line-clamp-3 text-xs text-ink-2">{shownDescription.length > 160 ? `${shownDescription.slice(0, 160)}…` : shownDescription || 'Sin descripción.'}</p>
      </div>

      <Field
        label="Slug"
        htmlFor="field-slug"
        error={errors.slug}
        hint={suggested && suggested !== note.slug ? `Sugerido: ${suggested}` : 'Dirección de la nota. Cambiarlo después de publicar rompe los enlaces existentes.'}
        aside={<CharCounter value={note.slug.length} max={LIMITS.slug.max} />}
      >
        <div className="flex gap-1">
          <TextInput
            id="field-slug"
            value={note.slug}
            onChange={(e) => onSlugChange(e.target.value)}
            spellCheck={false}
            aria-invalid={Boolean(errors.slug)}
            aria-describedby={errors.slug ? 'field-slug-error' : undefined}
            className="font-mono text-xs"
          />
          <IconButton label="Generar el slug desde el título" onClick={onRegenerateSlug} disabled={!suggested || suggested === note.slug} className="size-10">
            <RefreshCw className="size-4" />
          </IconButton>
        </div>
      </Field>

      <Field
        label="Meta título"
        htmlFor="field-seoTitle"
        error={errors.seoTitle}
        hint={`Vacío = se usa el título, con la plantilla del sitio: ${settings.seo.titleTemplate}`}
        aside={<CharCounter value={note.seo.title.length} max={LIMITS.seoTitle.max} recommended={LIMITS.seoTitle.recommended} />}
      >
        <TextInput
          id="field-seoTitle"
          value={note.seo.title}
          placeholder={note.title}
          onChange={(e) => onSeoChange({ ...note.seo, title: e.target.value })}
          aria-invalid={Boolean(errors.seoTitle)}
          aria-describedby={errors.seoTitle ? 'field-seoTitle-error' : undefined}
        />
      </Field>
      <Field
        label="Meta descripción"
        htmlFor="field-seoDescription"
        error={errors.seoDescription}
        hint="Vacía = se usa la bajada; sin bajada, la descripción predeterminada del sitio (General)."
        aside={<CharCounter value={note.seo.description.length} max={LIMITS.seoDescription.max} recommended={LIMITS.seoDescription.recommended} />}
      >
        <TextArea
          id="field-seoDescription"
          value={note.seo.description}
          placeholder={note.copete}
          onChange={(e) => onSeoChange({ ...note.seo, description: e.target.value })}
          aria-invalid={Boolean(errors.seoDescription)}
          aria-describedby={errors.seoDescription ? 'field-seoDescription-error' : undefined}
        />
      </Field>

      <div>
        <h3 className="mb-1.5 text-[13px] font-semibold text-ink">Recomendaciones</h3>
        <ul className="space-y-1.5" data-testid="seo-checks">
          {checks.map((c) => {
            const { icon: Icon, className, label } = LEVEL[c.level]
            return (
              <li key={c.id} className="flex items-start gap-1.5 text-xs">
                <Icon className={`mt-0.5 size-3.5 shrink-0 ${className}`} aria-label={label} />
                {c.level === 'ok' ? (
                  <span className="text-ink-2">{c.message}</span>
                ) : (
                  <button type="button" onClick={() => onFocusField(c.field)} className="text-left text-ink-2 underline decoration-line underline-offset-2 hover:text-ink hover:decoration-ink-secondary">
                    {c.message}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
