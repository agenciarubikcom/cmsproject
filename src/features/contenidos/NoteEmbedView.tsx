// Bloque insertado en una nota, tal como se ve en el sitio. Usa datos reales: noticias del motor de
// selección o la posición del módulo Banners (en el panel, marcador; en el sitio público, `SiteBanner`).
import { PromoMedia } from './PromoMedia'
import { promoTitleStyle, promoView, type PromoView } from './promo'
import { Link } from 'react-router-dom'
import { ResponsiveSiteBanner, SiteBanner } from '../banners/SiteBanner'
import { perViewport } from '../general/site/responsive'
import { useNoteHref, useSiteSurface } from '../general/site/surface'
import { useBanners } from '../banners/bannersStoreContext'
import { bannerRenderState } from '../banners/render'
import { embedResult } from './embeds'
import { LiveblogEmbedView } from './LiveblogEmbedView'
import { formatDateTime } from './selectors'
import type { Note, NoteEmbed } from './types'

/** Posición de Banners dentro de una página (nota o sección). En el panel, marcador; en el sitio, el banner. */
export function EmbedBanner({ id, positionId }: { id: string; positionId: string }) {
  const { positions } = useBanners()
  const { isPublic } = useSiteSurface()
  const position = positions.find((p) => p.id === positionId)
  // En el sitio, cada dispositivo con lo suyo, elegido por CSS (ADR 0026); en el panel, el de escritorio.
  if (isPublic) {
    const states = perViewport((bp) => bannerRenderState(position, null, bp))
    if (Object.values(states).every((s) => s.kind !== 'visible')) return null
    return (
      <aside className="not-prose my-6" data-testid={`embed-${id}`} data-embed-type="banner">
        <ResponsiveSiteBanner states={states} />
      </aside>
    )
  }
  const state = bannerRenderState(position, null, 'desktop')
  return (
    <aside className="not-prose my-6" data-testid={`embed-${id}`} data-embed-type="banner">
      {state.kind === 'visible' ? (
        <SiteBanner state={state} device="desktop" compact={!isPublic} />
      ) : (
        <p className="rounded border border-dashed border-site-border px-3 py-4 text-center font-site-meta text-xs text-site-text-secondary">Banner sin mostrar: {state.reason.toLowerCase()}.</p>
      )}
    </aside>
  )
}

export function NoteEmbedView({ embed, note, notes }: { embed: NoteEmbed; note: Note; notes: Note[] }) {
  const { isPublic } = useSiteSurface()
  const noteHref = useNoteHref()
  if (embed.type === 'banner') return <EmbedBanner id={embed.id} positionId={embed.positionId} />
  if (embed.type === 'liveblog') return <LiveblogEmbedView note={note} editor={!isPublic} />
  const { items } = embedResult(embed, note, notes)
  return (
    <aside className="not-prose my-8 border-t-2 border-site-text pt-4 pb-1" data-testid={`embed-${embed.id}`} data-embed-type={embed.type} aria-label={embed.title || 'Bloque'}>
      {/* Título del bloque con la tipografía de títulos del sitio (General), tal como se escribió. */}
      {/* Margen en línea: los subtítulos del cuerpo (.rich-text h2) llevan otro, que no corresponde acá. */}
      {embed.title && (
        <h2 className="font-site-heading text-xl leading-tight font-bold text-site-text" style={{ margin: '0 0 4px' }}>
          {embed.title}
        </h2>
      )}
      {items.length === 0 ? (
        <p className="py-3 font-site-meta text-sm text-site-text-secondary" data-testid="embed-empty">
          Todavía no hay otras noticias publicadas para este bloque.
        </p>
      ) : (
        // Separación con `gap` y divisores: el estilo del cuerpo de la nota pone en 0 los márgenes de la lista.
        <ul className="flex flex-col divide-y divide-site-border" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {items.map(({ note: n }) => {
            const v = promoView(n)
            return (
              <li key={n.id} className="py-3" style={{ margin: 0 }} data-testid="embed-item" data-note={n.id}>
                {/* Como en el sitio: el título lleva a la noticia (acá, a su vista previa). */}
                <Link to={isPublic ? noteHref(n) : `/contenidos/${n.id}/vista-previa`} className="group flex items-start gap-4 rounded no-underline focus-visible:outline-2 focus-visible:outline-offset-2" style={{ textDecoration: 'none' }} data-testid="embed-link">
                  {/* Agrupada: se muestra su promo (ADR 0014). */}
                  <PromoMedia {...pick(v)} mode="poster" className="aspect-[4/3] w-24 shrink-0 rounded" title={v.title} />
                  <span className="flex min-w-0 flex-col gap-1.5">
                    <span className="block font-site-heading text-lg leading-snug font-bold text-site-text group-hover:underline" style={promoTitleStyle(v.titleSize)}>{v.title}</span>
                    <span className="block font-site-meta text-xs text-site-text-secondary">
                      {n.section} · {formatDateTime(n.date)}
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </aside>
  )
}

const pick = (v: PromoView) => ({ image: v.image, imageAlt: '', video: v.video, clip: v.clip })
