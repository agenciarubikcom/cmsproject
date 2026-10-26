// Respaldo y restauración (ADR 0024): funciones puras. La operación completa se probó con
// `npm run db:restore -- <copia> --prueba` contra la base de pruebas (ver el ADR).
import { describe, expect, it } from 'vitest'
import { backupFolderName, BACKUP_FORMAT, pgConnection, readManifest } from '../../server/backup/lib'

describe('respaldo', () => {
  it('la contraseña va solo por variable de entorno, nunca en los argumentos', () => {
    const c = pgConnection('postgres://redaccion_app:cl%40ve%2Fsecreta@localhost:5432/redaccion_cms')
    expect(c.args).toEqual(['--host', 'localhost', '--port', '5432', '--username', 'redaccion_app', '--dbname', 'redaccion_cms'])
    expect(c.args.join(' ')).not.toContain('secreta')
    expect(c.env.PGPASSWORD).toBe('cl@ve/secreta')
    expect(c.database).toBe('redaccion_cms')
    expect(() => pgConnection('mysql://x@y/z')).toThrow(/PostgreSQL/)
  })

  it('carpetas ordenables por fecha', () => {
    expect(backupFolderName(new Date(2026, 9, 5, 7, 3, 9))).toBe('2026-10-05_070309')
  })

  it('solo acepta manifiestos de este CMS, de una versión conocida y con un volcado de nombre seguro', () => {
    const ok = { format: BACKUP_FORMAT, version: 1, createdAt: '2026-10-25T00:00:00Z', database: 'x', migrations: 4, dump: { file: 'db.dump', bytes: 1, sha256: 'a' }, media: { files: 0, bytes: 0 }, reason: 'manual' }
    expect(readManifest(ok)).toEqual(ok)
    expect(readManifest({ ...ok, format: 'otro' })).toBeNull()
    expect(readManifest({ ...ok, version: 99 })).toBeNull()
    expect(readManifest({ ...ok, dump: { ...ok.dump, file: '../../fuera.dump' } })).toBeNull()
    expect(readManifest(null)).toBeNull()
  })
})
