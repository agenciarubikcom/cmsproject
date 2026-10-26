import { createContext, useContext } from 'react'
import type { MediaAsset } from './types'

export interface UploadOutcome {
  /** Archivos listos para usar, en el orden en que se subieron (nuevos o ya existentes). */
  assets: MediaAsset[]
  added: number
  /** Archivos que ya estaban en la biblioteca (mismo contenido): se reutilizan. */
  reused: number
  errors: { name: string; error: string }[]
}

export type MediaPatch = Partial<Pick<MediaAsset, 'name' | 'alt' | 'credit' | 'tags'>>

export interface ArchivosStore {
  assets: MediaAsset[]
  /** Archivos con datos pero sin contenido guardado (p. ej. si se borraron los datos del sitio). */
  missing: ReadonlySet<string>
  /** Motivo si el navegador no permite guardar archivos (sin IndexedDB). */
  unavailable: string | null
  byId: (id: string) => MediaAsset | undefined
  upload: (files: File[]) => Promise<UploadOutcome>
  update: (id: string, patch: MediaPatch) => Promise<boolean>
  remove: (id: string) => Promise<boolean>
  /**
   * Con la API local (ADR 0023): archivos subidos antes que quedaron solo en este navegador
   * (IndexedDB) y todavía no están en la base. Se copian con el mismo id, así sus usos siguen andando.
   */
  browserPending: MediaAsset[]
  copyFromBrowser: () => Promise<{ copied: number; errors: { name: string; error: string }[] }>
}

export const ArchivosContext = createContext<ArchivosStore | null>(null)

export function useArchivos(): ArchivosStore {
  const ctx = useContext(ArchivosContext)
  if (!ctx) throw new Error('useArchivos debe usarse dentro de ArchivosStoreProvider')
  return ctx
}
