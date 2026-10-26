/** Marca de “cambios sin guardar” (punto + texto para lectores de pantalla). */
export function PendingDot({ label = 'Cambios sin guardar' }: { label?: string }) {
  return (
    <span className="inline-flex shrink-0 items-center" title={label} data-testid="pending-dot">
      <span className="size-2 rounded-full bg-warning ring-2 ring-warning/25" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  )
}
