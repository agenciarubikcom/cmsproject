// Pantallas de la cuenta del lector (spec de usuarios, paywall y suscripciones, §4): se dibujan con el
// aspecto del sitio, con los campos que espera la API, y no se indexan. Se renderizan en el servidor,
// como el resto de las páginas públicas.
import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createDefaultSettings } from '../../src/features/general/defaults'
import { createDemoTaxonomy } from '../../src/features/taxonomy/demo'
import type { PublicSiteData } from '../../src/lib/publicSite'

const tax = createDemoTaxonomy()
const site: PublicSiteData = { generatedAt: '', notes: [], users: [], categories: tax.categories, tags: tax.tags, media: [], docs: {} }

describe('pantallas de la cuenta del lector', () => {
  let render: (node: ReactNode) => string
  let views: typeof import('../../src/site/cuentaViews')

  beforeAll(async () => {
    vi.stubEnv('VITE_STORAGE', 'public')
    vi.resetModules()
    const providers = await import('../../src/site/SiteProviders')
    views = await import('../../src/site/cuentaViews')
    render = (node) =>
      renderToString(
        <MemoryRouter>
          <providers.SiteProviders site={site}>{node}</providers.SiteProviders>
        </MemoryRouter>,
      )
  }, 60_000) // Carga los stores del sitio: con todas las pruebas en paralelo, puede pasar de 5 s.

  afterAll(() => vi.unstubAllEnvs())

  it('el alta pide nombre, mail, contraseña y las dos aceptaciones', () => {
    const html = render(<views.RegisterView />)
    expect(html).toContain('data-testid="site-cuenta"')
    for (const id of ['firstName', 'lastName', 'email', 'password', 'passwordConfirm', 'acceptTerms', 'acceptPrivacy', 'marketingConsent']) {
      expect(html).toContain(`name="${id}"`)
    }
    expect(html).toContain('href="/cuenta/entrar"')
  })

  it('el ingreso ofrece el reenvío del correo de confirmación', () => {
    const html = render(<views.LoginView />)
    for (const id of ['email', 'password']) expect(html).toContain(`name="${id}"`)
    expect(html).toContain('¿No te llegó el correo de confirmación?')
    expect(html).toContain('href="/cuenta/recuperar"')
  })

  it('la recuperación pide el mail y, con el enlace del correo, la contraseña nueva', () => {
    const pedido = render(<views.RecoverView token="" />)
    expect(pedido).toContain('name="email"')
    expect(pedido).toContain('Mandarme el enlace')
    const cambio = render(<views.RecoverView token={'a'.repeat(43)} />)
    expect(cambio).toContain('Elegí una contraseña nueva')
    expect(cambio).toContain('name="passwordConfirm"')
  })

  it('Mi cuenta arranca esperando al servidor y no adelanta ningún dato personal', () => {
    const html = render(<views.AccountView />)
    expect(html).toContain('data-testid="cuenta-working"')
    // El pie del sitio trae el mail de la redacción; lo que no debe aparecer es ningún dato de la cuenta
    // (el estado lo resuelve el servidor con `/api/readers/me`).
    const cuerpo = html.slice(html.indexOf('data-testid="site-cuenta"'), html.indexOf('data-testid="site-footer"'))
    expect(cuerpo).not.toContain('@')
  })

  it('las pantallas de la cuenta no se indexan', async () => {
    vi.doMock('../../src/site/siteData.server', () => ({ siteData: async () => site, siteSettings: () => createDefaultSettings() }))
    const { loader } = await import('../../src/site/routes/cuenta.crear')
    const { meta } = await loader()
    expect(meta).toContainEqual({ name: 'robots', content: 'noindex' })
    vi.doUnmock('../../src/site/siteData.server')
  })
})
