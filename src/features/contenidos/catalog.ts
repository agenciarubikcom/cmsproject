import type { StatusTone } from '../../components/ui/StatusLabel'
import type { NoteStatus } from './types'

/** Estados editoriales con su etiqueta y estilo de chip (siempre con texto, nunca solo color). */
export const NOTE_STATUS: Record<NoteStatus, { label: string; className: string; tone: StatusTone; help: string }> = {
  borrador: {
    label: 'Borrador',
    className: 'bg-hover text-ink-secondary ring-ink-secondary/20',
    tone: 'neutral',
    help: 'En preparación. Solo exige el título y no se muestra en el sitio.',
  },
  revision: {
    label: 'En revisión',
    className: 'bg-warning-soft text-warning-ink ring-warning/30',
    tone: 'warning',
    help: 'Completa y lista para que la revise un editor. No se muestra en el sitio.',
  },
  programada: {
    label: 'Programada',
    className: 'bg-primary-soft text-primary-hover ring-primary/20',
    tone: 'primary',
    help: 'Se publica sola cuando llega la fecha de publicación (debe ser futura).',
  },
  publicada: {
    label: 'Publicada',
    className: 'bg-success-soft text-success-ink ring-success/30',
    tone: 'success',
    help: 'Visible en el sitio y en los objetos automáticos de Portada.',
  },
}

export const NOTE_STATUS_ORDER: NoteStatus[] = ['borrador', 'revision', 'programada', 'publicada']

/**
 * Límites de longitud. `max` bloquea; `recommended` solo avisa (indicadores SEO y contadores).
 * Propuesta propia: los valores reales del producto no están documentados.
 */
export const LIMITS = {
  volanta: { max: 60 },
  title: { max: 160, recommended: 110 },
  copete: { max: 320, recommended: 250 },
  seoTitle: { max: 70, recommended: 60 },
  seoDescription: { max: 200, recommended: 160 },
  slug: { max: 90 },
  imageAlt: { max: 150 },
  imageCredit: { max: 80 },
  author: { max: 80 },
  tags: { max: 10 },
  tag: { max: 40 },
} as const


export const PAGE_SIZES = [10, 25, 50] as const
