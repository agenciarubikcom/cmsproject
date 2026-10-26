import { useEffect, useState } from 'react'
import { loadGoogleCatalog, type GoogleCatalog } from './model'

export type CatalogState = { status: 'cargando' } | { status: 'listo'; catalog: GoogleCatalog } | { status: 'error' }

/** Catálogo de Google Fonts, cargado recién cuando se lo necesita (`enabled`). */
export function useGoogleCatalog(enabled = true): CatalogState {
  const [state, setState] = useState<CatalogState>({ status: 'cargando' })
  useEffect(() => {
    if (!enabled) return
    let alive = true
    loadGoogleCatalog()
      .then((catalog) => alive && setState({ status: 'listo', catalog }))
      .catch(() => alive && setState({ status: 'error' }))
    return () => {
      alive = false
    }
  }, [enabled])
  return state
}

export type SampleState = 'cargando' | 'lista' | 'sin-conexion'

/**
 * Espera a que la familia de la muestra esté lista en el navegador. `sheet` es el estado de su hoja
 * de estilos (el <link> de la muestra): recién cuando cargó se pide cada peso.
 */
export function useSampleReady(family: string | null, weights: number[], text: string, sheet: 'cargando' | 'ok' | 'error'): SampleState {
  const key = family ? `${family}|${weights.join(',')}` : ''
  const [state, setState] = useState<{ key: string; value: SampleState }>({ key: '', value: 'cargando' })
  useEffect(() => {
    if (!family || sheet === 'cargando' || typeof document === 'undefined' || !document.fonts) return
    let alive = true
    if (sheet === 'error') {
      queueMicrotask(() => alive && setState({ key, value: 'sin-conexion' }))
      return () => {
        alive = false
      }
    }
    Promise.all(weights.map((w) => document.fonts.load(`${w} 16px "${family}"`, text)))
      .then((faces) => alive && setState({ key, value: faces.every((f) => f.length > 0) ? 'lista' : 'sin-conexion' }))
      .catch(() => alive && setState({ key, value: 'sin-conexion' }))
    return () => {
      alive = false
    }
  }, [family, key, weights, text, sheet])
  return state.key === key ? state.value : 'cargando'
}
