// Biblioteca de archivos (ADR 0016): imágenes y clips de video que se suben una vez y se usan en todo
// el CMS por referencia (`media:<id>`). Acá van los datos de cada archivo; el contenido binario vive
// en IndexedDB (lib/mediaDb).

export type MediaKind = 'image' | 'video'

export type MediaFormat = 'png' | 'jpeg' | 'webp' | 'gif' | 'svg' | 'ico' | 'mp4' | 'webm'

export interface MediaAsset {
  id: string
  kind: MediaKind
  format: MediaFormat
  /** Tipo MIME verificado por la firma del archivo (no el que declara el navegador). */
  mime: string
  /** Nombre para buscar y reconocer el archivo (por defecto, el del archivo subido). */
  name: string
  bytes: number
  /** Ancho y alto en píxeles (0 si no se pudieron leer, p. ej. un SVG sin tamaño). */
  width: number
  height: number
  /** Duración en segundos (solo videos). */
  duration?: number
  /** Texto alternativo por defecto: se propone al usar el archivo (cada uso puede cambiarlo). */
  alt: string
  /** Crédito (fotógrafo, agencia). */
  credit: string
  tags: string[]
  /** Huella SHA-256 del contenido: el mismo archivo no se guarda dos veces. */
  sha256: string
  origin: 'subida' | 'demo'
  createdAt: string
  updatedAt: string
}

export interface MediaLibraryData {
  schemaVersion: number
  assets: MediaAsset[]
}

/** Qué archivos sirven en un lugar (p. ej. un favicon solo PNG, SVG o ICO de hasta 100 KB). */
export interface MediaAccept {
  kinds: MediaKind[]
  formats?: MediaFormat[]
  maxBytes?: number
}
