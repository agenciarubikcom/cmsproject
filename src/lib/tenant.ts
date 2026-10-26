// Medio (tenant) dueño de los datos (arquitectura multiempresa, ADR 0011).
// El prototipo tiene un único medio de demostración. Cada documento guardado indica a qué medio
// pertenece, para que la migración a la API pueda asignar los datos sin adivinar.
// ⚠️ Esto NO es aislamiento ni seguridad: localStorage es del navegador, no de un medio. En la API el
// medio se resuelve en el servidor a partir de la sesión y el dominio, nunca desde el navegador.

export interface TenantRef {
  id: string
  name: string
  slug: string
}

export const DEMO_TENANT: TenantRef = { id: 'tenant-demo', name: 'Medio de demostración', slug: 'demo' }

/** Medio activo. Hoy siempre el de demostración; mañana, el de la sesión (lo decide la API). */
export function currentTenant(): TenantRef {
  return DEMO_TENANT
}
