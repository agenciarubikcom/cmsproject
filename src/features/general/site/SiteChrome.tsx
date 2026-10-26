// Piezas del sitio público (cabecera, pie y redes) dibujadas con la configuración del sitio y las
// variables --site-*. Las usan las previsualizaciones del panel (los enlaces no navegan: muestran su
// destino) y el sitio público (ADR 0025), donde los enlaces son de verdad.
import { SOCIAL_NETWORKS } from '../defaults'
import { copyrightText, visibleSocial } from '../theme'
import type { SiteSettings } from '../types'
import { MediaImg } from '../../../components/ui/MediaImg'
import type { MenuLinkView } from '../../menus/types'
import type { CSSProperties, ReactNode } from 'react'
import { Search } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { safeSiteHref, useSiteSurface } from './surface'

/**
 * Enlace del sitio: en el sitio público navega (interno con el enrutador; externo en otra pestaña si se
 * pidió, con `noopener`); en el panel no navega y muestra el destino.
 */
function SiteAnchor({ href, external, newTab = false, title, className = '', children }: { href: string; external: boolean; newTab?: boolean; title?: string; className?: string; children: ReactNode }) {
  const { isPublic } = useSiteSurface()
  if (!isPublic) return <span title={title ?? `${href}${newTab ? ' (pestaña nueva)' : ''}`} className={className}>{children}</span>
  if (!external) return <Link to={href} className={`hover:underline ${className}`}>{children}</Link>
  return (
    <a href={href} target={newTab ? '_blank' : undefined} rel={newTab ? 'noopener noreferrer' : 'noopener'} className={`hover:underline ${className}`}>
      {children}
    </a>
  )
}

/**
 * Buscador del menú (ADR 0032): una lupa que lleva a `/buscar` o una caja para escribir, que busca al
 * apretar Enter. `item.label` es su nombre accesible. En el panel (vistas previas) se ve igual, sin buscar.
 */
function MenuSearch({ item }: { item: MenuLinkView }) {
  const { isPublic } = useSiteSurface()
  const navigate = useNavigate()
  const display = item.search?.display ?? 'icono'
  if (display === 'icono') {
    const className = 'inline-flex size-8 items-center justify-center rounded-full hover:bg-site-bg/15'
    const icon = <Search className="size-4" aria-hidden />
    return isPublic ? (
      <Link to="/buscar" aria-label={item.label} title={item.label} className={className} data-testid="site-search-link">
        {icon}
      </Link>
    ) : (
      <span title={`${item.label} (/buscar)`} className={className} data-testid="site-search-link">
        {icon}
      </span>
    )
  }
  return (
    <form
      role="search"
      action="/buscar"
      method="get"
      className="relative flex items-center"
      onSubmit={(e) => {
        e.preventDefault()
        if (!isPublic) return
        const q = String(new FormData(e.currentTarget).get('q') ?? '').trim()
        void navigate(q ? `/buscar?q=${encodeURIComponent(q)}` : '/buscar')
      }}
      data-testid="site-search-box"
    >
      <Search className="pointer-events-none absolute left-2.5 size-3.5 text-site-text-secondary" aria-hidden />
      <input
        type="search"
        name="q"
        aria-label={item.label}
        placeholder={item.search?.placeholder || item.label}
        maxLength={100}
        readOnly={!isPublic}
        className="h-8 w-40 rounded-full bg-site-bg py-1 pr-3 pl-8 font-site-body text-sm font-normal text-site-text placeholder:text-site-text-secondary"
      />
    </form>
  )
}

export function SocialBadges({ settings, onDark = false }: { settings: SiteSettings; onDark?: boolean }) {
  const links = visibleSocial(settings)
  if (links.length === 0) return null
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Redes sociales" data-testid="site-social">
      {links.map((r) => (
        <li key={r.id}>
          {/* En las previsualizaciones los enlaces no navegan: se muestran con su destino como título. */}
          <SocialBadge url={r.url} title={`${r.network === 'otra' ? r.label : SOCIAL_NETWORKS[r.network].label}: ${r.url}`} className={`inline-flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-2xs font-bold uppercase ${onDark ? 'bg-site-bg/15 text-site-bg' : 'bg-site-card text-site-text ring-1 ring-site-border'}`}>
            {r.network === 'otra' ? r.label.slice(0, 3) : SOCIAL_NETWORKS[r.network].short}
            <span className="sr-only"> {r.network === 'otra' ? r.label : SOCIAL_NETWORKS[r.network].label}</span>
          </SocialBadge>
        </li>
      ))}
    </ul>
  )
}

function SocialBadge({ url, title, className, children }: { url: string; title: string; className: string; children: ReactNode }) {
  const link = safeSiteHref(url)
  if (!link || !link.external) return <span title={title} className={className}>{children}</span>
  return (
    <SiteAnchor href={link.href} external newTab title={title} className={className}>
      {children}
    </SiteAnchor>
  )
}

/** Logotipo (el alternativo en tema oscuro) o, si no hay, el nombre del sitio como marca de texto. */
export function SiteLogo({ settings, dark = false, className = '' }: { settings: SiteSettings; dark?: boolean; className?: string }) {
  const src = dark && settings.identity.logoDark ? settings.identity.logoDark : settings.identity.logo
  // Alto fijo y ancho según sus proporciones (General › Cabecera): un SVG sin `width`/`height` (solo
  // `viewBox`) no tiene medidas propias y, con alto máximo y ancho automático, quedaba con ancho 0. Nunca
  // más ancho que el máximo ni que lo disponible.
  if (src)
    return (
      <MediaImg
        src={src}
        alt={settings.identity.name}
        className={`w-auto object-contain ${className}`}
        // Sin porcentajes en el máximo: al medir el enlace se ignoran, y quedaba tan ancho como el logo sin
        // achicar (el logo, corrido a la izquierda). El ancho de la pantalla sí cuenta.
        style={{ height: settings.header.logoHeight, maxWidth: `min(${settings.header.logoMaxWidth}px, calc(100vw - 2 * var(--site-margin)))` }}
        data-testid="site-logo"
      />
    )
  return (
    <span className={`font-site-heading text-3xl font-black tracking-tight text-site-text ${className}`} data-testid="site-wordmark">
      {settings.identity.name}
    </span>
  )
}

/** Un elemento del menú: en el panel muestra su destino; en el sitio público, navega. */
function NavLabel({ item }: { item: MenuLinkView }) {
  return (
    <SiteAnchor href={item.href} external={item.external} newTab={item.newTab}>
      {item.label}
    </SiteAnchor>
  )
}

/**
 * Cabecera del sitio. `menu` es el menú ya resuelto para el tipo de página (Menús, ADR 0022); sin él,
 * no se muestra navegación. Los submenús se abren al pasar el mouse o al llegar con el teclado.
 */
export function SiteHeader({ settings, dark = false, subtitle, menu = [] }: { settings: SiteSettings; dark?: boolean; subtitle?: string; menu?: MenuLinkView[] }) {
  const h = settings.header
  return (
    // Fondo a todo el ancho (ADR 0034); el contenido, en el contenedor.
    <header className={`site-bleed bg-site-header ${h.sticky ? 'sticky top-0 z-10' : ''}`} style={{ '--bleed': 'var(--site-header-bg)' } as CSSProperties} data-testid="site-header">
      <div className={`flex flex-col justify-center gap-1 px-[var(--site-margin)] ${h.logoAlign === 'izquierda' ? 'items-start text-left' : 'items-center text-center'}`} style={{ minHeight: 'var(--site-header-height)' }} data-logo-align={h.logoAlign}>
        {h.showLogo && (
          <SiteAnchor href="/" external={false} title="Inicio">
            <SiteLogo settings={settings} dark={dark} />
          </SiteAnchor>
        )}
        {subtitle && <p className="font-site-meta text-[11px] tracking-widest text-site-text-secondary uppercase">{subtitle}</p>}
      </div>
      {h.showNav && menu.length > 0 && (
        <nav aria-label="Navegación del sitio" className="site-bleed bg-site-nav font-site-nav" style={{ '--bleed': 'var(--site-nav-bg)' } as CSSProperties} data-testid="site-nav">
          <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 px-[var(--site-margin)] py-2 text-sm font-semibold text-site-nav-text">
            {menu.map((m) =>
              m.search ? (
                <li key={m.id} className="flex items-center">
                  <MenuSearch item={m} />
                </li>
              ) : m.children.length === 0 ? (
                <li key={m.id}>
                  <NavLabel item={m} />
                </li>
              ) : (
                <li key={m.id} className="group relative" tabIndex={0} aria-haspopup="true" data-testid={`site-nav-parent-${m.id}`}>
                  <span className="inline-flex items-center gap-1">
                    <NavLabel item={m} />
                    <span aria-hidden className="text-[10px] opacity-80">▾</span>
                  </span>
                  <ul className="invisible absolute top-full left-1/2 z-20 mt-2 min-w-44 -translate-x-1/2 rounded bg-site-nav py-1 text-left font-medium shadow-lg ring-1 ring-black/10 group-focus-within:visible group-hover:visible">
                    {m.children.map((c) => (
                      <li key={c.id} className="px-3 py-1.5 whitespace-nowrap">
                        <NavLabel item={c} />
                      </li>
                    ))}
                  </ul>
                </li>
              ),
            )}
          </ul>
        </nav>
      )}
    </header>
  )
}

export function SiteFooter({ settings }: { settings: SiteSettings }) {
  const f = settings.footer
  const textLinks = (links: SiteSettings['footer']['legalLinks']) =>
    links.map((l) => {
      const link = safeSiteHref(l.url)
      return (
        <li key={l.id} title={link ? undefined : l.url}>
          {link ? (
            <SiteAnchor href={link.href} external={link.external} newTab={link.external}>
              {l.label}
            </SiteAnchor>
          ) : (
            l.label
          )}
        </li>
      )
    })
  return (
    <footer className="site-bleed bg-site-secondary px-[var(--site-margin)] py-6 font-site-meta text-sm text-site-bg" style={{ '--bleed': 'var(--site-secondary)' } as CSSProperties} data-testid="site-footer">
      <div className="grid gap-6" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(10rem, 1fr))` }}>
        <div className="space-y-2">
          <p className="font-site-heading text-lg font-bold">{settings.info.publicName || settings.identity.name}</p>
          {f.institutional && <p className="text-xs leading-relaxed opacity-90">{f.institutional}</p>}
          {f.showSocial && <SocialBadges settings={settings} onDark />}
        </div>
        {f.groups.map((g) => (
          <div key={g.id}>
            <p className="mb-1.5 font-semibold">{g.title}</p>
            <ul className="space-y-1 text-xs opacity-90">{textLinks(g.links)}</ul>
          </div>
        ))}
        {f.contactLinks.length > 0 && (
          <div>
            <p className="mb-1.5 font-semibold">Contacto</p>
            <ul className="space-y-1 text-xs opacity-90">{textLinks(f.contactLinks)}</ul>
          </div>
        )}
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-site-bg/25 pt-3 text-xs opacity-90">
        <p data-testid="site-copyright">{copyrightText(settings)}</p>
        <ul className="flex flex-wrap gap-4">{textLinks(f.legalLinks)}</ul>
      </div>
    </footer>
  )
}
