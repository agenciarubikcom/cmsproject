// Versión de lo que muestra el sitio público (ADR 0029). Cambia con cualquier cambio que el sitio pueda
// ver: un registro nuevo, borrado o guardado (cantidad y suma de versiones de cada tabla) y una nota
// programada que llegó a su hora (no cambia nada en la base, pero pasa a verse). No depende de las rutas
// que guardan: también la cambian los scripts (`db:import`, `db:mover-imagenes`).
import { createHash } from 'node:crypto'
import { sql } from 'drizzle-orm'
import type { Db } from '../db/client'

/** Tablas con `tenant_id` y `version` que alimentan el sitio. */
const TABLES = [
  'users',
  'categories',
  'tags',
  'notes',
  'media',
  'documents',
  'note_templates',
  'reusable_modules',
  'module_placements',
  'menus',
  'banner_positions',
  'portada_templates',
  'portada_objects',
  'portada_pages',
] as const

export async function siteVersion(db: Db, tenantId: string): Promise<string> {
  const parts = TABLES.map((t) => sql`(select count(*)::text || ':' || coalesce(sum(version), 0)::text from ${sql.raw(`"${t}"`)} where tenant_id = ${tenantId}) as ${sql.raw(`"${t}"`)}`)
  const due = sql`(select count(*)::text from "notes" where tenant_id = ${tenantId} and status = 'programada' and date <= now()) as "due"`
  const result = await db.execute(sql`select ${sql.join([...parts, due], sql`, `)}`)
  const row = (result as unknown as { rows: Record<string, unknown>[] }).rows[0] ?? {}
  return createHash('sha1').update(JSON.stringify(row)).digest('hex').slice(0, 16)
}
