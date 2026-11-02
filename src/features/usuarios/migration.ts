// Migración de arranque: autores de texto → usuarios (ADR 0017). Corre al abrir la app, después de la
// de Categorías y Tags (que deja las notas en la versión 2), y no hace nada si ya está todo convertido.
//
// - Cada nombre de autor distinto pasa a ser un usuario “solo firma” (sin mail: no entra al CMS hasta
//   que alguien le asigne uno). Mismo nombre (sin espacios de más) = mismo usuario; nada más se unifica solo.
// - Los nombres de los autores de ejemplo reciben sus ids fijos.
// - Nombres que parecen la misma persona (“Lucía Ferraro” / “Lucia Ferraro”) quedan como usuarios
//   separados y se anotan para revisar en Usuarios (ahí se pueden unificar).
// - Antes de reescribir las notas copia lo guardado a su respaldo (Respaldo de datos).
// Las selecciones de noticias guardadas que filtran por autor con el nombre siguen funcionando: el
// motor de selección acepta el id o el nombre (contenidos/selection.ts).
import { uid } from '../../lib/ids'
import { peekStored, quarantine, readStored, writeStored } from '../../lib/localStore'
import { STORAGE_KEYS } from '../../lib/storageKeys'
import { createDemoUsersData, DEMO_AUTHOR_IDS } from './demo'
import { looksSamePerson, normalizeUsers, USERS_SCHEMA_VERSION } from './model'
import type { CmsUser, UserReview, UsersData } from './types'

export interface UsersMigrationReport {
  /** Se reescribieron las notas (v2 → v3). */
  notesConverted: number
  createdUsers: number
  review: number
  errors: string[]
}

const BACKUP_REASON = 'Copia previa a la conversión de autores a usuarios (ADR 0017).'
type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const clean = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 80)

/** Traductor nombre → id de usuario que crea los que faltan y anota posibles duplicados. */
export function createAuthorResolver(data: UsersData, now: string, makeId: (prefix: string) => string = uid) {
  const created: CmsUser[] = []
  const review: UserReview[] = []
  const resolve = (name: string): string => {
    const n = clean(name)
    if (!n) return ''
    if (data.users.some((u) => u.id === n)) return n
    const same = data.users.find((u) => clean(u.name) === n)
    if (same) return same.id
    const demoId = DEMO_AUTHOR_IDS[n]
    const id = demoId && !data.users.some((u) => u.id === demoId) ? demoId : makeId('usr')
    const similar = data.users.find((u) => looksSamePerson(u.name, n))
    const user: CmsUser = { id, name: n, email: '', role: 'colaborador', status: 'activo', categoryIds: [], photo: '', photoAlt: '', bio: '', createdAt: now, updatedAt: now }
    data.users.push(user)
    created.push(user)
    if (similar) review.push({ id: `rev-usr-${id}`, ids: [similar.id, id], reason: `“${similar.name}” y “${n}” parecen la misma persona. No se unificaron solos: revisá si son la misma.`, createdAt: now })
    return id
  }
  return { resolve, created, review }
}

/** Nota v2 (autor como texto) → v3 (`authorId`). El resto no cambia. */
export function noteToV3(note: Raw, resolve: (name: string) => string): Raw {
  const { author, ...rest } = note
  const authorId = typeof rest.authorId === 'string' && rest.authorId ? rest.authorId : typeof author === 'string' ? resolve(author) : ''
  return { ...rest, authorId }
}

/** Nunca lanza: los errores quedan en el informe y lo no convertido se intenta en el próximo arranque. */
export function runUsersMigration(now = new Date().toISOString(), makeId: (prefix: string) => string = uid): UsersMigrationReport {
  const report: UsersMigrationReport = { notesConverted: 0, createdUsers: 0, review: 0, errors: [] }
  try {
    const notesStored = peekStored(STORAGE_KEYS.contenidos)
    if (notesStored.kind !== 'ok' || !isObj(notesStored.envelope.data) || notesStored.envelope.data.schemaVersion !== 2) return report
    const notes = Array.isArray(notesStored.envelope.data.notes) ? notesStored.envelope.data.notes : []

    const usersStored = peekStored(STORAGE_KEYS.usuarios)
    const parsed = usersStored.kind === 'ok' ? normalizeUsers(usersStored.envelope.data, now) : null
    const usersIsNew = !parsed || parsed.users.length === 0
    if (usersIsNew && usersStored.kind !== 'empty') readStored(STORAGE_KEYS.usuarios) // deja la copia de lo ilegible
    const data: UsersData = usersIsNew ? createDemoUsersData() : parsed
    const { resolve, created, review } = createAuthorResolver(data, now, makeId)
    const converted = notes.map((n) => (isObj(n) ? noteToV3(n, resolve) : n))

    // Primero los usuarios (si algo falla después, el próximo arranque reusa lo creado).
    data.review = [...data.review, ...review.filter((v) => !data.review.some((w) => w.id === v.id))]
    if (usersIsNew || created.length) {
      if (usersStored.kind === 'ok') quarantine(STORAGE_KEYS.usuarios, usersStored.raw, BACKUP_REASON)
      writeStored(STORAGE_KEYS.usuarios, { ...data, schemaVersion: USERS_SCHEMA_VERSION }, now)
    }
    quarantine(STORAGE_KEYS.contenidos, notesStored.raw, BACKUP_REASON)
    writeStored(STORAGE_KEYS.contenidos, { ...notesStored.envelope.data, schemaVersion: 3, notes: converted }, notesStored.envelope.savedAt ?? now)
    report.notesConverted = converted.length
    report.createdUsers = created.length
    report.review = review.length
  } catch (err) {
    report.errors.push(err instanceof Error ? err.message : String(err))
  }
  return report
}

let lastReport: UsersMigrationReport | null = null

export function runUsersStartupMigration(): UsersMigrationReport {
  lastReport = runUsersMigration()
  return lastReport
}

export function lastUsersMigration(): UsersMigrationReport | null {
  return lastReport
}
