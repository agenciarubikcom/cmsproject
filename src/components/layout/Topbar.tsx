import { ChevronDown, LogOut, Menu, UserRound } from 'lucide-react'
import type { RefObject } from 'react'
import { ContextMenu, type MenuItem } from '../ui/ContextMenu'
import { useContextMenu } from '../ui/useContextMenu'
import { initialsOf, ROLES } from '../../features/usuarios/model'
import { useAccess, useAuth } from '../../features/usuarios/usuariosStoreContext'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ALL_MODULES, APP_TAGLINE } from '../../config/navigation'
import { SECTION_META, SECTION_ORDER } from '../../features/general/defaults'
import { useBanners } from '../../features/banners/bannersStoreContext'
import { useContenidos } from '../../features/contenidos/contenidosStoreContext'
import { useNoteTemplates } from '../../features/notetemplates/noteTemplatesStoreContext'
import { usePortada } from '../../features/portada/portadaStoreContext'
import { useTaxonomy } from '../../features/taxonomy/taxonomyStoreContext'
import { Breadcrumbs, type Crumb } from './Breadcrumbs'

const PORTADA_MODES: Record<string, string> = {
  contenido: 'Modo Contenido',
  template: 'Modo Template',
  'vista-previa': 'Vista previa',
  layout: 'Editor de layout',
}

function useCrumbs(): Crumb[] {
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const { data } = usePortada()
  const { notes } = useContenidos()
  const { positions } = useBanners()
  const { templates } = useNoteTemplates()
  const { categories } = useTaxonomy()
  const [first, second, third] = pathname.split('/').filter(Boolean)
  const mod = ALL_MODULES.find((m) => m.id === first)
  const crumbs: Crumb[] = [{ label: 'Inicio', to: '/' }]
  if (first === 'mi-cuenta') crumbs.push({ label: 'Mis datos' })
  if (!mod) return crumbs
  crumbs.push({ label: mod.label, to: mod.path })
  if (mod.id === 'portada' && second && PORTADA_MODES[second]) {
    const query = params.toString() ? `?${params.toString()}` : ''
    crumbs.push({ label: PORTADA_MODES[second], to: `/portada/${second}${query}` })
    const page = data.pages.find((p) => p.slug === params.get('pagina')) ?? data.pages[0]
    if (second !== 'template' && page) crumbs.push({ label: page.name })
    const block = second === 'layout' ? data.objects[params.get('bloque') ?? ''] : undefined
    if (block) crumbs.push({ label: block.name })
  }
  if (mod.id === 'general' && second) {
    const section = SECTION_ORDER.find((s) => SECTION_META[s].path === second)
    if (section) crumbs.push({ label: SECTION_META[section].label })
  }
  if (mod.id === 'categorias' && second && third === 'vista-previa') {
    crumbs.push({ label: categories.find((c) => c.id === second)?.name ?? 'Sección' }, { label: 'Vista previa' })
  }
  if ((mod.id === 'disenos-notas' || mod.id === 'disenos-secciones') && second) {
    crumbs.push({ label: templates.find((t) => t.id === second)?.name ?? 'Plantilla' })
  }
  if (mod.id === 'banners' && second) {
    const position = positions.find((p) => p.id === second)
    crumbs.push({ label: second === 'nueva' ? 'Nueva posición' : (position?.name ?? 'Posición') })
  }
  if (mod.id === 'contenidos' && second) {
    const note = notes.find((n) => n.id === second)
    if (second === 'nueva') crumbs.push({ label: 'Nueva noticia' })
    else if (note) {
      crumbs.push({ label: note.title || 'Sin título', to: `/contenidos/${note.id}` })
      if (third === 'vista-previa') crumbs.push({ label: 'Vista previa' })
    }
  }
  return crumbs
}

export function Topbar({ onOpenMenu, menuButtonRef, menuOpen = false }: { onOpenMenu?: () => void; menuButtonRef?: RefObject<HTMLButtonElement | null>; menuOpen?: boolean }) {
  const crumbs = useCrumbs()
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-2">
        {onOpenMenu && (
          <button
            ref={menuButtonRef}
            type="button"
            onClick={onOpenMenu}
            aria-label="Abrir menú"
            aria-expanded={menuOpen}
            aria-controls="app-sidebar"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-ink-2 hover:bg-hover hover:text-ink"
            data-testid="sidebar-open"
          >
            <Menu className="size-5" aria-hidden />
          </button>
        )}
        <Breadcrumbs items={crumbs} />
      </div>
      <div className="flex items-center gap-3">
        <span className="hidden items-center gap-1.5 text-xs text-ink-secondary xl:inline-flex">
          <span className="size-1.5 rounded-full bg-warning" aria-hidden />
          {APP_TAGLINE}
        </span>
        <SessionMenu />
      </div>
    </header>
  )
}

/**
 * Menú de la sesión (ADR 0018): Mis datos y Cerrar sesión. “Ver como” se elige en Usuarios; acá solo se
 * avisa mientras está activo, con la opción de volver al usuario propio.
 */
function SessionMenu() {
  const { user: me, logout } = useAuth()
  const { user, viewAs, viewingAs } = useAccess()
  const navigate = useNavigate()
  const menu = useContextMenu()
  if (!me) return null
  const items: MenuItem[] = [
    { label: 'Mis datos', icon: <UserRound className="size-4" />, onSelect: () => navigate('/mi-cuenta') },
    {
      label: 'Cerrar sesión',
      icon: <LogOut className="size-4" />,
      separatorBefore: true,
      onSelect: () => {
        logout()
        navigate('/login', { replace: true })
      },
    },
  ]
  return (
    <>
      {viewingAs && (
        <span className="hidden items-center gap-2 rounded-md bg-warning-soft px-2.5 py-1 text-xs font-medium text-warning-ink md:inline-flex" data-testid="viewing-as">
          Viendo como {user.name}
          <button type="button" className="font-semibold underline underline-offset-2" onClick={() => viewAs(null)} data-testid="viewing-as-exit">
            Volver a mi usuario
          </button>
        </span>
      )}
      <button
        type="button"
        onClick={(e) => (menu.position ? menu.close() : menu.openBelow(e.currentTarget, true))}
        aria-haspopup="menu"
        aria-expanded={Boolean(menu.position)}
        aria-label={`Sesión: ${me.name}. Menú de la cuenta`}
        className="flex items-center gap-2.5 rounded-md py-1 pr-1.5 pl-1 text-sm text-ink-2 hover:bg-hover"
        data-testid="session-menu"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary-hover" aria-hidden>
          {initialsOf(user.name)}
        </span>
        <span className="hidden text-left leading-tight lg:block">
          <span className="block text-label font-semibold text-ink" data-testid="session-name">
            {user.name}
          </span>
          <span className="block text-xs text-ink-secondary" data-testid="session-role">
            {ROLES[user.role].label}
            {viewingAs ? ' · vista previa' : ''}
          </span>
        </span>
        <ChevronDown className="size-3.5 text-ink-muted" aria-hidden />
      </button>
      {menu.position && <ContextMenu x={menu.position.x} y={menu.position.y} label="Cuenta" onClose={menu.close} items={items} />}
    </>
  )
}
