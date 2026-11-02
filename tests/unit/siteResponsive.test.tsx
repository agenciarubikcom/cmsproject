// Tamaño de pantalla por CSS en el sitio público (ADR 0026, etapa 3): el servidor dibuja una sola página
// para todas las pantallas (sin salto al hidratar y apta para una caché como Cloudflare).
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createDemoContenidos } from '../../src/features/contenidos/mockData'
import { createDefaultSettings } from '../../src/features/general/defaults'
import { hideClasses, mediaQuery, onlyClass, rbVars, responsiveCss } from '../../src/features/general/site/responsive'
import { NoteTemplateView } from '../../src/features/notetemplates/NoteTemplateView'
import { createDemoNoteTemplates } from '../../src/features/notetemplates/presets'
import { createDemoModules } from '../../src/features/reutilizables/demo'
import { moduleResponsive } from '../../src/features/reutilizables/responsive'

const cuts = { tablet: 600, desktop: 1024 }

describe('reglas por tamaño de pantalla', () => {
  it('media queries con los cortes de General, sin huecos ni superposiciones', () => {
    expect(mediaQuery('desktop', cuts)).toBe('(min-width: 1024px)')
    expect(mediaQuery('tablet', cuts)).toBe('(min-width: 600px) and (max-width: 1023.98px)')
    expect(mediaQuery('mobile', cuts)).toBe('(max-width: 599.98px)')
    const css = responsiveCss({ tablet: 700, desktop: 1440 })
    expect(css).toContain('@media (min-width: 1440px){.rb-hide-desktop{display:none!important}')
    expect(css).toContain('.rb-gc{grid-column:var(--gc-m)}')
    expect(css).toContain('.block-tile{grid-column:calc(var(--t-x) + 1) / span var(--t-w)')
  })

  it('variables y clases', () => {
    expect(rbVars('gc', { desktop: '1 / span 8', tablet: '1 / -1', mobile: '1 / -1' })).toEqual({ '--gc-d': '1 / span 8', '--gc-t': '1 / -1', '--gc-m': '1 / -1' })
    expect(hideClasses((bp) => bp !== 'mobile')).toBe('rb-hide-mobile')
    expect(onlyClass('tablet')).toBe('rb-hide-desktop rb-hide-mobile')
  })
})

describe('vista de una nota en modo automático', () => {
  const settings = createDefaultSettings()
  const notes = createDemoContenidos().notes
  // Solo los elementos de la nota (la cabecera, el pie, los módulos y los banners necesitan los stores).
  const base = createDemoNoteTemplates().templates.find((t) => t.pageType !== 'seccion')!
  const own = new Set(['volanta', 'titulo', 'bajada', 'metadatos', 'cuerpo', 'separador', 'espacio'])
  const template = { ...base, regions: base.regions.map((r) => ({ ...r, columns: r.columns.map((c) => ({ ...c, elements: c.elements.filter((e) => own.has(e.type)) })) })) }

  it('una sola página: columnas, márgenes y tamaños por variables; lo oculto en un tamaño, con su clase', () => {
    const region = { ...template.regions[0], hidden: ['mobile' as const] }
    const t = { ...template, regions: [region, ...template.regions.slice(1)] }
    const html = renderToString(<NoteTemplateView template={t} note={notes[0]} notes={notes} settings={settings} breakpoint="auto" />)
    expect(html).toContain('data-breakpoint="auto"')
    expect(html).toContain('rb-nts rb-nss')
    expect(html).toContain('--nts-d:')
    expect(html).toContain('rb-gtc')
    expect(html).toContain('rb-hide-mobile')
    // El mismo resultado en el servidor y en el navegador: no depende de la pantalla.
    expect(renderToString(<NoteTemplateView template={t} note={notes[0]} notes={notes} settings={settings} breakpoint="auto" />)).toBe(html)
  })

  it('con un tamaño fijo (panel), igual que antes: sin clases por tamaño', () => {
    const html = renderToString(<NoteTemplateView template={template} note={notes[0]} notes={notes} settings={settings} breakpoint="mobile" />)
    expect(html).not.toContain('rb-')
  })

})

describe('módulos por tamaño de pantalla', () => {
  it('columnas y grilla de cada tamaño con las mismas reglas que un tamaño fijo', () => {
    const def = { ...createDemoModules()[0], presentation: 'cards' as const, style: { ...createDemoModules()[0].style, columns: 4 as const } }
    const r = moduleResponsive(def, undefined, 'portada', { desktop: 12, tablet: 12, mobile: 12 })
    expect(r.columns).toEqual({ desktop: 4, tablet: 2, mobile: 1 })
    expect(moduleResponsive(def, undefined, 'portada', { desktop: 4, tablet: 12, mobile: 12 }).grid).toEqual({ desktop: 'mobile', tablet: 'tablet', mobile: 'mobile' })
  })
})

describe('cabecera del sitio en las plantillas', () => {
  it('el nombre de la sección debajo del logo, solo si se pide (antes salía siempre)', async () => {
    const { normalizeConfig } = await import('../../src/features/notetemplates/model')
    expect(normalizeConfig('cabecera-sitio', {})).toEqual({ showSection: false })
    expect(normalizeConfig('cabecera-sitio', { showSection: true })).toEqual({ showSection: true })
    expect(normalizeConfig('cabecera-sitio', { showSection: 'si' })).toEqual({ showSection: false })
  })
})

describe('logotipo de la cabecera', () => {
  it('alto, ancho máximo y ubicación en General: la configuración guardada antes recibe los de siempre', async () => {
    const { normalizeSettings } = await import('../../src/features/general/storage')
    const { validateSettings } = await import('../../src/features/general/validation')
    const old = createDefaultSettings() as unknown as { header: Record<string, unknown> }
    delete old.header.logoHeight
    delete old.header.logoMaxWidth
    const s = normalizeSettings(old)
    expect([s.header.logoHeight, s.header.logoMaxWidth]).toEqual([48, 320])
    // Ubicación: centrado como siempre; un valor desconocido, también centrado.
    expect(s.header.logoAlign).toBe('centro')
    expect(normalizeSettings({ ...s, header: { ...s.header, logoAlign: 'derecha' } }).header.logoAlign).toBe('centro')
    expect(normalizeSettings({ ...s, header: { ...s.header, logoAlign: 'izquierda' } }).header.logoAlign).toBe('izquierda')
    expect(validateSettings({ ...s, header: { ...s.header, logoMaxWidth: 5000 } })['header.logoMaxWidth']).toBeTruthy()
    expect(validateSettings(s)['header.logoHeight']).toBeUndefined()
  })
})
