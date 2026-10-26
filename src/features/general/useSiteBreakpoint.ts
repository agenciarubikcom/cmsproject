import { useEffect, useState } from 'react'
import type { SiteLayout } from './types'

export type SiteBreakpoint = 'desktop' | 'tablet' | 'mobile'

/** Tamaño de pantalla del sitio según los breakpoints configurados en General. */
export function useSiteBreakpoint(breakpoints: SiteLayout['breakpoints']): SiteBreakpoint {
  // Panel y vistas previas. El sitio público no lo usa: su tamaño lo elige CSS (general/site/responsive).
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1440 : window.innerWidth))
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth)
    onResize()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return width >= breakpoints.desktop ? 'desktop' : width >= breakpoints.tablet ? 'tablet' : 'mobile'
}
