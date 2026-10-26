// Genera src/features/general/googleFonts/catalog.json: el catálogo de Google Fonts en formato
// compacto (solo nombres, categoría, pesos e itálicas; sin archivos de fuentes).
//
// Fuente de los datos: el paquete npm `google-font-metadata` (MIT), que publica la respuesta de la
// API de Google Fonts. Así no hace falta una clave de API en el navegador ni en el repositorio.
//
// Uso (desde la raíz del proyecto):
//   npm pack google-font-metadata && tar xzf google-font-metadata-*.tgz
//   node scripts/google-fonts-catalog.mjs package/data/api-response.json <versión del paquete>
//
// Solo se incluyen familias con alfabeto latino (las que sirven para textos en español).
import { readFileSync, writeFileSync } from 'node:fs'

const [, , input, version = 'desconocida'] = process.argv
if (!input) {
  console.error('Uso: node scripts/google-fonts-catalog.mjs <api-response.json> [versión]')
  process.exit(1)
}

const CATEGORY = { 'sans-serif': 's', serif: 'f', display: 'd', handwriting: 'h', monospace: 'm' }
const api = JSON.parse(readFileSync(input, 'utf8'))
const families = []
for (const f of api) {
  if (!Array.isArray(f.subsets) || !f.subsets.includes('latin')) continue
  if (!/^[A-Za-z0-9 ]{1,80}$/.test(f.family) || !CATEGORY[f.category]) continue
  const weights = new Set()
  let italic = false
  for (const v of f.variants ?? []) {
    const m = /^(\d{3})?(regular|italic)?$/.exec(v)
    if (!m) continue
    const w = m[1] ? Number(m[1]) : 400
    if (v.endsWith('italic')) italic = true
    else weights.add(w)
  }
  if (weights.size === 0) continue
  // Pesos como dígitos: 4 = 400, 7 = 700…
  const w = [...weights].sort((a, b) => a - b).map((x) => x / 100).join('')
  families.push([f.family, CATEGORY[f.category], w, italic ? 1 : 0])
}
families.sort((a, b) => a[0].localeCompare(b[0], 'en'))
const out = { source: 'google-font-metadata (API de Google Fonts)', version, generatedAt: new Date().toISOString().slice(0, 10), families }
writeFileSync(new URL('../src/features/general/googleFonts/catalog.json', import.meta.url), JSON.stringify(out))
console.log(`${families.length} familias`)
