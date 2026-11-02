// Lectores del sitio en PostgreSQL (spec de usuarios, paywall y suscripciones, etapa 1). Siempre
// filtrado por medio (`tenantId`). Las reglas (normalizar, validar) son las compartidas:
// features/lectores/model. Acá solo se guarda y se lee: la contraseña, SOLO como hash; los tokens de
// verificación y recuperación, SOLO como su SHA-256.
import { and, eq, gt, inArray, isNull, lt, ne } from 'drizzle-orm'
import { readerStatus } from '../../src/features/lectores/model'
import type { Reader, ReaderTokenPurpose } from '../../src/features/lectores/types'
import type { Db } from '../db/client'
import { readerSessions, readers, readerTokens } from '../db/schema'

type ReaderRow = typeof readers.$inferSelect

const toReader = (r: ReaderRow): Reader => ({
  id: r.id,
  firstName: r.firstName,
  lastName: r.lastName,
  email: r.email,
  status: readerStatus(r.status),
  emailVerifiedAt: r.emailVerifiedAt?.toISOString() ?? '',
  marketingConsent: r.marketingConsent,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
  lastLoginAt: r.lastLoginAt?.toISOString() ?? '',
})

// --- Cuentas ---

/** Mails ya usados en el medio, para no repetirlos (la base además tiene el índice único). */
export async function emailsInUse(db: Db, tenantId: string): Promise<Set<string>> {
  const rows = await db.select({ email: readers.email }).from(readers).where(eq(readers.tenantId, tenantId))
  return new Set(rows.map((r) => r.email))
}

/** La cuenta y su hash de contraseña (null si la cuenta se creó solo con SSO). */
export async function findByEmail(db: Db, tenantId: string, email: string): Promise<{ reader: Reader; passwordHash: string } | null> {
  const [row] = await db.select().from(readers).where(and(eq(readers.tenantId, tenantId), eq(readers.email, email)))
  return row ? { reader: toReader(row), passwordHash: row.passwordHash ?? '' } : null
}

export async function findById(db: Db, tenantId: string, id: string): Promise<Reader | null> {
  const [row] = await db.select().from(readers).where(and(eq(readers.tenantId, tenantId), eq(readers.id, id)))
  return row ? toReader(row) : null
}

/** Varias cuentas por su id, de una sola consulta (por ejemplo, para listar suscripciones en el panel). */
export async function listByIds(db: Db, tenantId: string, ids: string[]): Promise<Reader[]> {
  if (!ids.length) return []
  const rows = await db.select().from(readers).where(and(eq(readers.tenantId, tenantId), inArray(readers.id, ids)))
  return rows.map(toReader)
}

export async function insertReader(db: Db, tenantId: string, reader: Reader, passwordHash: string): Promise<void> {
  await db.insert(readers).values({
    tenantId,
    id: reader.id,
    firstName: reader.firstName,
    lastName: reader.lastName,
    email: reader.email,
    passwordHash,
    status: reader.status,
    emailVerifiedAt: reader.emailVerifiedAt ? new Date(reader.emailVerifiedAt) : null,
    marketingConsent: reader.marketingConsent,
    createdAt: new Date(reader.createdAt),
    updatedAt: new Date(reader.updatedAt),
    lastLoginAt: reader.lastLoginAt ? new Date(reader.lastLoginAt) : null,
  })
}

export async function updateReader(db: Db, tenantId: string, reader: Reader): Promise<void> {
  await db
    .update(readers)
    .set({
      firstName: reader.firstName,
      lastName: reader.lastName,
      email: reader.email,
      status: reader.status,
      emailVerifiedAt: reader.emailVerifiedAt ? new Date(reader.emailVerifiedAt) : null,
      marketingConsent: reader.marketingConsent,
      updatedAt: new Date(reader.updatedAt),
      lastLoginAt: reader.lastLoginAt ? new Date(reader.lastLoginAt) : null,
    })
    .where(and(eq(readers.tenantId, tenantId), eq(readers.id, reader.id)))
}

/** Contraseña nueva (alta con SSO que agrega contraseña, o recuperación). */
export async function setPassword(db: Db, tenantId: string, id: string, passwordHash: string, at: string): Promise<void> {
  await db.update(readers).set({ passwordHash, updatedAt: new Date(at) }).where(and(eq(readers.tenantId, tenantId), eq(readers.id, id)))
}

export async function touchLogin(db: Db, tenantId: string, id: string, at: string): Promise<void> {
  await db.update(readers).set({ lastLoginAt: new Date(at), updatedAt: new Date(at) }).where(and(eq(readers.tenantId, tenantId), eq(readers.id, id)))
}

// --- Tokens de un solo uso (verificación de mail y recuperación) ---

/**
 * Deja un token vigente nuevo. Se borran los anteriores del mismo motivo: así, al pedir otro enlace,
 * el viejo deja de servir (un solo enlace vigente por motivo y cuenta).
 */
export async function startToken(db: Db, tenantId: string, readerId: string, purpose: ReaderTokenPurpose, id: string, hours: number): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(readerTokens).where(lt(readerTokens.expiresAt, new Date()))
    await tx.delete(readerTokens).where(and(eq(readerTokens.tenantId, tenantId), eq(readerTokens.readerId, readerId), eq(readerTokens.purpose, purpose)))
    await tx.insert(readerTokens).values({ id, tenantId, readerId, purpose, expiresAt: new Date(Date.now() + hours * 3_600_000) })
  })
}

/** Consume el token (un solo uso). Devuelve la cuenta si seguía vigente y sin usar. */
export async function consumeToken(db: Db, id: string, purpose: ReaderTokenPurpose, at: string): Promise<{ tenantId: string; readerId: string } | null> {
  const [row] = await db
    .update(readerTokens)
    .set({ usedAt: new Date(at) })
    .where(and(eq(readerTokens.id, id), eq(readerTokens.purpose, purpose), isNull(readerTokens.usedAt), gt(readerTokens.expiresAt, new Date())))
    .returning({ tenantId: readerTokens.tenantId, readerId: readerTokens.readerId })
  return row ?? null
}

export async function deleteTokens(db: Db, tenantId: string, readerId: string): Promise<void> {
  await db.delete(readerTokens).where(and(eq(readerTokens.tenantId, tenantId), eq(readerTokens.readerId, readerId)))
}

// --- Sesiones ---

export async function createSession(db: Db, tenantId: string, readerId: string, id: string, hours: number): Promise<void> {
  // De paso se limpian las vencidas.
  await db.delete(readerSessions).where(lt(readerSessions.expiresAt, new Date()))
  await db.insert(readerSessions).values({ id, tenantId, readerId, expiresAt: new Date(Date.now() + hours * 3_600_000) })
}

/** Sesión vigente (no vencida ni revocada). De paso actualiza la última actividad. */
export async function findSession(db: Db, id: string): Promise<{ id: string; tenantId: string; readerId: string } | null> {
  const [row] = await db
    .select({ id: readerSessions.id, tenantId: readerSessions.tenantId, readerId: readerSessions.readerId })
    .from(readerSessions)
    .where(and(eq(readerSessions.id, id), isNull(readerSessions.revokedAt), gt(readerSessions.expiresAt, new Date())))
  if (!row) return null
  await db.update(readerSessions).set({ lastActivityAt: new Date() }).where(eq(readerSessions.id, id))
  return row
}

export async function deleteSession(db: Db, id: string): Promise<void> {
  await db.delete(readerSessions).where(eq(readerSessions.id, id))
}

/** Cierra las demás sesiones de la cuenta (al cambiar la contraseña, §4.3). */
export async function deleteOtherSessions(db: Db, tenantId: string, readerId: string, keepId: string): Promise<void> {
  await db.delete(readerSessions).where(and(eq(readerSessions.tenantId, tenantId), eq(readerSessions.readerId, readerId), ne(readerSessions.id, keepId)))
}
