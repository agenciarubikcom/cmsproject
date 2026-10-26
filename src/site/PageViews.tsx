// Visitas del sitio (ADR 0038): cada página que se muestra (al entrar y al navegar) se cuenta en la API con
// `sendBeacon`, sin cookies ni datos personales y sin esperar respuesta. Se identifica qué se vio (nota,
// sección, página de Portada, tag o autor) con los datos que el sitio ya tiene. Las vistas previas de
// notas sin publicar no se cuentan.
import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { useContenidos } from '../features/contenidos/contenidosStoreContext'
import { authorSlug } from '../features/general/site/surface'
import { usePortada } from '../features/portada/portadaStoreContext'
import { getPortalPages } from '../features/portada/selectors'
import { useTaxonomy } from '../features/taxonomy/taxonomyStoreContext'
import { useUsuarios } from '../features/usuarios/usuariosStoreContext'

type Kind = 'portada' | 'pagina' | 'seccion' | 'nota' | 'tag' | 'autor' | 'buscar' | 'otra'

// La última página contada en esta pestaña: no se cuenta dos veces la misma seguida, aunque el componente
// se vuelva a montar (en desarrollo, React ejecuta dos veces lo que corre al montar). Solo en el navegador.
let lastCounted: string | null = null

export function PageViews() {
  const { pathname } = useLocation()
  const { notes } = useContenidos()
  const { categories, tags } = useTaxonomy()
  const { users } = useUsuarios()
  const { data } = usePortada()

  useEffect(() => {
    if (lastCounted === pathname) return
    const firstPage = lastCounted === null
    lastCounted = pathname
    if (pathname.startsWith('/vista-previa/') || typeof navigator.sendBeacon !== 'function') return
    const parts = pathname.split('/').filter(Boolean).map((p) => decodeURIComponent(p))
    const pages = getPortalPages(data)
    let kind: Kind = 'otra'
    let refId = ''
    if (parts.length === 0) {
      kind = 'portada'
      refId = pages.find((p) => p.slug === 'home')?.id ?? ''
    } else if (parts[0] === 'seccion' && parts[1]) {
      kind = 'seccion'
      refId = categories.find((c) => c.slug === parts[1])?.id ?? ''
    } else if (parts[0] === 'tag' && parts[1]) {
      kind = 'tag'
      refId = tags.find((t) => t.slug === parts[1])?.id ?? ''
    } else if (parts[0] === 'autor' && parts[1]) {
      kind = 'autor'
      refId = users.find((u) => authorSlug(u, users) === parts[1])?.id ?? ''
    } else if (parts[0] === 'buscar') {
      kind = 'buscar'
    } else if (parts.length === 2) {
      const note = notes.find((n) => n.slug === parts[1])
      if (note) {
        kind = 'nota'
        refId = note.id
      }
    } else if (parts.length === 1) {
      const page = pages.find((p) => p.slug === parts[0])
      if (page) {
        kind = 'pagina'
        refId = page.id
      }
    }
    // La primera página trae de dónde llegó el lector; las siguientes son desde el propio sitio.
    const referrer = firstPage ? document.referrer : window.location.origin
    try {
      navigator.sendBeacon('/api/public/hit', JSON.stringify({ kind, refId, referrer }))
    } catch {
      /* sin red: esa visita no se cuenta */
    }
    // Solo cuando cambia la página (los datos del sitio no cambian mientras se navega).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  return null
}
