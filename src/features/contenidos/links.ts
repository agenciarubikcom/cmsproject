// Validación de enlaces del cuerpo de las noticias.

/** Solo enlaces http(s) y mailto: el cuerpo se guarda en el navegador y podría venir alterado. */
export function safeHref(href: unknown): string | undefined {
  if (typeof href !== 'string') return undefined
  return /^(https?:\/\/|mailto:)/i.test(href.trim()) ? href.trim() : undefined
}

/** Normaliza la URL de un enlace: agrega https:// si falta y rechaza esquemas peligrosos. */
export function normalizeLink(raw: string): string | null {
  const value = raw.trim()
  if (!value) return null
  if (/^mailto:/i.test(value)) return value
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`
  try {
    const url = new URL(withScheme)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}
