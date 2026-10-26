// Posiciones publicitarias de demostración (ficticias). Las creatividades de imagen son SVG
// generados acá; los snippets apuntan a dominios .example, que no existen.
import { BANNERS_SCHEMA_VERSION, createPosition, defaultVariant } from './model'
import type { BannerPosition, BannersData, BannerVariant } from './types'

/** Creatividad de ejemplo: un SVG con el tamaño indicado, como data URI. */
export function demoCreative(width: number, height: number, label: string, fill: string): string {
  const fontSize = Math.max(11, Math.min(28, Math.round(height / 3.2)))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="${fill}"/><rect x="3" y="3" width="${width - 6}" height="${height - 6}" fill="none" stroke="#ffffff" stroke-opacity="0.5" stroke-dasharray="6 4"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="Arial, sans-serif" font-size="${fontSize}" font-weight="700" fill="#ffffff">${label}</text></svg>`
  const bytes = new TextEncoder().encode(svg)
  return `data:image/svg+xml;base64,${btoa(String.fromCharCode(...bytes))}`
}

function variant(base: Partial<BannerVariant> & Pick<BannerVariant, 'mode'>): BannerVariant {
  const size = base.sizes?.[0] ?? { width: 728, height: 90 }
  return { ...defaultVariant(base.mode, size), ...base }
}

export function createDemoBanners(now = '2026-10-01T12:00:00.000Z'): BannersData {
  const superior: BannerPosition = {
    ...createPosition('bnr-home-superior', 'home-superior', 'Home · Leaderboard superior', now),
    campaign: 'Ferretería El Tornillo (ficticia)',
    variants: {
      desktop: variant({
        mode: 'propia',
        contentType: 'imagen',
        sizes: [{ width: 728, height: 90 }],
        reserve: { width: 728, height: 90 },
        image: { src: demoCreative(728, 90, 'Anuncio de ejemplo 728×90', '#1f5f8b'), alt: 'Ferretería El Tornillo: ofertas de primavera', url: 'https://tornillo.example/primavera', newTab: true },
      }),
      tablet: variant({ mode: 'heredar' }),
      mobile: variant({
        mode: 'propia',
        contentType: 'imagen',
        sizes: [{ width: 320, height: 50 }],
        reserve: { width: 320, height: 50 },
        image: { src: demoCreative(320, 50, 'Anuncio 320×50', '#1f5f8b'), alt: 'Ferretería El Tornillo: ofertas de primavera', url: 'https://tornillo.example/primavera', newTab: true },
      }),
    },
  }
  const lateral: BannerPosition = {
    ...createPosition('bnr-lateral', 'lateral-derecho', 'Lateral · Medium Rectangle', now),
    notes: 'Snippet de publicidad directa de un proveedor ficticio.',
    variants: {
      desktop: variant({
        mode: 'propia',
        contentType: 'codigo',
        sizes: [{ width: 300, height: 250 }],
        reserve: { width: 300, height: 250 },
        code: {
          provider: 'html',
          adUnitPath: '',
          code: '<div id="adx-lateral"></div>\n<script async src="https://ads.proveedor.example/tag.js"></script>\n<script>\n  window.adq = window.adq || [];\n  adq.push({ slot: "adx-lateral", size: [300, 250] });\n</script>',
        },
      }),
      tablet: variant({ mode: 'heredar' }),
      mobile: variant({ mode: 'oculta' }),
    },
  }
  const gpt: BannerPosition = {
    ...createPosition('bnr-entre-notas', 'entre-notas', 'Entre notas · Ad Manager', now),
    notes: 'Preparado para Google Ad Manager. La red y la unidad son ficticias.',
    variants: {
      desktop: variant({
        mode: 'propia',
        contentType: 'codigo',
        sizes: [
          { width: 970, height: 250 },
          { width: 728, height: 90 },
        ],
        reserve: { width: 970, height: 250 },
        code: { provider: 'gpt', code: '', adUnitPath: '/1234567/entre_notas' },
      }),
      tablet: variant({
        mode: 'propia',
        contentType: 'codigo',
        sizes: [{ width: 728, height: 90 }],
        reserve: { width: 728, height: 90 },
        code: { provider: 'gpt', code: '', adUnitPath: '/1234567/entre_notas' },
      }),
      mobile: variant({
        mode: 'propia',
        contentType: 'codigo',
        sizes: [
          { width: 300, height: 250 },
          { width: 320, height: 50 },
        ],
        reserve: { width: 300, height: 250 },
        code: { provider: 'gpt', code: '', adUnitPath: '/1234567/entre_notas_mobile' },
      }),
    },
  }
  const sky: BannerPosition = {
    ...createPosition('bnr-skyscraper', 'lateral-skyscraper', 'Lateral · Skyscraper (pausado)', now),
    enabled: false,
    campaign: 'Campaña de invierno (finalizada)',
    variants: {
      desktop: variant({
        mode: 'propia',
        contentType: 'imagen',
        sizes: [{ width: 160, height: 600 }],
        reserve: { width: 160, height: 600 },
        image: { src: demoCreative(160, 600, '160×600', '#7a3e9d'), alt: 'Campaña de invierno', url: '', newTab: true },
      }),
      tablet: variant({ mode: 'oculta' }),
      mobile: variant({ mode: 'oculta' }),
    },
  }
  return { schemaVersion: BANNERS_SCHEMA_VERSION, positions: [superior, lateral, gpt, sky] }
}
