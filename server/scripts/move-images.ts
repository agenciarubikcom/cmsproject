// Pasa a la biblioteca las imágenes de las notas guardadas como data URI (ADR 0027):
// `npm run db:mover-imagenes` (con `-- --prueba` solo informa, sin cambiar nada).
// Antes de cambiar nada hace una copia de la base y los archivos (db:backup).
import { createBackup } from '../backup/run'
import { config, requireDatabaseUrl } from '../config'
import { createDb } from '../db/client'
import { moveLegacyImages } from '../media/legacy'
import { MediaFiles } from '../media/repo'
import { defaultTenant } from '../users/repo'

const dryRun = process.argv.includes('--prueba')
const kb = (n: number) => `${Math.round(n / 1024)} KB`
const { db, pool } = createDb()
try {
  const tenant = defaultTenant()
  const preview = await moveLegacyImages(db, new MediaFiles(config.mediaDir), tenant.id, { dryRun: true })
  for (const s of preview.skipped) console.log(`Se deja como está: ${s.note} (${s.field}): ${s.error}`)
  if (!preview.moved.length) {
    console.log('No hay imágenes guardadas dentro de las notas: todas están en la biblioteca.')
  } else if (dryRun) {
    for (const m of preview.moved) console.log(`Se pasaría: ${m.note} (${m.field}), ${kb(m.bytes)}`)
    console.log(`${preview.moved.length} imágenes. Para hacerlo: npm run db:mover-imagenes`)
  } else {
    const { folder } = await createBackup({ url: requireDatabaseUrl(), mediaDir: config.mediaDir, outDir: process.env.BACKUP_DIR ?? 'backups', reason: 'antes-de-mover-imagenes' })
    console.log(`Copia previa en ${folder}`)
    const done = await moveLegacyImages(db, new MediaFiles(config.mediaDir), tenant.id)
    const total = done.moved.reduce((a, m) => a + m.bytes, 0)
    console.log(`Listo: ${done.moved.length} imágenes en Archivos (${kb(total)}); las notas guardan solo la referencia.`)
  }
} catch (err) {
  console.error(`No se pudieron mover las imágenes: ${(err as Error).message}`)
  process.exitCode = 1
} finally {
  await pool.end()
}
