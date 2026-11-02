import { ArrowLeft, EyeOff } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useSettings } from '../general/settingsStoreContext'
import { SiteFooter } from '../general/site/SiteChrome'
import { pageTypeOf } from '../menus/model'
import { SiteMenuHeader } from '../menus/SiteMenuHeader'
import { useSiteBreakpoint } from '../general/useSiteBreakpoint'
import { isLive } from '../contenidos/selectors'
import { useSelectedPage } from './useSelectedPage'
import { usePortada } from './portadaStoreContext'
import { getTemplate, resolveItems } from './selectors'
import { SiteLayout } from './SiteBlocks'
import type { Page, PortadaData } from './types'

/** Cantidad de notas no publicadas ocultas en una página. */
function hiddenCount(data: PortadaData, container: Page): number {
  const template = getTemplate(data, container.templateId)
  if (!template) return 0
  return Object.values(template.regions)
    .flat()
    .map((id) => data.objects[id])
    .filter(Boolean)
    .reduce((sum, object) => {
      const all = resolveItems(data, container, object)
      return sum + all.filter((r) => !isLive(r.note)).length
    }, 0)
}

/** PRT-005 · Vista previa del borrador actual de la portada (solo notas publicadas). */
export function PreviewPage() {
  const { data } = usePortada()
  const { saved: settings } = useSettings()
  const bp = useSiteBreakpoint(settings.layout.breakpoints)
  const [page] = useSelectedPage()
  const template = getTemplate(data, page.templateId)
  if (!template) return <p className="p-8 text-sm text-ink-secondary">La página no tiene template.</p>
  const hidden = hiddenCount(data, page)

  return (
    <div className="min-h-0 flex-1 overflow-auto bg-line-soft p-5">
      <div className="mx-auto mb-3 flex items-center justify-between gap-3" style={{ maxWidth: 'var(--site-container)' }}>
        <Link to={`/portada/contenido?pagina=${page.slug}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          <ArrowLeft className="size-4" /> Volver al editor
        </Link>
        {hidden > 0 && (
          <p className="flex items-center gap-1 text-xs text-ink-secondary">
            <EyeOff className="size-3.5" /> {hidden} {hidden === 1 ? 'nota no publicada oculta' : 'notas no publicadas ocultas'}
          </p>
        )}
      </div>
      {/* Sitio ficticio con la configuración de General: la cabecera y el pie van a todo el ancho; el
          contenido de la portada queda centrado dentro del contenedor del sitio. */}
      <div className="bg-site-bg font-site-body text-site-text shadow" data-testid="preview" data-breakpoint={bp}>
        {template.showHeader !== false && <SiteMenuHeader pageType={pageTypeOf(page)} page={page} settings={settings} subtitle={`${page.name} · vista previa del borrador`} />}
        <div className="mx-auto py-6" style={{ maxWidth: 'var(--site-container)', paddingInline: 'var(--site-margin)' }}>
          <SiteLayout container={page} bp={bp} siteBackground={settings.theme.light.background} />
        </div>
        {template.showFooter !== false && <SiteFooter settings={settings} />}
      </div>
    </div>
  )
}
