import { drizzle } from 'drizzle-orm/node-postgres'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import pg from 'pg'
import { requireDatabaseUrl } from '../config'
import * as schema from './schema'

/** Cualquier base PostgreSQL con este esquema (node-postgres en la app; PGlite en las pruebas). */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>

export function createDb(url = requireDatabaseUrl()) {
  const pool = new pg.Pool({ connectionString: url, max: 10 })
  return { pool, db: drizzle(pool, { schema }) as unknown as Db }
}
