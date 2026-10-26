// Fechas visibles (notas, bloques). En el sitio dibujado en el servidor (ADR 0026) la fecha tiene que salir
// igual en el servidor y en el navegador, o la hidratación no coincide y React rehace la página:
// - zona horaria del medio (General › Identidad), no la de la máquina: el servidor puede estar en UTC;
// - espacios comunes: según la versión de ICU, la hora lleva espacio angosto (U+202F) o duro (U+00A0).
// En el panel, sin zona fijada, se usa la del navegador, como antes.

let siteTimeZone: string | undefined

/** Zona horaria del sitio público (la fija SiteProviders). Una zona que no existe se ignora. */
export function setSiteTimeZone(tz: string | undefined) {
  try {
    if (tz) new Intl.DateTimeFormat('es', { timeZone: tz })
    siteTimeZone = tz || undefined
  } catch {
    siteTimeZone = undefined
  }
}

const SPACES = /[  ]/g

export function formatInSiteZone(d: Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('es-UY', { ...options, timeZone: siteTimeZone }).format(d).replace(SPACES, ' ')
}
