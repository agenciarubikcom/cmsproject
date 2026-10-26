// Respaldo y restauración de la base local y los archivos (ADR 0024). Funciones puras y utilidades
// compartidas por `db:backup` y `db:restore`. Nunca se muestra ni se pasa por la línea de comandos la
// contraseña de la base: va a pg_dump/pg_restore por la variable de entorno PGPASSWORD.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

export const BACKUP_FORMAT = 'redaccion-cms.backup'
export const BACKUP_VERSION = 1

export interface BackupManifest {
  format: typeof BACKUP_FORMAT
  version: number
  createdAt: string
  /** Base de la que se hizo la copia (nombre, sin credenciales). */
  database: string
  /** Última migración aplicada en ese momento (para avisar si el código es más viejo o más nuevo). */
  migrations: number
  dump: { file: string; bytes: number; sha256: string }
  media: { files: number; bytes: number }
  /** 'manual', o 'antes-de-restaurar' (copia automática de seguridad). */
  reason: string
}

/** Datos de conexión para las herramientas de PostgreSQL, sin la contraseña en los argumentos. */
export function pgConnection(url: string): { args: string[]; env: Record<string, string>; database: string } {
  const u = new URL(url)
  if (u.protocol !== 'postgres:' && u.protocol !== 'postgresql:') throw new Error('DATABASE_URL no es una dirección de PostgreSQL.')
  const database = decodeURIComponent(u.pathname.replace(/^\//, ''))
  if (!database) throw new Error('DATABASE_URL no indica la base.')
  return {
    args: ['--host', u.hostname, '--port', u.port || '5432', '--username', decodeURIComponent(u.username), '--dbname', database],
    env: { PGPASSWORD: decodeURIComponent(u.password), PGCONNECT_TIMEOUT: '10' },
    database,
  }
}

/** Nombre de carpeta ordenable por fecha: 2026-10-25_183005. */
export function backupFolderName(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

/** El manifiesto de una copia: null si no es una copia de este CMS o le falta algo. */
export function readManifest(raw: unknown): BackupManifest | null {
  const m = raw as Partial<BackupManifest> | null
  if (!m || m.format !== BACKUP_FORMAT || typeof m.version !== 'number' || m.version > BACKUP_VERSION) return null
  if (!m.dump || typeof m.dump.file !== 'string' || !/^[\w.-]+$/.test(m.dump.file) || typeof m.dump.sha256 !== 'string') return null
  if (typeof m.createdAt !== 'string' || typeof m.migrations !== 'number') return null
  return m as BackupManifest
}

/** pg_dump / pg_restore: PG_BIN, o la instalación estándar de Windows (versión más nueva), o el PATH. */
export function pgTool(name: 'pg_dump' | 'pg_restore'): string {
  const exe = process.platform === 'win32' ? `${name}.exe` : name
  if (process.env.PG_BIN) return join(process.env.PG_BIN, exe)
  if (process.platform === 'win32') {
    for (const v of [18, 17, 16, 15]) {
      const p = join('C:\\Program Files\\PostgreSQL', String(v), 'bin', exe)
      if (existsSync(p)) return p
    }
  }
  return name
}
