// Reglas puras del acceso al contenido (spec de usuarios, paywall y suscripciones, §8). Sin React ni
// base de datos: las usan el panel, la API y el sitio. El recorte de la vista previa sale de acá, para
// que lo haga el servidor y no el navegador (§8.4). El paywall nunca consulta al medio de pago: solo
// mira el derecho local (§14).
import type { NoteAccess, NoteAccessType, NoteEmbed, NoteLiveblog, RichTextDoc } from './types'

/** Párrafos visibles sin acceso cuando la nota no dice otra cosa (§8.2). */
export const DEFAULT_PREVIEW_PARAGRAPHS = 2
export const PREVIEW_MIN = 1
export const PREVIEW_MAX = 10
/** Largo del mensaje propio del muro; es una llamada a la acción breve (§8.2). */
export const NOTE_ACCESS_MESSAGE_MAX = 200

export const NOTE_ACCESS_ORDER: NoteAccessType[] = ['free', 'registered', 'subscription']

export const NOTE_ACCESS_LABEL: Record<NoteAccessType, string> = {
  free: 'Abierta',
  registered: 'Solo lectores registrados',
  subscription: 'Solo suscriptores',
}

export const NOTE_ACCESS_HELP: Record<NoteAccessType, string> = {
  free: 'La ve cualquiera, sin cuenta.',
  registered: 'Requiere una cuenta de lector con la sesión iniciada.',
  subscription: 'Requiere una suscripción vigente.',
}

function isNoteAccessType(value: unknown): value is NoteAccessType {
  return value === 'free' || value === 'registered' || value === 'subscription'
}

/** Acceso normalizado: lo ausente o alterado cae en `free`, como las notas anteriores (§8.1). */
export function normalizeNoteAccess(raw: unknown): NoteAccess {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Partial<NoteAccess>
  const type = isNoteAccessType(a.type) ? a.type : 'free'
  const n = typeof a.previewParagraphs === 'number' && Number.isFinite(a.previewParagraphs) ? Math.round(a.previewParagraphs) : DEFAULT_PREVIEW_PARAGRAPHS
  return {
    type,
    planId: typeof a.planId === 'string' ? a.planId : '',
    previewParagraphs: Math.min(PREVIEW_MAX, Math.max(PREVIEW_MIN, n)),
    message: typeof a.message === 'string' ? a.message.trim().slice(0, NOTE_ACCESS_MESSAGE_MAX) : '',
  }
}

/** El acceso guardado en la nota (o el de por defecto). */
export function noteAccessOf(note: { access?: NoteAccess }): NoteAccess {
  return normalizeNoteAccess(note.access)
}

/** true si la nota exige algo más que estar abierta. */
export function isRestricted(note: { access?: NoteAccess }): boolean {
  return noteAccessOf(note).type !== 'free'
}

/**
 * Recorta el cuerpo a sus primeros bloques de nivel superior: es la vista previa que se entrega sin
 * acceso (§8.4). Con un número fuera de rango, se acota al mínimo y al máximo.
 */
export function previewDoc(doc: RichTextDoc, paragraphs = DEFAULT_PREVIEW_PARAGRAPHS): RichTextDoc {
  const content = Array.isArray(doc?.content) ? doc.content : []
  const take = Math.min(PREVIEW_MAX, Math.max(PREVIEW_MIN, Math.round(paragraphs)))
  return { type: 'doc', content: content.slice(0, take) }
}

/** Valida el acceso: si se eligió un plan, tiene que seguir existiendo. */
export function noteAccessProblem(access: NoteAccess, planIds?: ReadonlySet<string>): string | null {
  if (access.type === 'subscription' && access.planId && planIds && !planIds.has(access.planId)) return 'El plan elegido ya no existe.'
  return null
}

/** Por qué no se da el acceso: hace falta iniciar sesión (`sesion`) o tener suscripción (`suscripcion`). */
export type PaywallReason = '' | 'sesion' | 'suscripcion'

/**
 * Lo que la API entrega de una nota al sitio (§8.4): con acceso, el cuerpo completo y sus bloques; sin
 * acceso, solo la vista previa ya recortada en el servidor. `reason` explica el muro para el aviso.
 */
export interface NoteContent {
  slug: string
  granted: boolean
  reason: PaywallReason
  /** Lo que exige la nota, para que el aviso del muro diga lo que corresponde (§8.5). */
  access: NoteAccessType
  /** Mensaje propio del muro; vacío = el aviso usa sus textos genéricos (§8.2). */
  message: string
  body: RichTextDoc
  embeds: NoteEmbed[]
  liveblog?: NoteLiveblog
}
