// Configuración del servidor (ADR 0023). Lee `.env.local` (lo escribe `npm run db:setup`) y las
// variables del entorno. Nunca muestra la cadena de conexión: tiene la contraseña de la base.
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const envFile = resolve(process.cwd(), '.env.local')
if (existsSync(envFile)) process.loadEnvFile(envFile)

export const config = {
  port: Number(process.env.API_PORT ?? 3001),
  host: '127.0.0.1',
  databaseUrl: process.env.DATABASE_URL ?? '',
  /** Carpeta de los archivos de la biblioteca (etapa 3): storage/media/<medio>/<id>. */
  mediaDir: resolve(process.cwd(), process.env.MEDIA_DIR ?? 'storage/media'),
  /** Carpeta de las copias de `db:backup` (ADR 0024), para mostrar la última en Estado del sistema. */
  backupDir: resolve(process.cwd(), process.env.BACKUP_DIR ?? 'backups'),
  /** Duración de una sesión: 12 horas, como en el prototipo (ADR 0018). */
  sessionHours: 12,
  /** Sin HTTPS en local: la cookie no puede ser `Secure`. Si alguna vez se publica, va en true. */
  secureCookies: process.env.COOKIE_SECURE === 'true',
  /**
   * La cookie de sesión vale solo para el panel (`/cms-edit`, ADR 0033): nunca viaja a las páginas del
   * sitio, que comparten el dominio. Se cambia con COOKIE_PATH si el panel vive en otra dirección.
   */
  cookiePath: process.env.COOKIE_PATH ?? '/cms-edit',
  /** Orígenes desde los que se aceptan cambios (el panel con Vite y su vista previa). */
  // También el sitio (5175): el panel se puede abrir en /cms-edit del sitio, como en producción (ADR 0033).
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173,http://localhost:5175,http://127.0.0.1:5175')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
}

export function requireDatabaseUrl(): string {
  if (!config.databaseUrl) {
    throw new Error('Falta DATABASE_URL. Corré `npm run db:setup` para preparar la base local (escribe .env.local).')
  }
  return config.databaseUrl
}
