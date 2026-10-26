// Adaptador para las pruebas escritas como lista de comprobaciones: cada `check` es un caso de Vitest
// con su descripción, así el informe dice qué regla falló.
import { expect, it } from 'vitest'

export function check(condition: boolean, description: string): void {
  it(description, () => {
    expect(condition).toBe(true)
  })
}
