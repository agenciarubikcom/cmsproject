// Migraciones de Contenidos.
// Hasta el esquema 2 de Portada, las noticias vivían dentro del documento de Portada. La primera
// vez que se abre el módulo Contenidos se importan desde ahí, conservando las ediciones del
// usuario (título, copete, sección, estado), y se completan con las de demostración que falten.
import { readStored } from '../../lib/localStore'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import { DEMO_NOTES } from './mockData'
import { noteSlug, paragraphsDoc } from './selectors'
import type { Note, NoteStatus } from './types'

/** Forma de una noticia en el documento de Portada v1/v2. */
interface LegacyNote {
  id: string
  title: string
  copete: string
  author: string
  date: string
  section: string
  status: 'publicada' | 'pendiente' | 'borrador'
  image: string
}

const LEGACY_STATUS: Record<LegacyNote['status'], NoteStatus> = {
  publicada: 'publicada',
  pendiente: 'revision',
  borrador: 'borrador',
}

function isLegacyNote(value: unknown): value is LegacyNote {
  const n = value as Partial<LegacyNote> | null
  return Boolean(n && typeof n.id === 'string' && typeof n.title === 'string' && typeof n.date === 'string')
}

export function fromLegacyNote(legacy: LegacyNote): Note {
  const demo = DEMO_NOTES.find((d) => d.id === legacy.id)
  const base: Note = demo
    ? structuredClone(demo)
    : {
        id: legacy.id,
        contentType: 'articulo',
        volanta: '',
        title: '',
        copete: '',
        body: paragraphsDoc([legacy.copete ?? '']),
        authorId: '',
        author: '',
        categoryId: '',
        tagIds: [],
        section: '',
        tags: [],
        image: '',
        imageAlt: '',
        imageCredit: '',
        date: legacy.date,
        slug: noteSlug(legacy.title),
        seo: { title: '', description: '' },
        status: 'borrador',
        createdAt: legacy.date,
        updatedAt: legacy.date,
      }
  return {
    ...base,
    contentType: 'articulo',
    title: legacy.title,
    copete: legacy.copete ?? '',
    // El autor queda como texto: lo pasa a usuario la migración de Usuarios (ADR 0017).
    authorId: legacy.author && legacy.author !== base.author ? '' : base.authorId,
    author: legacy.author ?? '',
    section: legacy.section ?? base.section,
    status: LEGACY_STATUS[legacy.status] ?? 'borrador',
    image: legacy.image ?? '',
    date: new Date(legacy.date).toISOString(),
    slug: base.title === legacy.title ? base.slug : noteSlug(legacy.title),
  }
}

/**
 * Lee las noticias guardadas dentro de Portada (esquema ≤ 2). Devuelve null si no hay.
 * Se agregan al final las de demostración que no estaban (las usan las páginas nuevas).
 */
export function importLegacyNotes(): Note[] | null {
  const stored = readStored(STORAGE_KEYS.portada)
  if (stored.kind !== 'ok') return null
  const data = stored.envelope.data as { schemaVersion?: number; notes?: unknown } | null
  const notes = data?.notes
  if (!Array.isArray(notes) || (data?.schemaVersion ?? 0) > 2) return null
  const imported = notes.filter(isLegacyNote).map(fromLegacyNote)
  if (imported.length === 0) return null
  const ids = new Set(imported.map((n) => n.id))
  return [...imported, ...structuredClone(DEMO_NOTES.filter((d) => !ids.has(d.id)))]
}
