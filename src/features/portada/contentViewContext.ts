import { createContext, useContext } from 'react'

/**
 * Cómo se dibujan los bloques en Modo Contenido:
 * - 'sitio': igual que la vista previa (tipografía, colores y diseño del sitio), con los controles encima;
 * - 'compacta': tarjetas del panel, más densas, para ordenar rápido.
 */
export type ContentView = 'sitio' | 'compacta'

export const ContentViewContext = createContext<ContentView>('compacta')

export const useContentView = () => useContext(ContentViewContext)
