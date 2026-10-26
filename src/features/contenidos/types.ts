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

export interface NoteSeo {
  /** Meta título. Vacío = se usa el título. */
  title: string
  /** Meta descripción. Vacía = se usa la bajada. */
  description: string
}

/** Noticia. */
export interface Note {
  id: string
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
}

export interface NoteDesignOverrides {
  /** Ids de elementos de su plantilla que se ocultan en esta nota. */
  hiddenElements: string[]
}

export type NoteEmbedType = 'relacionadas' | 'seccion' | 'autor' | 'tags' | 'banner'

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
