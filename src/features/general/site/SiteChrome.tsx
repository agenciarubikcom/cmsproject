// Piezas del sitio público (cabecera, pie y redes) dibujadas con la configuración del sitio y las
// variables --site-*. Las usan las previsualizaciones del panel (los enlaces no navegan: muestran su
// destino) y el sitio público (ADR 0025), donde los enlaces son de verdad.
import { SOCIAL_NETWORKS } from '../defaults'
import { copyrightText, visibleSocial } from '../theme'
import type { SiteSettings } from '../types'
import { MediaImg } from '../../../components/ui/MediaImg'
import type { MenuLinkView } from '../../menus/types'
import type { CSSProperties, ReactNode } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Menu, Search, X } from 'lucide-react'
import { createPortal } from 'react-dom'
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
function MenuSearch({ item, variant = 'default' }: { item: MenuLinkView; variant?: 'default' | 'sidebar' }) {
  const { isPublic } = useSiteSurface()
  const navigate = useNavigate()
  const display = item.search?.display ?? 'icono'
  if (display === 'icono') {
    const className = variant === 'sidebar' ? 'inline-flex size-10 items-center justify-center rounded border border-site-border hover:bg-black/5' : 'inline-flex size-8 items-center justify-center rounded-full hover:bg-site-bg/15'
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
      {variant === 'default' && <Search className="pointer-events-none absolute left-2.5 size-3.5 text-site-text-secondary" aria-hidden />}
      <input
        type="search"
        name="q"
        aria-label={item.label}
        placeholder={item.search?.placeholder || item.label}
        maxLength={100}
        readOnly={!isPublic}
        className={
          variant === 'sidebar'
            ? 'h-11 w-full rounded border border-site-border bg-site-bg py-2 pr-11 pl-4 font-site-body text-sm font-normal text-site-text placeholder:text-site-text-secondary'
            : 'h-8 w-40 rounded-full bg-site-bg py-1 pr-3 pl-8 font-site-body text-sm font-normal text-site-text placeholder:text-site-text-secondary'
        }
      />
      {variant === 'sidebar' && <Search className="pointer-events-none absolute right-3 size-4 text-site-text-secondary" aria-hidden />}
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
  // El menú de hamburguesa es independiente de la navegación horizontal: sirve aunque `showNav` esté apagado.
  const [menuOpen, setMenuOpen] = useState(false)
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({})
  const showMenuButton = h.showMenuButton && menu.length > 0
  const sidebarSearch = useMemo<MenuLinkView>(
    () =>
      (() => {
        const search = menu.find((item) => item.search)
        if (search) return { ...search, search: { display: 'caja', placeholder: search.search?.placeholder || 'Buscar' } }
        return { id: 'site-sidebar-search', label: 'Buscar', href: '/buscar', external: false, newTab: false, children: [], search: { display: 'caja', placeholder: 'Buscar' } }
      })(),
    [menu],
  )
  const sidebarItems = useMemo(() => menu.filter((item) => !item.search), [menu])
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menuOpen])
  useEffect(() => {
    if (!menuOpen) setExpandedGroups({})
  }, [menuOpen])
  const toggleGroup = (id: string) => setExpandedGroups((current) => ({ ...current, [id]: !current[id] }))
  const sidebarPanel =
    showMenuButton && menuOpen ? (
      <nav id="site-nav-panel" aria-label="Navegación del sitio" className="fixed inset-y-0 left-0 z-[9999] flex w-[19rem] max-w-[92vw] flex-col overflow-y-auto border-r border-site-border bg-site-bg font-site-nav text-site-text shadow-2xl" data-testid="site-nav-panel">
        <div className="flex items-center justify-between gap-3 border-b border-site-border px-4 py-4">
          <SiteAnchor href="/" external={false} title="Inicio" className="min-w-0">
            {settings.identity.logo ? (
              <MediaImg
                src={settings.identity.logo}
                alt={settings.identity.name}
                className="h-8 w-auto max-w-[12rem] object-contain"
                data-testid="site-panel-logo"
              />
            ) : (
              <span className="font-site-heading text-xl font-black tracking-tight text-site-text" data-testid="site-panel-wordmark">
                {settings.info.publicName || settings.identity.name}
              </span>
            )}
          </SiteAnchor>
          <button type="button" onClick={() => setMenuOpen(false)} aria-label="Cerrar menú" className="inline-flex size-8 shrink-0 items-center justify-center text-site-text hover:text-site-text-secondary" data-testid="site-menu-close">
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <div className="border-b border-site-border px-4 py-4">
          <MenuSearch item={sidebarSearch} variant="sidebar" />
        </div>
        {/* Al tocar un enlace se cierra el menú; los grupos se despliegan aparte desde su flecha. */}
        <ul className="flex flex-col" onClick={() => setMenuOpen(false)}>
          {sidebarItems.map((m) => (
            <li key={m.id} className="border-b border-site-border last:border-b-0">
              <div className="flex items-center gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-1 font-site-heading text-[1.12rem] font-bold leading-6">
                  <NavLabel item={m} />
                </div>
                {m.children.length > 0 && (
                  <button
                    type="button"
                    aria-label={expandedGroups[m.id] ? `Ocultar submenú de ${m.label}` : `Mostrar submenú de ${m.label}`}
                    aria-expanded={expandedGroups[m.id] ? 'true' : 'false'}
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      toggleGroup(m.id)
                    }}
                    className="inline-flex size-7 shrink-0 items-center justify-center text-site-text-secondary transition-colors hover:text-site-text"
                    data-testid={`site-nav-toggle-${m.id}`}
                  >
                    {expandedGroups[m.id] ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                  </button>
                )}
              </div>
              {m.children.length > 0 && expandedGroups[m.id] && (
                <ul className="border-t border-site-border bg-black/[0.02] px-4 py-2 text-sm font-medium text-site-text-secondary">
                  {m.children.map((c) => (
                    <li key={c.id} className="py-2">
                      <NavLabel item={c} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </nav>
    ) : null
  return (
    // El color va de lado a lado (ADR 0034); el contenido sigue el ancho del contenedor del sitio.
    <header className={`site-bleed relative bg-site-header ${h.sticky ? 'sticky top-0 z-10' : ''}`} style={{ '--bleed': 'var(--site-header-bg)' } as CSSProperties} data-testid="site-header">
      <div className="mx-auto flex items-center gap-3" style={{ maxWidth: 'var(--site-container)', paddingInline: 'var(--site-margin)', minHeight: 'var(--site-header-height)' }} data-logo-align={h.logoAlign}>
        {showMenuButton && (
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={menuOpen}
            aria-controls="site-nav-panel"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-site-text hover:bg-site-bg/15"
            data-testid="site-menu-button"
          >
            {menuOpen ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </button>
        )}
        <div className={`flex min-w-0 flex-1 flex-col justify-center gap-1 ${h.logoAlign === 'izquierda' ? 'items-start text-left' : 'items-center text-center'}`}>
          {h.showLogo && (
            <SiteAnchor href="/" external={false} title="Inicio">
              <SiteLogo settings={settings} dark={dark} />
            </SiteAnchor>
          )}
          {subtitle && <p className="font-site-meta text-[11px] tracking-widest text-site-text-secondary uppercase">{subtitle}</p>}
        </div>
        {/* Espacio simétrico al botón: el logotipo queda centrado cuando va al centro. */}
        {showMenuButton && <span className="size-9 shrink-0" aria-hidden />}
      </div>
      {h.showNav && menu.length > 0 && (
        <nav aria-label="Navegación del sitio" className="site-bleed bg-site-nav font-site-nav" style={{ '--bleed': 'var(--site-nav-bg)' } as CSSProperties} data-testid="site-nav">
          <ul className="mx-auto flex flex-wrap items-center justify-center gap-x-5 gap-y-1 py-2 text-sm font-semibold text-site-nav-text" style={{ maxWidth: 'var(--site-container)', paddingInline: 'var(--site-margin)' }}>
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
      {sidebarPanel && typeof document !== 'undefined' ? createPortal(sidebarPanel, document.body) : null}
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
    // El color va de lado a lado (ADR 0034); el contenido sigue el ancho del contenedor del sitio, como
    // el resto de las páginas.
    <footer className="site-bleed bg-site-secondary font-site-meta text-sm text-site-bg" style={{ '--bleed': 'var(--site-secondary)' } as CSSProperties} data-testid="site-footer">
      <div className="mx-auto py-6" style={{ maxWidth: 'var(--site-container)', paddingInline: 'var(--site-margin)' }}>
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
      </div>
    </footer>
  )
}
