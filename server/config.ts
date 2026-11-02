// Configuración del servidor (ADR 0023). Lee `.env.local` (lo escribe `npm run db:setup`) y las
// variables del entorno. Nunca muestra la cadena de conexión: tiene la contraseña de la base.
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const envFile = resolve(process.cwd(), '.env.local')
if (existsSync(envFile)) process.loadEnvFile(envFile)

export const config = {
  port: Number(process.env.API_PORT ?? 3001),
  host: '127.0.0.1',
  /** Nombre del medio, para mostrarlo en el proveedor de pagos (§7.3). */
  appName: process.env.APP_NAME ?? 'El Diario Demo',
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
  /** Dirección del sitio público, para los enlaces de los correos de la cuenta de lector (§4.1 y §4.3). */
  siteUrl: (process.env.SITE_URL ?? 'http://localhost:5175').replace(/\/+$/, ''),
  /** Remitente de los correos de la cuenta de lector. */
  mailFrom: process.env.MAIL_FROM ?? 'Redacción <no-responder@localhost>',
  /**
   * Cookie de la sesión de lector: distinta de la del panel (`cms_session`), porque la audiencia del
   * sitio es otro público (§4.4). Vale para todo el sitio, no solo para el panel.
   */
  readerCookie: process.env.READER_COOKIE ?? 'reader_session',
  readerCookiePath: '/',
  /** Duración de la sesión de lector: 30 días (la del panel es corta porque es de trabajo). */
  readerSessionHours: Number(process.env.READER_SESSION_HOURS ?? 720),
  /** Vencimiento del enlace de verificación de mail. */
  verifyEmailHours: Number(process.env.READER_VERIFY_HOURS ?? 24),
  /** Vencimiento del enlace de recuperación de contraseña. */
  resetPasswordHours: Number(process.env.READER_RESET_HOURS ?? 2),
  /** Orígenes desde los que se aceptan cambios (el panel con Vite y su vista previa). */
  // También el sitio (5175): el panel se puede abrir en /cms-edit del sitio, como en producción (ADR 0033).
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173,http://localhost:5175,http://127.0.0.1:5175')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  /**
   * Credenciales de PayPal (spec de usuarios, paywall y suscripciones, §7.2 y §15). Viven solo acá, en
   * el servidor. Sin `clientId` y `clientSecret` no se usa PayPal: corre el pago simulado (§7.2).
   */
  paypal: {
    environment: process.env.PAYPAL_ENVIRONMENT === 'live' ? 'live' : 'sandbox',
    clientId: process.env.PAYPAL_CLIENT_ID ?? '',
    clientSecret: process.env.PAYPAL_CLIENT_SECRET ?? '',
    /** Identificador del webhook creado en PayPal; con él se verifica la firma (§7.4). */
    webhookId: process.env.PAYPAL_WEBHOOK_ID ?? '',
  },
  /**
   * Días de gracia tras un cobro fallido (§7.5): durante ellos el lector conserva el acceso, pero el
   * acceso nunca queda indefinido.
   */
  subscriptionGraceDays: Number(process.env.SUBSCRIPTION_GRACE_DAYS ?? 3),
}

export function requireDatabaseUrl(): string {
  if (!config.databaseUrl) {
    throw new Error('Falta DATABASE_URL. Corré `npm run db:setup` para preparar la base local (escribe .env.local).')
  }
  return config.databaseUrl
}
