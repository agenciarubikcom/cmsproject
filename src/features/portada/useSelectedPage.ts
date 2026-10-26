import { useCallback, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { usePortada } from './portadaStoreContext'
import type { Page } from './types'

/** Página seleccionada, sincronizada con el parámetro ?pagina=<slug> de la URL. */
export function useSelectedPage(): [Page, (slug: string) => void] {
  const { data } = usePortada()
  const [params, setParams] = useSearchParams()
  const slug = params.get('pagina')
  const page = data.pages.find((p) => p.slug === slug) ?? data.pages[0]
  const select = useCallback(
    (next: string) =>
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          p.set('pagina', next)
          return p
        },
        { replace: true },
      ),
    [setParams],
  )
  // Si ?pagina= apunta a una página inexistente, se corrige la URL a la página mostrada.
  useEffect(() => {
    if (slug !== null && slug !== page.slug) select(page.slug)
  }, [slug, page.slug, select])
  return [page, select]
}
