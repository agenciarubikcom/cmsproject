// Arranque de la API local (ADR 0023): `npm run dev:api` (o `npm run dev`, junto con el panel).
import { buildApp } from './app'
import { config } from './config'
import { edgePurgeConfig, watchEdgePurge } from './cache/cloudflare'
import { createDb } from './db/client'
import { watchSystem } from './system/monitor'
import { defaultTenant } from './users/repo'

const { db, pool } = createDb()
const app = buildApp(db, { logger: true })

// Caché de Cloudflare (ADR 0029): solo si está configurada en el entorno (nunca se registra el token).
const edge = edgePurgeConfig(process.env)
const purge = edge ? watchEdgePurge({ db, tenantId: defaultTenant().id, cfg: edge, log: (m) => app.log.info(m) }) : null

// Revisión periódica del disco y limpieza del registro de errores (ADR 0037).
const watcher = watchSystem(db, config.mediaDir)

const stop = async () => {
  purge?.stop()
  watcher.stop()
  await app.close()
  await pool.end()
  process.exit(0)
}
process.on('SIGINT', () => void stop())
process.on('SIGTERM', () => void stop())

try {
  await app.listen({ port: config.port, host: config.host })
} catch (err) {
  app.log.error(err)
  await pool.end()
  process.exit(1)
}
