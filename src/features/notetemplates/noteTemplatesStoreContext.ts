import { createContext, useContext } from 'react'
import type { NoteTemplate } from './types'

export interface NoteTemplatesStore {
  templates: NoteTemplate[]
  defaultId: string
  /** Predeterminada de las secciones (ADR 0020). */
  defaultSectionId: string
  /** Plantilla de las páginas de tags y de autores (ADR 0035); '' = la predeterminada de secciones. */
  tagTemplateId: string
  authorTemplateId: string
  /** Plantilla con la que se muestra una nota: la asignada o, si no hay o ya no existe, la predeterminada. */
  templateFor: (templateId: string | undefined) => NoteTemplate
  /** Crea o reemplaza una plantilla y la guarda (actualiza la fecha de modificación). */
  saveTemplate: (t: NoteTemplate) => Promise<boolean>
  /** Plantilla nueva con lo mínimo: de nota (título, bajada y cuerpo) o de sección (encabezado y noticias). */
  createTemplate: (name: string, pageType?: NoteTemplate['pageType']) => Promise<NoteTemplate | null>
  /** Copia con ids nuevos (regiones, columnas y elementos). */
  duplicateTemplate: (id: string) => Promise<NoteTemplate | null>
  /** La predeterminada no se puede desactivar. */
  setActive: (id: string, active: boolean) => Promise<boolean>
  setDefault: (id: string) => Promise<boolean>
  setListingTemplate: (kind: 'tag' | 'autor', id: string) => Promise<boolean>
  /** Las predeterminadas no se pueden eliminar; las notas (o secciones) que usaban la eliminada pasan a la predeterminada (o heredan). */
  deleteTemplate: (id: string) => Promise<boolean>
  restoreDemo: () => Promise<void>
}

export const NoteTemplatesContext = createContext<NoteTemplatesStore | null>(null)

export function useNoteTemplates(): NoteTemplatesStore {
  const ctx = useContext(NoteTemplatesContext)
  if (!ctx) throw new Error('useNoteTemplates debe usarse dentro de NoteTemplatesStoreProvider')
  return ctx
}
