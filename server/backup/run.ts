// Operaciones de respaldo (ADR 0024): crear una copia (base + archivos) y restaurarla. Las usan los
// scripts `db:backup` y `db:restore`. La contraseña de la base nunca se muestra ni va en los argumentos.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import pg from 'pg'
import { MIGRATIONS_DIR, runMigrations } from '../scripts/migrate'
import { BACKUP_FORMAT, BACKUP_VERSION, backupFolderName, pgConnection, pgTool, readManifest, type BackupManifest } from './lib'

/** Ejecuta una herramienta de PostgreSQL. Si falla, el error trae su mensaje (no incluye la contraseña). */
function runTool(tool: 'pg_dump' | 'pg_restore', args: string[], env: Record<string, string>): Promise<void> {
  return new Promise((done, fail) => {
    const child = spawn(pgTool(tool), args, { env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
    let err = ''
    child.stderr.on('data', (d: Buffer) => (err += d.toString()))
    child.on('error', (e) => fail(new Error(`No se pudo ejecutar ${tool}: ${e.message}. Indicá su carpeta con la variable PG_BIN.`)))
    child.on('close', (code) => (code === 0 ? done() : fail(new Error(`${tool} terminó con error:\n${err.trim()}`))))
  })
}

async function sha256File(path: string): Promise<string> {
  return createHash('sha256').update(await readFile(path)).digest('hex')
}

async function folderStats(dir: string): Promise<{ files: number; bytes: number }> {
  if (!existsSync(dir)) return { files: 0, bytes: 0 }
  let files = 0
  let bytes = 0
  for (const e of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (!e.isFile()) continue
    files++
    bytes += (await stat(join(e.parentPath, e.name))).size
  }
  return { files, bytes }
}

/** Migraciones aplicadas en la base (0 si todavía no hay ninguna). */
async function appliedMigrations(url: string): Promise<number> {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    const r = await client.query("select count(*)::int as n from information_schema.tables where table_schema = 'drizzle' and table_name = '__drizzle_migrations'")
    if (!r.rows[0].n) return 0
    return (await client.query('select count(*)::int as n from drizzle.__drizzle_migrations')).rows[0].n as number
  } finally {
    await client.end()
  }
}

/** Migraciones que conoce este código. */
export function codeMigrations(): number {
  const journal = JSON.parse(readFileSync(join(MIGRATIONS_DIR, 'meta', '_journal.json'), 'utf8')) as { entries: unknown[] }
  return journal.entries.length
}

export interface BackupResult {
  folder: string
  manifest: BackupManifest
}

/** Copia la base (pg_dump, formato propio) y los archivos a una carpeta nueva dentro de `outDir`. */
export async function createBackup(opts: { url: string; mediaDir: string; outDir: string; reason: string; now?: Date }): Promise<BackupResult> {
  const conn = pgConnection(opts.url)
  const base = resolve(opts.outDir)
  let name = backupFolderName(opts.now ?? new Date())
  for (let i = 2; existsSync(join(base, name)); i++) name = `${backupFolderName(opts.now ?? new Date())}-${i}`
  const folder = join(base, name)
  await mkdir(folder, { recursive: true })
  try {
    const dumpFile = 'db.dump'
    await runTool('pg_dump', [...conn.args, '--format=custom', '--no-owner', '--no-privileges', '--file', join(folder, dumpFile)], conn.env)
    if (existsSync(opts.mediaDir)) await cp(opts.mediaDir, join(folder, 'media'), { recursive: true })
    const manifest: BackupManifest = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      createdAt: new Date().toISOString(),
      database: conn.database,
      migrations: await appliedMigrations(opts.url),
      dump: { file: dumpFile, bytes: (await stat(join(folder, dumpFile))).size, sha256: await sha256File(join(folder, dumpFile)) },
      media: await folderStats(join(folder, 'media')),
      reason: opts.reason,
    }
    await writeFile(join(folder, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
    return { folder, manifest }
  } catch (err) {
    // Una copia a medias no sirve y confunde: se borra.
    await rm(folder, { recursive: true, force: true })
    throw err
  }
}

/** Lee y comprueba una copia (manifiesto válido y volcado íntegro). */
export async function checkBackup(folder: string): Promise<BackupManifest> {
  const path = join(folder, 'manifest.json')
  if (!existsSync(path)) throw new Error(`No hay una copia en ${folder} (falta manifest.json).`)
  const manifest = readManifest(JSON.parse(await readFile(path, 'utf8')))
  if (!manifest) throw new Error('El manifiesto no es de una copia de este CMS o es de una versión más nueva.')
  const dump = join(folder, manifest.dump.file)
  if (!existsSync(dump)) throw new Error('Falta el volcado de la base (db.dump).')
  if ((await sha256File(dump)) !== manifest.dump.sha256) throw new Error('El volcado de la base está dañado: su huella no coincide con la del manifiesto.')
  if (manifest.migrations > codeMigrations()) throw new Error('La copia es de una versión más nueva del CMS: actualizá el código antes de restaurarla.')
  return manifest
}

/** Vacía las tablas del CMS y el registro de migraciones, para cargar la copia sin restos. */
async function emptyDatabase(url: string) {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    await client.query('begin')
    await client.query(`do $$ declare r record; begin
      for r in select tablename from pg_tables where schemaname = 'public' loop
        execute format('drop table if exists public.%I cascade', r.tablename);
      end loop;
    end $$`)
    await client.query('drop schema if exists drizzle cascade')
    await client.query('commit')
  } catch (err) {
    await client.query('rollback').catch(() => undefined)
    throw err
  } finally {
    await client.end()
  }
}

async function loadDump(url: string, folder: string, manifest: BackupManifest) {
  const conn = pgConnection(url)
  await emptyDatabase(url)
  await runTool('pg_restore', [...conn.args, '--no-owner', '--no-privileges', '--single-transaction', '--exit-on-error', join(folder, manifest.dump.file)], conn.env)
  // Una copia de una versión anterior queda al día con las migraciones que falten.
  await runMigrations(url)
}

async function replaceMedia(folder: string, mediaDir: string) {
  await rm(mediaDir, { recursive: true, force: true })
  await mkdir(mediaDir, { recursive: true })
  if (existsSync(join(folder, 'media'))) await cp(join(folder, 'media'), mediaDir, { recursive: true })
}

/**
 * Restaura una copia. Antes hace una copia de seguridad de lo actual; si la carga falla, vuelve a
 * esa copia. Devuelve la carpeta de la copia de seguridad.
 */
export async function restoreBackup(opts: { url: string; mediaDir: string; outDir: string; folder: string }): Promise<{ safety: string }> {
  const manifest = await checkBackup(opts.folder)
  const safety = await createBackup({ url: opts.url, mediaDir: opts.mediaDir, outDir: opts.outDir, reason: 'antes-de-restaurar' })
  try {
    await loadDump(opts.url, opts.folder, manifest)
  } catch (err) {
    await loadDump(opts.url, safety.folder, safety.manifest).catch(() => undefined)
    throw new Error(`${(err as Error).message}\nNo se restauró: la base quedó como estaba (copia de seguridad en ${safety.folder}).`)
  }
  await replaceMedia(opts.folder, opts.mediaDir)
  return { safety: safety.folder }
}

/** Cantidades después de restaurar (para mostrar), sin datos personales. */
export async function summary(url: string): Promise<string> {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    const n = async (table: string) => (await client.query(`select count(*)::int as n from ${table}`)).rows[0].n as number
    return `usuarios ${await n('users')}, noticias ${await n('notes')}, categorías ${await n('categories')}, archivos ${await n('media')}, documentos ${await n('documents')}`
  } finally {
    await client.end()
  }
}
