// Documento del sitio público (ADR 0026): <html>, <head> con metadatos, estilo y fuentes de General, los
// stores del panel con lo publicado (sin esperar ni mostrar «Cargando…») y la barra de consentimiento.
// Se dibuja en el servidor y se hidrata en el navegador con los mismos datos.
import '@fontsource-variable/inter'
import '@fontsource-variable/schibsted-grotesk'
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useRouteError, useRouteLoaderData, type LinksFunction, type MetaFunction, type ShouldRevalidateFunction } from 'react-router'
import appCss from '../index.css?url'
import { SiteSurfaceContext } from '../features/general/site/surface'
import { antiBlockInlineScript } from '../features/general/antiBlock'
import { activeExternalFonts, buildThemeCss } from '../features/general/theme'
import { responsiveCss } from '../features/general/site/responsive'
import type { SiteSettings } from '../features/general/types'
import { installErrorReporter } from '../lib/errorReporter'
import type { PublicSiteData } from '../lib/publicSite'
import { SiteProviders } from './SiteProviders'
import { ConsentBar } from './Consent'
import { readConsent, type Consent } from './consentPref'
import { NotFoundView } from './pages'
import { PageViews } from './PageViews'
import { browserSite, siteData, siteSettings } from './siteData.server'

export const links: LinksFunction = () => [{ rel: 'stylesheet', href: appCss }]

export async function loader(): Promise<{ site: PublicSiteData; settings: SiteSettings }> {
  // Lo publicado, sin los cuerpos de las notas: cada nota manda el suyo (datos por página).
  const site = browserSite(await siteData())
  return { site, settings: siteSettings() }
}

/** Página de error (404 o servidor): sin indexar. Las páginas que existen arman sus metadatos en su ruta. */
export const meta: MetaFunction = ({ error }) =>
  error ? [{ title: isRouteErrorResponse(error) && error.status === 404 ? 'Página no encontrada' : 'Sitio no disponible' }, { name: 'robots', content: 'noindex' }] : []

/** Lo publicado se trae al entrar; al navegar entre páginas se reutiliza (las rutas validan en el servidor). */
export const shouldRevalidate: ShouldRevalidateFunction = () => false

type RootData = Awaited<ReturnType<typeof loader>>

/** <html> y <head>: idioma, estilo (--site-*) y fuentes de General desde el servidor. */
export function Layout({ children }: { children: ReactNode }) {
  const data = useRouteLoaderData<RootData>('root')
  const settings = data?.settings
  const fonts = settings ? [...new Map(activeExternalFonts(settings).filter((f) => /^https:\/\//.test(f.url)).map((f) => [f.url, f.family])).entries()] : []
  const antiBlock = settings ? antiBlockInlineScript(settings) : null
  return (
    <html lang={settings?.seo.language || settings?.identity.language || 'es'}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
        {settings && <style id="site-theme-ssr">{buildThemeCss(settings)}</style>}
        {/* Tamaño de pantalla por CSS, con los breakpoints de General (ADR 0026). */}
        {settings && <style id="site-responsive">{responsiveCss(settings.layout.breakpoints)}</style>}
        {fonts.map(([url, family]) => (
          <link key={url} rel="stylesheet" href={url} crossOrigin="anonymous" referrerPolicy="no-referrer" data-site-font={family} />
        ))}
        {antiBlock ? <script id="site-antiblock" dangerouslySetInnerHTML={{ __html: antiBlock }} /> : null}
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  )
}

const noSubscribe = () => () => undefined

/** Superficie del sitio y consentimiento (se lee al montar: el servidor no conoce la elección del lector). */
function Surface({ children }: { children: ReactNode }) {
  // Lo guardado en este navegador (en el servidor, `undefined`: no se dibuja la barra ni se carga publicidad).
  const stored = useSyncExternalStore(noSubscribe, readConsent, () => undefined)
  const [chosen, setConsent] = useState<Consent | null>(null)
  const consent = chosen ?? stored
  const surface = useMemo(() => ({ isPublic: true, consent: consent === 'aceptado' }), [consent])
  return (
    <SiteSurfaceContext.Provider value={surface}>
      {children}
      {consent === null && <ConsentBar onChoose={setConsent} />}
    </SiteSurfaceContext.Provider>
  )
}

export default function App() {
  const data = useRouteLoaderData<RootData>('root')!
  // Errores del navegador al registro de Estado del sistema (ADR 0037).
  useEffect(() => installErrorReporter('sitio', '/api/public/client-error'), [])
  return (
    <SiteProviders site={data.site}>
      <Surface>
        <Outlet />
      </Surface>
      {/* Visitas, sin cookies (ADR 0038). */}
      <PageViews />
    </SiteProviders>
  )
}

/** 404 (lo que no existe o no está publicado) y errores del servidor, con el aspecto del sitio si hay datos. */
export function ErrorBoundary() {
  const error = useRouteError()
  const data = useRouteLoaderData<RootData>('root')
  const notFound = isRouteErrorResponse(error) && error.status === 404
  if (!data) {
    return (
      <main style={{ padding: 32, fontFamily: 'system-ui, sans-serif' }}>
        <h1>{notFound ? 'No encontramos esta página' : 'El sitio no está disponible en este momento'}</h1>
      </main>
    )
  }
  return (
    <SiteProviders site={data.site}>
      <Surface>
        <NotFoundView unavailable={!notFound} />
      </Surface>
    </SiteProviders>
  )
}
