// Datos que necesitan las marcas de bloques dentro del editor (título por id y abrir su configuración).
import { createContext } from 'react'

/** Texto que muestra cada marca: título y detalle del bloque, por id. */
export type EmbedLabels = Map<string, { title: string; detail: string }>

export const EmbedLabelsContext = createContext<{ labels: EmbedLabels; onOpen?: (id: string) => void }>({ labels: new Map() })
