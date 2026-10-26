// Clases compartidas del panel (ADR 0015), para elementos que no siempre son el mismo componente:
// - botones: los usa `Button` y también los enlaces que se ven como botón (“Nueva noticia”);
// - pestañas: las del encabezado de página (enlaces o botones).
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md'

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-white hover:bg-primary-hover disabled:bg-primary/40',
  secondary: 'bg-surface text-ink ring-1 ring-inset ring-line hover:bg-hover disabled:bg-surface disabled:text-ink-muted',
  ghost: 'text-ink-2 hover:bg-hover hover:text-ink disabled:text-ink-muted',
  // Fondo más oscuro que --color-danger para que el texto blanco cumpla contraste AA.
  danger: 'bg-danger-hover text-white hover:bg-danger-ink disabled:bg-danger/40',
}

/** Alturas: 36 px (md, la de los campos) y 32 px (sm, barras densas). */
const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-2.5 text-label gap-1.5',
  md: 'h-9 px-3.5 text-sm gap-1.5',
}

export function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', extra = ''): string {
  return `inline-flex shrink-0 items-center justify-center rounded-md font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:shadow-[var(--focus-ring)] disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${extra}`
}

/** Pestaña del encabezado (enlace o botón): subrayado azul la activa y un contador opcional. */
export function tabClass(active: boolean): string {
  return `inline-flex shrink-0 items-center gap-2 border-b-2 px-0.5 pb-3 pt-1 text-sm whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:shadow-[var(--focus-ring)] ${
    active ? 'border-primary font-semibold text-ink' : 'border-transparent text-ink-secondary hover:border-line hover:text-ink'
  }`
}

/** Superficie blanca con borde (tablas, barras de filtros, secciones). Sin sombra: solo flota lo que flota. */
export const surfaceClass = 'rounded-lg border border-line bg-surface'

/** Etiqueta chica sobre un filtro o campo compacto. */
export const filterLabelClass = 'mb-1.5 block text-xs font-semibold text-ink-2'
