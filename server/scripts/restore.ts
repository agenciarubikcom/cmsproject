// Restaurar una copia (ADR 0024): `npm run db:restore -- <carpeta-de-la-copia> [--prueba]`.
// - Con --prueba: la carga en la base de pruebas (TEST_DATABASE_URL) y en una carpeta temporal, para
//   comprobar que la copia sirve sin tocar los datos reales.
// - Sin --prueba: pide confirmación, exige la API detenida, hace antes una copia de seguridad de lo
//   actual y, si algo falla, vuelve a ella.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { checkBackup, restoreBackup, summary } from '../backup/run'
import { config, requireDatabaseUrl } from '../config'

const args = process.argv.slice(2)
const test = args.includes('--prueba')
const folder = args.find((a) => !a.startsWith('--'))
if (!folder) {
  console.error('Uso: npm run db:restore -- "<carpeta de la copia>" [--prueba]')
  process.exit(1)
}
const outDir = process.env.BACKUP_DIR ?? 'backups'

const ask = (q: string) =>
  new Promise<string>((done) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    // Sin entrada (cerrada o no interactiva) cuenta como “no”.
    rl.on('close', () => done(''))
    rl.question(q, (a) => {
      done(a.trim())
      rl.close()
    })
  })

async function apiRunning(): Promise<boolean> {
  try {
    const r = await fetch(`http://${config.host}:${config.port}/api/health`, { signal: AbortSignal.timeout(1500) })
    return r.ok
  } catch {
    return false
  }
}

try {
  const manifest = await checkBackup(resolve(folder))
  console.log(`Copia del ${new Date(manifest.createdAt).toLocaleString('es-UY')} (${manifest.reason}), base “${manifest.database}”, ${manifest.media.files} archivos. Íntegra.`)

  if (test) {
    const url = process.env.TEST_DATABASE_URL
    if (!url) throw new Error('Falta TEST_DATABASE_URL (la escribe npm run db:setup).')
    const media = mkdtempSync(join(tmpdir(), 'cms-restore-prueba-'))
    const safetyDir = mkdtempSync(join(tmpdir(), 'cms-restore-seguridad-'))
    try {
      await restoreBackup({ url, mediaDir: media, outDir: safetyDir, folder: resolve(folder) })
      console.log(`Prueba correcta: la copia se restauró en la base de pruebas (${await summary(url)}).`)
      console.log('Tus datos reales no se tocaron.')
    } finally {
      rmSync(media, { recursive: true, force: true })
      rmSync(safetyDir, { recursive: true, force: true })
    }
  } else {
    if (await apiRunning()) throw new Error('La API está corriendo: detené `npm run dev` antes de restaurar (y volvé a iniciarlo después).')
    console.log('Esto reemplaza TODOS los datos de la base y los archivos por los de la copia.')
    console.log('Antes se hace una copia de seguridad de lo actual, para poder volver atrás.')
    if ((await ask('Para continuar escribí “restaurar”: ')) !== 'restaurar') {
      console.log('Cancelado: no se cambió nada.')
      process.exit(0)
    }
    const url = requireDatabaseUrl()
    const { safety } = await restoreBackup({ url, mediaDir: config.mediaDir, outDir, folder: resolve(folder) })
    console.log(`Restaurada (${await summary(url)}).`)
    console.log(`Copia de seguridad de lo que había antes: ${safety}`)
    console.log('Iniciá de nuevo con `npm run dev` y recargá el panel (las sesiones abiertas se cierran).')
  }
} catch (err) {
  console.error(`No se pudo restaurar: ${(err as Error).message}`)
  process.exit(1)
}
