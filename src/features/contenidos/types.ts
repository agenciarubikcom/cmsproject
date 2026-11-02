import type { NotePromo } from './promo'
// Modelo de dominio del módulo Contenidos (prototipo).
import type { SelectionConfig } from './selection'
// Las noticias viven en su propio repositorio; Portada solo guarda referencias (noteId) y sus
// textos alternativos (Título/Copete Portada). Ver docs/decisions/0003.

/**
 * Estado editorial.
 * - borrador: en preparación; solo exige título.
 * - revision: lista para que la revise un editor.
 * - programada: se publica sola cuando llega la fecha de publicación.
 * - publicada: visible en el sitio.
 */
export type NoteStatus = 'borrador' | 'revision' | 'programada' | 'publicada'
export type NoteContentType = 'articulo' | 'liveblog'
export type LiveblogCoverageStatus = 'scheduled' | 'live' | 'paused' | 'finished' | 'archived'
export type LiveblogEntryStatus = 'draft' | 'published' | 'retracted'
export type LiveblogKind = 'general' | 'deportivo' | 'evento_virtual'

/** Marca de texto del cuerpo (negrita, enlace…). Formato compatible con TipTap/ProseMirror. */
export interface RichTextMark {
  type: string
  attrs?: Record<string, unknown>
}

/** Nodo del cuerpo (párrafo, título, lista…). Formato compatible con TipTap/ProseMirror. */
export interface RichTextNode {
  type: string
  attrs?: Record<string, unknown>
  content?: RichTextNode[]
  text?: string
  marks?: RichTextMark[]
}

/** Documento del cuerpo. Se guarda como JSON (en el futuro, una columna JSONB). */
export interface RichTextDoc {
  type: 'doc'
  content?: RichTextNode[]
}

export interface LiveblogPalette {
  accent: string
  soft: string
  text: string
}

export interface LiveblogEntry {
  id: string
  headline: string
  body: RichTextDoc
  publishedAt: string
  updatedAt: string
  /** Firmas de la actualización; si está vacío, usa la firma general de la nota. */
  authorIds: string[]
  /** Compatibilidad con datos anteriores: `normalizeLiveblog` lo migra a `authorIds`. */
  authorId?: string
  status: LiveblogEntryStatus
  pinToTop: boolean
}

export interface NoteLiveblog {
  kind: LiveblogKind
  status: LiveblogCoverageStatus
  startsAt: string
  endsAt: string
  location: string
  virtualUrl: string
  homeTeam: string
  awayTeam: string
  palette: LiveblogPalette
  entries: LiveblogEntry[]
}

export interface NoteSeo {
  /** Meta título. Vacío = se usa el título. */
  title: string
  /** Meta descripción. Vacía = se usa la bajada. */
  description: string
}

/**
 * Acceso a la nota (spec de usuarios, paywall y suscripciones, §8.1):
 * - `free`: abierta para cualquiera.
 * - `registered`: requiere una cuenta de lector con la sesión iniciada.
 * - `subscription`: requiere una suscripción vigente (si `planId` está vacío, sirve cualquiera).
 */
export type NoteAccessType = 'free' | 'registered' | 'subscription'

export interface NoteAccess {
  type: NoteAccessType
  /** Plan concreto que da acceso; vacío = cualquier plan vigente. Solo se usa con `subscription`. */
  planId: string
  /** Párrafos del cuerpo que se muestran sin acceso (§8.2). Se recortan en el backend (§8.4). */
  previewParagraphs: number
  /** Mensaje o llamada a la acción propios del muro (§8.2). Vacío = usa los textos genéricos del aviso. */
  message: string
}

/** Noticia. */
export interface Note {
  id: string
  contentType: NoteContentType
  /** Volanta (antetítulo). Opcional. */
  volanta: string
  title: string
  /** Bajada o resumen ("copete" en la documentación de Portada). */
  copete: string
  body: RichTextDoc
  /** Quién firma (id del módulo Usuarios, ADR 0017). '' = sin autor (solo en borradores). */
  authorId: string
  /** DERIVADO, no se guarda: nombre de quien firma, resuelto con Usuarios al leer. */
  author: string
  /** Categoría principal (id del módulo Categorías, ADR 0012). '' = sin categoría (solo en borradores). */
  categoryId: string
  /** Tags de la nota (ids del módulo Tags), en orden y sin repetir. */
  tagIds: string[]
  /**
   * DERIVADOS, no se guardan: nombre de la categoría y de los tags, resueltos con la taxonomía al
   * leer (ver `withTaxonomyNames`). Sirven para mostrar; para filtrar o guardar se usan los ids.
   */
  section: string
  tags: string[]
  /** Imagen principal (URL o data URI). '' = sin imagen. */
  image: string
  /** Texto alternativo de la imagen principal. */
  imageAlt: string
  imageCredit: string
  /** Fecha de publicación (ISO 8601). En borradores es la fecha prevista. */
  date: string
  slug: string
  seo: NoteSeo
  status: NoteStatus
  createdAt: string
  updatedAt: string
  /** true en las noticias de demostración. */
  demo?: boolean
  /**
   * Bloques insertados en el cuerpo (relacionadas, banner…). La configuración se guarda aparte del
   * texto; en el cuerpo, como mucho, queda una marca (`noteEmbed` con el id) si se insertó en el cursor. Opcional: las noticias anteriores no los tienen. Ver ADR 0009.
   */
  embeds?: NoteEmbed[]
  /**
   * Plantilla de nota con la que se muestra (ADR 0010). Vacía, ausente o de una plantilla que ya no
   * existe = la predeterminada. Es solo una referencia: el diseño vive en las plantillas.
   */
  templateId?: string
  /**
   * Ajustes de diseño solo para esta nota (último nivel de la cascada, ADR 0010): elementos de la
   * plantilla que no se muestran en ella. La plantilla compartida no cambia.
   */
  designOverrides?: NoteDesignOverrides
  /**
   * Promo (ADR 0014): cómo se presenta la nota cuando aparece agrupada (portadas, listados, bloques):
   * título, bajada, volanta, imagen o video propios. Opcional: lo vacío se toma de la nota.
   */
  promo?: NotePromo
  /** Cobertura en vivo: actualizaciones, estado y colores del timeline. Solo si `contentType` es `liveblog`. */
  liveblog?: NoteLiveblog
  /**
   * Acceso al contenido (ADR 0041). Ausente o `free` = abierta: así quedan las notas anteriores (§8.1).
   */
  access?: NoteAccess
}

export interface NoteDesignOverrides {
  /** Ids de elementos de su plantilla que se ocultan en esta nota. */
  hiddenElements: string[]
  /** Foto del autor en metadatos: `inherit` usa la plantilla; `show`/`hide` la pisan en esta nota. */
  authorPhoto?: 'inherit' | 'show' | 'hide'
}

export type NoteEmbedType = 'relacionadas' | 'seccion' | 'autor' | 'tags' | 'banner' | 'liveblog'

export type NoteEmbedPlacement = 'parrafo' | 'texto'

/** Bloque insertado en una nota. */
export interface NoteEmbed {
  /** Id estable (no cambia al guardar, reordenar ni editar). */
  id: string
  type: NoteEmbedType
  /** Título visible del bloque (p. ej. “Noticias relacionadas”). */
  title: string
  /**
   * Dónde va: 'parrafo' = después del párrafo `afterParagraph`; 'texto' = donde está su marca en el
   * cuerpo (nodo `noteEmbed` con este id, insertado en el cursor). Las notas anteriores son 'parrafo'.
   */
  placement: NoteEmbedPlacement
  /** Se muestra después de este párrafo (0 = antes del primero; si la nota tiene menos, al final). */
  afterParagraph: number
  /** Selección de noticias (todos los tipos menos banner). */
  selection: SelectionConfig
  /** Noticias fijadas a mano (modo manual o mixto). */
  pinned: string[]
  /** Solo banner: posición publicitaria del módulo Banners. */
  positionId: string
}

/** Alias con el nombre del dominio editorial. */
export type Noticia = Note

/** Nota tal como se guarda: sin los nombres derivados. */
export type StoredNote = Omit<Note, 'section' | 'tags' | 'author'>

export interface ContenidosData {
  schemaVersion: number
  notes: StoredNote[]
}
