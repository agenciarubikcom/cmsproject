const PALETTE: Record<string, [string, string]> = {
  Ciudad: ['#cbd5e1', '#64748b'],
  Economía: ['#bfdbfe', '#1d4ed8'],
  Ciencia: ['#bbf7d0', '#15803d'],
  Cultura: ['#fde68a', '#b45309'],
  Deportes: ['#fecaca', '#b91c1c'],
}

/** Imagen placeholder en SVG (data URI) con el nombre de la sección y la marca DEMO. */
export function placeholderImage(section: string, seed: number): string {
  const [bg, fg] = PALETTE[section] ?? ['#e2e8f0', '#475569']
  const cx = 60 + ((seed * 53) % 200)
  const cy = 40 + ((seed * 37) % 100)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">
<rect width="320" height="180" fill="${bg}"/>
<circle cx="${cx}" cy="${cy}" r="70" fill="${fg}" opacity="0.12"/>
<circle cx="${320 - cx}" cy="${180 - cy}" r="40" fill="${fg}" opacity="0.18"/>
<text x="16" y="164" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="${fg}">${section.toUpperCase()} · DEMO</text>
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
