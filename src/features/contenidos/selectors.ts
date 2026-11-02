// Reglas de dominio de Contenidos: funciones puras, sin React, reutilizables en el backend.
import { promoErrors } from './promo'
import { slugify, uniqueSlug } from '../../lib/slug'
import { LIMITS } from './catalog'
import type { Note, NoteStatus, RichTextDoc, RichTextNode } from './types'
import { formatInSiteZone } from '../../lib/dates'

// ---------------------------------------------------------------------------
// Estado y visibilidad
// ---------------------------------------------------------------------------

/** Estado que ve el lector: una nota programada cuya fecha ya pasó cuenta como publicada. */
export function effectiveStatus(note: Note, now = Date.now()): NoteStatus {
  if (note.status === 'programada' && Date.parse(note.date) <= now) return 'publicada'
  return note.status
}

/** true si la nota se muestra en el sitio (vista previa de Portada y objetos automáticos). */
/** Elementos de la plantilla ocultos en esta nota (ADR 0010). Tolera datos guardados alterados. */
export function hiddenTemplateElements(note: Pick<Note, 'designOverrides'>): string[] {
  const list = note.designOverrides?.hiddenElements
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string').slice(0, 100) : []
}

/** Foto del autor en esta nota: hereda de la plantilla salvo que haya un override explícito. */
export function authorPhotoOverride(note: Pick<Note, 'designOverrides'>): 'inherit' | 'show' | 'hide' {
  const value = note.designOverrides?.authorPhoto
  return value === 'show' || value === 'hide' ? value : 'inherit'
}

export function isLive(note: Note, now = Date.now()): boolean {
  return effectiveStatus(note, now) === 'publicada'
}

// ---------------------------------------------------------------------------
// Cuerpo (documento TipTap en JSON)
// ---------------------------------------------------------------------------

export function emptyDoc(): RichTextDoc {
  return { type: 'doc', content: [{ type: 'paragraph' }] }
}

/** Documento con un párrafo por texto (datos de demostración y migraciones). */
export function paragraphsDoc(texts: string[]): RichTextDoc {
  return { type: 'doc', content: texts.map((text) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : undefined })) }
}

function collectText(nodes: RichTextNode[] | undefined, out: string[]): void {
  for (const node of nodes ?? []) {
    if (node.text) out.push(node.text)
    if (node.type === 'hardBreak') out.push(' ')
    collectText(node.content, out)
    if (node.content && node.type !== 'text') out.push('\n')
  }
}

/** Texto plano del cuerpo (para contar palabras, buscar o generar descripciones). */
export function plainText(doc: RichTextDoc | undefined): string {
  const out: string[] = []
  collectText(doc?.content, out)
  return out.join('').replace(/\n+/g, '\n').trim()
}

export function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length
}

/** Minutos de lectura estimados (200 palabras por minuto, mínimo 1). */
export function readingMinutes(words: number): number {
  return Math.max(1, Math.round(words / 200))
}

// ---------------------------------------------------------------------------
// Slugs, etiquetas y fechas
// ---------------------------------------------------------------------------

/** Slug a partir del título, recortado en un guion para no superar el máximo. */
export function noteSlug(title: string): string {
  const slug = slugify(title)
  if (slug.length <= LIMITS.slug.max) return slug
  const cut = slug.slice(0, LIMITS.slug.max)
  return cut.slice(0, cut.lastIndexOf('-') > 20 ? cut.lastIndexOf('-') : LIMITS.slug.max)
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Normaliza una etiqueta: espacios simples, sin “#” inicial ni comas. */
export function normalizeTag(raw: string): string {
  return raw.replace(/^#+/, '').replace(/,/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LIMITS.tag.max)
}

/** ISO → valor de <input type="datetime-local"> en hora local. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Valor de <input type="datetime-local"> (hora local) → ISO. '' si no es válido. */
export function fromLocalInput(value: string): string {
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString()
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return formatInSiteZone(d, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
}

/** Fecha y hora por separado (para columnas angostas). */
export function formatDayAndTime(iso: string): { day: string; time: string } {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return { day: '—', time: '' }
  return {
    day: formatInSiteZone(d, { day: '2-digit', month: 'short', year: 'numeric' }),
    time: formatInSiteZone(d, { hour: '2-digit', minute: '2-digit', hour12: false }),
  }
}

// ---------------------------------------------------------------------------
// Creación, duplicado y publicación
// ---------------------------------------------------------------------------

/** Noticia nueva sin guardar (borrador vacío). */
export function createBlankNote(id: string, nowIso: string, defaults: Partial<Note> = {}): Note {
  return {
    id,
    contentType: 'articulo',
    volanta: '',
    title: '',
    copete: '',
    body: emptyDoc(),
    authorId: '',
    author: '',
    // Categoría: la elige quien edita (el editor propone la primera activa).
    categoryId: '',
    tagIds: [],
    section: '',
    tags: [],
    image: '',
    imageAlt: '',
    imageCredit: '',
    date: nowIso,
    slug: '',
    seo: { title: '', description: '' },
    status: 'borrador',
    createdAt: nowIso,
    updatedAt: nowIso,
    ...defaults,
  }
}

/** Copia como borrador, con título y slug propios. */
export function duplicateNote(note: Note, id: string, nowIso: string, existing: Note[]): Note {
  const title = `${note.title} (copia)`.slice(0, LIMITS.title.max)
  return {
    ...structuredClone(note),
    id,
    title,
    slug: uniqueSlug(
      existing.map((n) => n.slug),
      noteSlug(title),
    ),
    status: 'borrador',
    date: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
    demo: undefined,
  }
}

/**
 * Cambia el estado desde Portada (opción “Publicada” del menú de la nota).
 * Publicar ahora adelanta la fecha si estaba en el futuro; despublicar la deja “En revisión”
 * (equivale al estado “pendiente” de la documentación).
 */
export function togglePublished(note: Note, now = Date.now()): Pick<Note, 'status' | 'date'> {
  if (isLive(note, now)) return { status: 'revision', date: note.date }
  const date = Date.parse(note.date) > now ? new Date(now).toISOString() : note.date
  return { status: 'publicada', date }
}

// ---------------------------------------------------------------------------
// Validación
// ---------------------------------------------------------------------------

export type NoteField =
  | 'volanta'
  | 'title'
  | 'copete'
  | 'body'
  | 'author'
  | 'section'
  | 'tags'
  | 'image'
  | 'imageAlt'
  | 'imageCredit'
  | 'date'
  | 'slug'
  | 'seoTitle'
  | 'seoDescription'
  | 'promoVolanta'
  | 'promoTitle'
  | 'promoCopete'
  | 'promoImageAlt'

export type NoteErrors = Partial<Record<NoteField, string>>

/** Orden en que se listan y enfocan los errores (el del formulario). */
export const FIELD_ORDER: NoteField[] = [
  'volanta',
  'title',
  'copete',
  'body',
  'date',
  'section',
  'author',
  'tags',
  'image',
  'imageAlt',
  'imageCredit',
  'slug',
  'seoTitle',
  'seoDescription',
  'promoVolanta',
  'promoTitle',
  'promoCopete',
  'promoImageAlt',
]

export const FIELD_LABELS: Record<NoteField, string> = {
  volanta: 'Volanta',
  title: 'Título',
  copete: 'Bajada',
  body: 'Cuerpo',
  author: 'Autor',
  section: 'Sección',
  tags: 'Etiquetas',
  image: 'Imagen principal',
  imageAlt: 'Texto alternativo',
  imageCredit: 'Crédito de la imagen',
  date: 'Fecha de publicación',
  slug: 'Slug',
  seoTitle: 'Meta título',
  seoDescription: 'Meta descripción',
  promoVolanta: 'Volanta de la promo',
  promoTitle: 'Título de la promo',
  promoCopete: 'Bajada de la promo',
  promoImageAlt: 'Texto alternativo de la imagen de la promo',
}

function tooLong(value: string, max: number): string | undefined {
  return value.length > max ? `Máximo ${max} caracteres (tiene ${value.length}).` : undefined
}

/**
 * Valida una noticia según su estado.
 * Siempre: título, slug válido y único, y longitudes máximas.
 * Fuera de borrador: bajada, cuerpo, autor, sección y texto alternativo si hay imagen.
 * Programada: fecha futura. Publicada: fecha no futura.
 */
export function validateNote(note: Note, others: Note[], now = Date.now(), categoryIds?: ReadonlySet<string>): NoteErrors {
  const e: NoteErrors = {}
  const complete = note.status !== 'borrador'

  if (!note.title.trim()) e.title = 'El título es obligatorio, también en borradores.'
  else e.title = tooLong(note.title, LIMITS.title.max)
  e.volanta = tooLong(note.volanta, LIMITS.volanta.max)

  if (complete && !note.copete.trim()) e.copete = 'La bajada es obligatoria para enviar a revisión, programar o publicar.'
  else e.copete = tooLong(note.copete, LIMITS.copete.max)

  if (complete && wordCount(plainText(note.body)) === 0) e.body = 'El cuerpo no puede estar vacío fuera de borrador.'

  // Quién firma es un usuario (ADR 0017); si el usuario ya no existe, su nombre llega vacío.
  if (complete && !note.authorId) e.author = 'Elegí quién firma.'
  else if (note.authorId && !note.author) e.author = 'Ese autor ya no existe: elegí otro.'

  // La categoría tiene que existir (puede estar inactiva si la nota ya la tenía: se conserva).
  if (!note.categoryId || (categoryIds && !categoryIds.has(note.categoryId))) e.section = 'Elegí una sección.'

  if (note.tagIds.length > LIMITS.tags.max) e.tags = `Hasta ${LIMITS.tags.max} etiquetas.`

  if (note.image && complete && !note.imageAlt.trim()) e.imageAlt = 'Describí la imagen para lectores de pantalla y buscadores.'
  else e.imageAlt = tooLong(note.imageAlt, LIMITS.imageAlt.max)
  e.imageCredit = tooLong(note.imageCredit, LIMITS.imageCredit.max)

  const t = Date.parse(note.date)
  if (Number.isNaN(t)) e.date = 'Indicá una fecha válida.'
  else if (note.status === 'programada' && t <= now) e.date = 'Para programar, la fecha tiene que ser futura.'
  else if (note.status === 'publicada' && t > now + 60_000) e.date = 'La fecha es futura: elegí el estado “Programada” o una fecha pasada.'

  if (!note.slug) e.slug = 'El slug es obligatorio (se genera a partir del título).'
  else if (!SLUG_PATTERN.test(note.slug)) e.slug = 'Solo minúsculas, números y guiones simples (sin acentos ni espacios).'
  else if (note.slug.length > LIMITS.slug.max) e.slug = tooLong(note.slug, LIMITS.slug.max)
  else if (others.some((n) => n.id !== note.id && n.slug === note.slug)) e.slug = 'Ya hay otra noticia con ese slug.'

  e.seoTitle = tooLong(note.seo.title, LIMITS.seoTitle.max)
  e.seoDescription = tooLong(note.seo.description, LIMITS.seoDescription.max)
  Object.assign(e, promoErrors(note.promo))

  for (const key of Object.keys(e) as NoteField[]) if (!e[key]) delete e[key]
  return e
}

// ---------------------------------------------------------------------------
// Indicadores SEO (guía §8: señalar qué campo requiere atención)
// ---------------------------------------------------------------------------

export type SeoLevel = 'ok' | 'warning' | 'error'

export interface SeoCheck {
  id: string
  field: NoteField
  level: SeoLevel
  message: string
}

export function seoTitleOf(note: Note): string {
  return note.seo.title.trim() || note.title.trim()
}

export function seoDescriptionOf(note: Note): string {
  return note.seo.description.trim() || note.copete.trim()
}

export function seoChecks(note: Note): SeoCheck[] {
  const checks: SeoCheck[] = []
  const title = seoTitleOf(note)
  const description = seoDescriptionOf(note)
  const words = wordCount(plainText(note.body))

  if (!title) checks.push({ id: 'title', field: 'seoTitle', level: 'error', message: 'Falta el título para buscadores.' })
  else if (title.length > LIMITS.seoTitle.recommended)
    checks.push({ id: 'title', field: 'seoTitle', level: 'warning', message: `El título para buscadores tiene ${title.length} caracteres: se recortará después de ${LIMITS.seoTitle.recommended}. Escribí un meta título más corto.` })
  else if (title.length < 25) checks.push({ id: 'title', field: 'seoTitle', level: 'warning', message: 'El título para buscadores es muy corto (menos de 25 caracteres).' })
  else checks.push({ id: 'title', field: 'seoTitle', level: 'ok', message: `Título para buscadores de ${title.length} caracteres.` })

  if (!description) checks.push({ id: 'description', field: 'seoDescription', level: 'error', message: 'Falta la descripción: escribí la bajada o una meta descripción.' })
  else if (description.length > LIMITS.seoDescription.recommended)
    checks.push({ id: 'description', field: 'seoDescription', level: 'warning', message: `La descripción tiene ${description.length} caracteres; los buscadores muestran unos ${LIMITS.seoDescription.recommended}.` })
  else if (description.length < 70) checks.push({ id: 'description', field: 'seoDescription', level: 'warning', message: 'La descripción es corta (menos de 70 caracteres).' })
  else checks.push({ id: 'description', field: 'seoDescription', level: 'ok', message: `Descripción de ${description.length} caracteres.` })

  if (!note.slug || !SLUG_PATTERN.test(note.slug)) checks.push({ id: 'slug', field: 'slug', level: 'error', message: 'El slug no es válido.' })
  else if (note.slug.split('-').length > 12) checks.push({ id: 'slug', field: 'slug', level: 'warning', message: 'El slug es largo: conviene dejar solo las palabras clave.' })
  else checks.push({ id: 'slug', field: 'slug', level: 'ok', message: 'Slug legible.' })

  if (!note.image) checks.push({ id: 'image', field: 'image', level: 'warning', message: 'Sin imagen principal: las redes sociales no mostrarán miniatura.' })
  else if (!note.imageAlt.trim()) checks.push({ id: 'image', field: 'imageAlt', level: 'error', message: 'La imagen no tiene texto alternativo.' })
  else checks.push({ id: 'image', field: 'imageAlt', level: 'ok', message: 'Imagen con texto alternativo.' })

  if (words < 150) checks.push({ id: 'body', field: 'body', level: 'warning', message: `El cuerpo tiene ${words} ${words === 1 ? 'palabra' : 'palabras'}; se recomiendan al menos 150.` })
  else checks.push({ id: 'body', field: 'body', level: 'ok', message: `Cuerpo de ${words} palabras.` })

  if (note.tags.length === 0) checks.push({ id: 'tags', field: 'tags', level: 'warning', message: 'Agregá al menos una etiqueta para relacionar la nota.' })
  else checks.push({ id: 'tags', field: 'tags', level: 'ok', message: `${note.tags.length} ${note.tags.length === 1 ? 'etiqueta' : 'etiquetas'}.` })

  return checks
}

/** Puntaje 0–100: ok = 1, advertencia = 0,5, error = 0. */
export function seoScore(checks: SeoCheck[]): number {
  if (checks.length === 0) return 0
  const points = checks.reduce((sum, c) => sum + (c.level === 'ok' ? 1 : c.level === 'warning' ? 0.5 : 0), 0)
  return Math.round((points / checks.length) * 100)
}

// ---------------------------------------------------------------------------
// Búsqueda, filtros y orden del listado
// ---------------------------------------------------------------------------

export interface NoteFilters {
  query: string
  /** Id de categoría (en la URL va como `seccion`). */
  section: string
  /** Id del usuario que firma (en la URL va como `autor`). */
  author: string
  status: NoteStatus | ''
  /** yyyy-mm-dd en hora local, inclusive. */
  from: string
  to: string
}

export const EMPTY_FILTERS: NoteFilters = { query: '', section: '', author: '', status: '', from: '', to: '' }

function normalizeSearch(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('es')
}

/** Filtra por título (sin distinguir acentos ni mayúsculas), sección, autor, estado y fecha de publicación. */
export function filterNotes(notes: Note[], f: NoteFilters, now = Date.now(), ignore: (keyof NoteFilters)[] = []): Note[] {
  const q = ignore.includes('query') ? '' : normalizeSearch(f.query.trim())
  const fromMs = f.from && !ignore.includes('from') ? new Date(`${f.from}T00:00:00`).getTime() : -Infinity
  const toMs = f.to && !ignore.includes('to') ? new Date(`${f.to}T23:59:59.999`).getTime() : Infinity
  return notes.filter((n) => {
    if (f.section && !ignore.includes('section') && n.categoryId !== f.section) return false
    if (f.author && !ignore.includes('author') && n.authorId !== f.author) return false
    if (f.status && !ignore.includes('status') && effectiveStatus(n, now) !== f.status) return false
    const t = Date.parse(n.date)
    if (t < fromMs || t > toMs) return false
    return !q || normalizeSearch(n.title).includes(q)
  })
}

export type SortKey = 'date' | 'updatedAt' | 'title'
export type SortDir = 'asc' | 'desc'

export function sortNotes(notes: Note[], key: SortKey, dir: SortDir): Note[] {
  const sign = dir === 'asc' ? 1 : -1
  return [...notes].sort((a, b) => {
    const cmp = key === 'title' ? a.title.localeCompare(b.title, 'es') : Date.parse(a[key]) - Date.parse(b[key])
    return sign * cmp || a.id.localeCompare(b.id)
  })
}

/** Autores de las notas (id y nombre), por nombre. */
export function authorsOf(notes: Note[]): { id: string; name: string }[] {
  const byId = new Map<string, string>()
  for (const n of notes) if (n.authorId && !byId.has(n.authorId)) byId.set(n.authorId, n.author || '(usuario eliminado)')
  return [...byId].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

export function tagsOf(notes: Note[]): string[] {
  return [...new Set(notes.flatMap((n) => n.tags))].sort((a, b) => a.localeCompare(b, 'es'))
}
