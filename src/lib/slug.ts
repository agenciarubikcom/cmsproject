/** Convierte un texto en un slug de URL: minúsculas, sin acentos ni símbolos. */
export function slugify(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'pagina'
  )
}

/** Devuelve `base` o `base-2`, `base-3`… para que no se repita entre los slugs existentes. */
export function uniqueSlug(existing: Iterable<string>, base: string): string {
  const taken = new Set(existing)
  let slug = base
  let n = 2
  while (taken.has(slug)) slug = `${base}-${n++}`
  return slug
}
