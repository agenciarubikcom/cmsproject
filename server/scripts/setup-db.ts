// Prepara la base local (ADR 0023): `npm run db:setup`. Se corre UNA vez, en la terminal de quien
// usa el CMS. Pide la contraseña del administrador de PostgreSQL (no se guarda ni se muestra), crea un
// usuario propio con permisos solo sobre sus bases, crea las bases y escribe .env.local.
// La contraseña del usuario propio se genera al azar y queda solo en .env.local.
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import pg from 'pg'
import { runMigrations } from './migrate'

const APP_ROLE = 'redaccion_app'
const DATABASES = ['redaccion_cms', 'redaccion_cms_test']
const ENV_FILE = resolve(process.cwd(), '.env.local')

function ask(question: string, fallback = ''): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  return new Promise((done) =>
    rl.question(`${question}${fallback ? ` [${fallback}]` : ''}: `, (a) => {
      rl.close()
      done(a.trim() || fallback)
    }),
  )
}

/** Pregunta sin mostrar lo que se escribe. */
function askHidden(question: string): Promise<string> {
  return new Promise((done) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream }
    let muted = false
    out._writeToOutput = (s: string) => {
      if (!muted) out.output.write(s)
    }
    rl.question(`${question}: `, (a) => {
      rl.close()
      process.stdout.write('\n')
      done(a)
    })
    muted = true
  })
}

function readEnv(): Map<string, string> {
  const env = new Map<string, string>()
  if (!existsSync(ENV_FILE)) return env
  for (const line of readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line)
    if (m) env.set(m[1], m[2])
  }
  return env
}

function writeEnv(env: Map<string, string>) {
  const lines = ['# Base local del CMS (ADR 0023). Generado por `npm run db:setup`. No compartir: tiene la contraseña de la base.', ...[...env].map(([k, v]) => `${k}=${v}`)]
  writeFileSync(ENV_FILE, `${lines.join('\n')}\n`, { encoding: 'utf8', mode: 0o600 })
}

const urlFor = (host: string, port: string, password: string, db: string) => `postgres://${APP_ROLE}:${encodeURIComponent(password)}@${host}:${port}/${db}`

async function main() {
  console.log('Preparar la base local del CMS (PostgreSQL).\n')
  const host = await ask('Servidor', 'localhost')
  const port = await ask('Puerto', '5432')
  const admin = await ask('Usuario administrador de PostgreSQL', 'postgres')
  const adminPassword = await askHidden(`Contraseña de “${admin}” (no se muestra ni se guarda)`)

  const client = new pg.Client({ host, port: Number(port), user: admin, password: adminPassword, database: 'postgres' })
  try {
    await client.connect()
  } catch (err) {
    console.error(`\nNo se pudo conectar como “${admin}”: ${(err as Error).message}`)
    console.error('Revisá que el servicio de PostgreSQL esté corriendo y la contraseña del administrador.')
    process.exit(1)
  }

  const env = readEnv()
  const previous = env.get('DATABASE_URL')
  const reuse = previous ? decodeURIComponent(new URL(previous).password) : ''
  const appPassword = reuse || randomBytes(24).toString('base64url')

  try {
    const role = await client.query('select 1 from pg_roles where rolname = $1', [APP_ROLE])
    const pw = client.escapeLiteral(appPassword)
    if (role.rowCount === 0) {
      await client.query(`create role ${APP_ROLE} login password ${pw} nosuperuser nocreatedb nocreaterole`)
      console.log(`Usuario “${APP_ROLE}” creado.`)
    } else if (!reuse) {
      await client.query(`alter role ${APP_ROLE} with login password ${pw}`)
      console.log(`Usuario “${APP_ROLE}” ya existía: se le asignó una contraseña nueva.`)
    } else {
      console.log(`Usuario “${APP_ROLE}” ya existía: se usa la contraseña de .env.local.`)
    }
    for (const name of DATABASES) {
      const exists = await client.query('select 1 from pg_database where datname = $1', [name])
      if (exists.rowCount === 0) {
        await client.query(`create database ${name} owner ${APP_ROLE} encoding 'UTF8' template template0`)
        console.log(`Base “${name}” creada.`)
      } else {
        console.log(`Base “${name}” ya existía.`)
      }
    }
  } finally {
    await client.end()
  }

  env.set('DATABASE_URL', urlFor(host, port, appPassword, DATABASES[0]))
  env.set('TEST_DATABASE_URL', urlFor(host, port, appPassword, DATABASES[1]))
  // El panel usa la API para lo que ya está en la base (etapa 1: usuarios e inicio de sesión).
  env.set('VITE_STORAGE', 'api')
  writeEnv(env)
  console.log('Se escribió .env.local.')

  await runMigrations(env.get('DATABASE_URL'))
  console.log('Migraciones aplicadas.\n\nListo. Iniciá todo con `npm run dev`.')
}

await main()
