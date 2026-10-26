// Generación de migraciones de la base (ADR 0023): `npm run db:generate` compara el esquema con las
// migraciones existentes y escribe una nueva en SQL. No necesita conectarse a la base.
import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'postgresql',
  schema: './server/db/schema.ts',
  out: './server/db/migrations',
})
