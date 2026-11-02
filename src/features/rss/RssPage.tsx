import { CheckCircle2, CircleDot, Rss, Save, Undo2 } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Checkbox } from '../../components/ui/Field'
import { Notice } from '../../components/ui/Notice'
import { PageHeader } from '../../components/ui/PageHeader'
import { RSS_LIMIT, rssPath, rssSitemapPath } from '../../site/rss'
import { siteBase } from '../../site/seo'
import { FormCard } from '../general/fields'
import { useSettings, type SettingsStatus } from '../general/settingsStoreContext'

function StatusChip({ status, savedAt }: { status: SettingsStatus; savedAt: string | null }) {
  if (status === 'dirty') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-warning-ink" data-testid="rss-status">
        <CircleDot className="size-3.5" aria-hidden /> Cambios sin guardar
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success-ink" data-testid="rss-status">
      <CheckCircle2 className="size-3.5" aria-hidden /> {status === 'saving' ? 'Guardando…' : savedAt ? `Guardado ${new Date(savedAt).toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit' })}` : 'Configuración lista'}
    </span>
  )
}

function FeedCard({
  title,
  description,
  enabled,
  sitemap,
  onEnabled,
  onSitemap,
  urls,
}: {
  title: string
  description: string
  enabled: boolean
  sitemap: boolean
  onEnabled: (value: boolean) => void
  onSitemap: (value: boolean) => void
  urls: string[]
}) {
  return (
    <FormCard title={title} description={description}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Checkbox label="Feed activo" checked={enabled} onChange={(e) => onEnabled(e.target.checked)} />
        <Checkbox label="Incluir su sitemap en sitemap.xml" checked={sitemap} disabled={!enabled} onChange={(e) => onSitemap(e.target.checked)} />
      </div>
      <div className="space-y-1 text-xs text-ink-secondary">
        {urls.map((url) => (
          <p key={url} className="break-all rounded-md bg-canvas px-3 py-2 font-mono">
            {url}
          </p>
        ))}
      </div>
    </FormCard>
  )
}

export function RssPage() {
  const { draft, update, dirty, save, discard, status, savedAt, errors } = useSettings()
  const base = siteBase(draft)
  const setFeed = (feed: keyof typeof draft.rss, field: 'enabled' | 'sitemap', value: boolean) =>
    update((settings) => ({
      ...settings,
      rss: {
        ...settings.rss,
        [feed]:
          field === 'enabled' ? { ...settings.rss[feed], enabled: value, ...(value ? {} : { sitemap: false }) } : { ...settings.rss[feed], sitemap: value },
      },
    }))

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        title="RSS"
        description="Feeds del sitio y sus sitemaps asociados. `sitemap.xml` funciona como índice: siempre publica el sitemap general del sitio y suma los sitemaps RSS que dejes prendidos."
        actions={
          <>
            <StatusChip status={status} savedAt={savedAt} />
            <Button disabled={!dirty} onClick={() => discard()} data-testid="rss-cancel">
              <Undo2 className="size-4" aria-hidden /> Cancelar
            </Button>
            <Button variant="primary" disabled={!dirty || status === 'saving'} onClick={() => void save()} data-testid="rss-save">
              <Save className="size-4" aria-hidden /> Guardar
            </Button>
          </>
        }
      />

      <div className="mx-auto max-w-[1100px] space-y-5 p-5 sm:p-6">
        {Object.keys(errors).length > 0 && <Notice tone="warning">Hay cambios en la configuración global con errores. Hasta corregirlos, el guardado de RSS también queda bloqueado porque comparten el mismo documento de configuración.</Notice>}
        <Notice>
          Cada feed publica sus {RSS_LIMIT} notas más recientes y enlaza por mes con feeds de archivo (<span className="font-mono">rel=&quot;prev-archive&quot;</span> y <span className="font-mono">rel=&quot;next-archive&quot;</span>) que traen todas las notas de ese mes, sin límite: <span className="font-mono">/rss/&lt;año&gt;/&lt;mes&gt;.xml</span> en el general y <span className="font-mono">/rss/seccion/&lt;sección&gt;/&lt;año&gt;/&lt;mes&gt;.xml</span> en los de sección, y lo mismo con tags y autores. Los sitemaps específicos quedan disponibles aunque no los publiques en el índice principal; prender el sitemap solo los agrega a <span className="font-mono">/sitemap.xml</span>.
        </Notice>

        <FeedCard
          title="Feed general"
          description="Últimas notas publicadas del sitio."
          enabled={draft.rss.main.enabled}
          sitemap={draft.rss.main.sitemap}
          onEnabled={(value) => setFeed('main', 'enabled', value)}
          onSitemap={(value) => setFeed('main', 'sitemap', value)}
          urls={[`${base}${rssPath('main')}`, `${base}${rssSitemapPath('main')}`]}
        />

        <FeedCard
          title="Feeds por sección"
          description="Un feed por cada categoría activa que tenga noticias publicadas."
          enabled={draft.rss.sections.enabled}
          sitemap={draft.rss.sections.sitemap}
          onEnabled={(value) => setFeed('sections', 'enabled', value)}
          onSitemap={(value) => setFeed('sections', 'sitemap', value)}
          urls={[`${base}${rssPath('sections', 'politica')}`, `${base}${rssSitemapPath('sections')}`, `${base}${rssSitemapPath('sections', 'politica')}`]}
        />

        <FeedCard
          title="Feeds por tag"
          description="Un feed por cada tag activo que tenga noticias publicadas."
          enabled={draft.rss.tags.enabled}
          sitemap={draft.rss.tags.sitemap}
          onEnabled={(value) => setFeed('tags', 'enabled', value)}
          onSitemap={(value) => setFeed('tags', 'sitemap', value)}
          urls={[`${base}${rssPath('tags', 'economia')}`, `${base}${rssSitemapPath('tags')}`, `${base}${rssSitemapPath('tags', 'economia')}`]}
        />

        <FeedCard
          title="Feeds por autor"
          description="Un feed por cada firma que tenga notas publicadas."
          enabled={draft.rss.authors.enabled}
          sitemap={draft.rss.authors.sitemap}
          onEnabled={(value) => setFeed('authors', 'enabled', value)}
          onSitemap={(value) => setFeed('authors', 'sitemap', value)}
          urls={[`${base}${rssPath('authors', 'ana-perez')}`, `${base}${rssSitemapPath('authors')}`, `${base}${rssSitemapPath('authors', 'ana-perez')}`]}
        />

        <section className="rounded-lg border border-line bg-surface p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Rss className="size-4" aria-hidden /> Índice principal
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">Esta es la URL que podés dejar en robots y enviar a Google Search Console. El contenido cambia según qué sitemaps RSS estén activos.</p>
          <p className="mt-3 break-all rounded-md bg-canvas px-3 py-2 font-mono text-xs text-ink-secondary">{base}/sitemap.xml</p>
          <p className="mt-2 break-all rounded-md bg-canvas px-3 py-2 font-mono text-xs text-ink-secondary">{base}/sitemaps/sitio.xml</p>
        </section>
      </div>
    </div>
  )
}
