// Google Fonts (ADR 0013): URLs armadas desde datos validados, catálogo compacto y normalización.
import { describe, expect, it } from 'vitest'
import { cleanWeights, defaultWeights, googleFontsUrl, googlePreviewUrl, loadGoogleCatalog, parseCatalog, searchFamilies, type GoogleFamily } from '../../src/features/general/googleFonts/model'
import { normalizeExternalFont } from '../../src/features/general/storage'

describe('URLs de Google Fonts', () => {
  it('solo la familia y los pesos elegidos', () => {
    expect(googleFontsUrl('Merriweather', [700, 400, 400])).toBe('https://fonts.googleapis.com/css2?family=Merriweather:wght@400;700&display=swap')
    expect(googleFontsUrl('Playfair Display', [400])).toBe('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400&display=swap')
    expect(googleFontsUrl('Lora', [400, 700], true)).toBe('https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,700;1,400;1,700&display=swap')
  })
  it('rechaza nombres que podrían alterar la URL o la hoja de estilos', () => {
    for (const bad of ['Lora&family=Evil', 'Lora"', 'Lora;}', '../x', '', 'A'.repeat(81)]) expect(googleFontsUrl(bad, [400])).toBeNull()
    expect(googleFontsUrl('Lora', [])).toBeNull()
  })
  it('la muestra pide solo las letras del texto', () => {
    const url = googlePreviewUrl('Lora', [400], 'aab¡')!
    expect(url).toContain('family=Lora:wght@400&text=ab%C2%A1')
    expect(googlePreviewUrl('Lora;', [400])).toBeNull()
  })
  it('pesos: válidos, sin repetir y en orden; por defecto normal y negrita (o los más cercanos)', () => {
    expect(cleanWeights([700, '400', 400, 450, 1000, 100])).toEqual([100, 400, 700])
    expect(cleanWeights('x')).toEqual([])
    expect(defaultWeights([300, 400, 500, 700, 900])).toEqual([400, 700])
    expect(defaultWeights([400])).toEqual([400])
    expect(defaultWeights([300, 800])).toEqual([300, 800])
  })
})

describe('catálogo', () => {
  it('lee el formato compacto y descarta filas inválidas', () => {
    const c = parseCatalog({ version: '1', generatedAt: 'hoy', families: [['Lora', 'f', '4567', 1], ['Mala;', 'f', '4', 0], ['Otra', 'x', '4', 0], 'basura', ['Mono', 'm', '4', 0]] })
    expect(c.families).toEqual([
      { family: 'Lora', category: 'serif', weights: [400, 500, 600, 700], italic: true },
      { family: 'Mono', category: 'monospace', weights: [400], italic: false },
    ])
  })
  it('el catálogo incluido tiene las familias de Google con alfabeto latino', async () => {
    const c = await loadGoogleCatalog()
    expect(c.families.length).toBeGreaterThan(1500)
    expect(c.families.find((f) => f.family === 'Merriweather')?.category).toBe('serif')
    expect(c.families.every((f) => /^[A-Za-z0-9 ]+$/.test(f.family))).toBe(true)
  })
  it('búsqueda sin acentos ni mayúsculas, lo que empieza igual primero, y por categoría', () => {
    const fams: GoogleFamily[] = [
      { family: 'Noto Serif', category: 'serif', weights: [400], italic: false },
      { family: 'Roboto', category: 'sans-serif', weights: [400], italic: false },
      { family: 'Roboto Mono', category: 'monospace', weights: [400], italic: false },
      { family: 'Merriweather', category: 'serif', weights: [400], italic: false },
    ]
    expect(searchFamilies(fams, 'ROBOTO').map((f) => f.family)).toEqual(['Roboto', 'Roboto Mono'])
    expect(searchFamilies(fams, 'oto').map((f) => f.family)).toEqual(['Noto Serif', 'Roboto', 'Roboto Mono'])
    expect(searchFamilies(fams, '', ['serif']).map((f) => f.family)).toEqual(['Noto Serif', 'Merriweather'])
  })
})

describe('fuente guardada', () => {
  const base = { id: 'f1', family: 'Lora', url: 'https://evil.example/x.css', fallback: 'serif', enabled: true }
  it('una de Google rehace su URL desde la familia y los pesos (lo guardado podría estar alterado)', () => {
    expect(normalizeExternalFont({ ...base, provider: 'google', weights: [700, 400], italic: false }).url).toBe('https://fonts.googleapis.com/css2?family=Lora:wght@400;700&display=swap')
    expect(normalizeExternalFont({ ...base, provider: 'google', weights: [] }).weights).toEqual([400])
    expect(normalizeExternalFont({ ...base, family: 'Lora"', provider: 'google', weights: [400] }).url).toBe('')
  })
  it('una declarada a mano conserva su URL y no lleva pesos', () => {
    const f = normalizeExternalFont({ ...base, url: 'https://fonts.example/x.css', weights: [400], italic: true })
    expect(f).toEqual({ id: 'f1', family: 'Lora', url: 'https://fonts.example/x.css', fallback: 'serif', enabled: true, provider: 'manual' })
  })
})
