/** Números de página a mostrar: primera, última y vecinas de la actual, con '…' en los saltos. */
export function pageNumbers(current: number, total: number): Array<number | '…'> {
  const set = new Set([1, total, current - 1, current, current + 1].filter((n) => n >= 1 && n <= total))
  const sorted = [...set].sort((a, b) => a - b)
  const out: Array<number | '…'> = []
  for (const n of sorted) {
    const prev = out[out.length - 1]
    if (typeof prev === 'number' && n - prev > 1) out.push(n - prev === 2 ? prev + 1 : '…')
    out.push(n)
  }
  return out
}
