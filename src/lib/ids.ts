/** Id único con prefijo legible. Usa crypto.randomUUID (disponible en navegadores modernos y en localhost). */
export function uid(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`
  return `${prefix}-${random}`
}
