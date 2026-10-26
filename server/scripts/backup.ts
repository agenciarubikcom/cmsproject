// Copia de la base local y de los archivos (ADR 0024): `npm run db:backup`.
// Queda en backups/AAAA-MM-DD_HHMMSS/ (db.dump, media/ y manifest.json). La carpeta backups/ no se
// versiona: tiene datos del medio. Se puede cambiar con BACKUP_DIR.
import { createBackup } from '../backup/run'
import { config, requireDatabaseUrl } from '../config'

const outDir = process.env.BACKUP_DIR ?? 'backups'
try {
  const { folder, manifest } = await createBackup({ url: requireDatabaseUrl(), mediaDir: config.mediaDir, outDir, reason: 'manual' })
  const kb = (n: number) => `${Math.round(n / 1024)} KB`
  console.log(`Copia lista en ${folder}`)
  console.log(`Base: ${kb(manifest.dump.bytes)} (${manifest.migrations} migraciones). Archivos: ${manifest.media.files} (${kb(manifest.media.bytes)}).`)
  console.log('Para restaurarla: npm run db:restore -- "<carpeta>" (o probala sin tocar nada con --prueba).')
} catch (err) {
  console.error(`No se pudo hacer la copia: ${(err as Error).message}`)
  process.exit(1)
}
