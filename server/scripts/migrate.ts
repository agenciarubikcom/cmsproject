// Aplica las migraciones de la base que falten (ADR 0023): `npm run db:migrate`.
import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import pg from 'pg'
import { requireDatabaseUrl } from '../config'

export const MIGRATIONS_DIR = fileURLToPath(new URL('../db/migrations', import.meta.url))

export async function runMigrations(url = requireDatabaseUrl()) {
  const pool = new pg.Pool({ connectionString: url, max: 1 })
  try {
    await migrate(drizzle(pool), { migrationsFolder: MIGRATIONS_DIR })
  } finally {
    await pool.end()
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await runMigrations()
  console.log('Base al día: migraciones aplicadas.')
}
