// Usuarios, perfiles, contraseñas y sesiones en PostgreSQL (ADR 0023, etapa 1). Siempre filtrado por
// medio (`tenantId`). Las reglas (normalizar, validar) son las mismas del panel: features/usuarios/model.
import { and, eq, gt, lt } from 'drizzle-orm'
import { DEMO_TENANT, type TenantRef } from '../../src/lib/tenant'
import { createDemoUsersData } from '../../src/features/usuarios/demo'
import { defaultRoles, normalizeUser, ROLE_ORDER } from '../../src/features/usuarios/model'
import type { CmsUser, PermissionId, RoleId, UserReview, UsersData } from '../../src/features/usuarios/types'
import type { Db } from '../db/client'
import { credentials, rolePermissions, sessions, tenants, userReviews, users } from '../db/schema'

type UserRow = typeof users.$inferSelect

const toUser = (r: UserRow): CmsUser => ({
  id: r.id,
  name: r.name,
  email: r.email,
  role: r.role as RoleId,
  status: r.status as CmsUser['status'],
  categoryIds: r.categoryIds,
  photo: r.photo,
  photoAlt: r.photoAlt,
  bio: r.bio,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
})

const toRow = (tenantId: string, u: CmsUser) => ({
  tenantId,
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  status: u.status,
  categoryIds: u.categoryIds,
  photo: u.photo ?? '',
  photoAlt: u.photoAlt ?? '',
  bio: u.bio,
  createdAt: new Date(u.createdAt),
  updatedAt: new Date(u.updatedAt),
})

/** Medio de la sesión. Hoy hay uno solo (el de demostración), como en el panel. */
export const defaultTenant = (): TenantRef => DEMO_TENANT

export async function ensureTenant(db: Db, tenant: TenantRef) {
  await db.insert(tenants).values({ id: tenant.id, name: tenant.name, slug: tenant.slug }).onConflictDoNothing()
}

/**
 * Datos de usuarios del medio. Si todavía no hay ninguno, se cargan los de ejemplo (como el panel sin
 * datos guardados). Los perfiles que no estén guardados toman sus permisos por defecto.
 */
export async function loadUsersData(db: Db, tenantId: string): Promise<UsersData> {
  let rows = await db.select().from(users).where(eq(users.tenantId, tenantId))
  if (rows.length === 0) {
    await replaceUsersData(db, tenantId, createDemoUsersData())
    rows = await db.select().from(users).where(eq(users.tenantId, tenantId))
  }
  const roleRows = await db.select().from(rolePermissions).where(eq(rolePermissions.tenantId, tenantId))
  const roles = defaultRoles()
  for (const r of roleRows) if (ROLE_ORDER.includes(r.role as RoleId) && r.role !== 'propietario') roles[r.role as RoleId] = r.permissions as PermissionId[]
  const reviewRows = await db.select().from(userReviews).where(eq(userReviews.tenantId, tenantId))
  const review: UserReview[] = reviewRows.map((r) => ({ id: r.id, ids: [r.userA, r.userB], reason: r.reason, createdAt: r.createdAt.toISOString() }))
  return { schemaVersion: 1, users: rows.map(toUser).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.name.localeCompare(b.name, 'es')), roles, review }
}

/** Reemplaza todos los usuarios, perfiles y revisiones del medio (carga inicial o importación). Conserva contraseñas de los que siguen. */
export async function replaceUsersData(db: Db, tenantId: string, data: UsersData) {
  const now = new Date().toISOString()
  const clean = data.users.map((u) => normalizeUser(u, now)).filter((u): u is CmsUser => u !== null)
  await db.transaction(async (tx) => {
    await tx.delete(userReviews).where(eq(userReviews.tenantId, tenantId))
    await tx.delete(rolePermissions).where(eq(rolePermissions.tenantId, tenantId))
    const keep = new Set(clean.map((u) => u.id))
    const existing = await tx.select({ id: users.id }).from(users).where(eq(users.tenantId, tenantId))
    for (const e of existing) if (!keep.has(e.id)) await tx.delete(users).where(and(eq(users.tenantId, tenantId), eq(users.id, e.id)))
    for (const u of clean) {
      const row = toRow(tenantId, u)
      await tx.insert(users).values(row).onConflictDoUpdate({ target: [users.tenantId, users.id], set: { ...row, version: 1 } })
    }
    for (const role of ROLE_ORDER) if (role !== 'propietario') await tx.insert(rolePermissions).values({ tenantId, role, permissions: data.roles[role] ?? [] })
    for (const r of data.review.filter((x) => x.ids.every((id) => keep.has(id))))
      await tx.insert(userReviews).values({ tenantId, id: r.id, userA: r.ids[0], userB: r.ids[1], reason: r.reason, createdAt: new Date(r.createdAt) })
  })
}

export async function upsertUser(db: Db, tenantId: string, u: CmsUser) {
  const row = toRow(tenantId, u)
  const { tenantId: _t, id: _i, createdAt: _c, ...changes } = row
  await db
    .insert(users)
    .values(row)
    .onConflictDoUpdate({ target: [users.tenantId, users.id], set: { ...changes, version: (await currentVersion(db, tenantId, u.id)) + 1 } })
}

async function currentVersion(db: Db, tenantId: string, id: string): Promise<number> {
  const [r] = await db.select({ v: users.version }).from(users).where(and(eq(users.tenantId, tenantId), eq(users.id, id)))
  return r?.v ?? 0
}

export async function deleteUser(db: Db, tenantId: string, id: string) {
  await db.transaction(async (tx) => {
    await tx.delete(userReviews).where(and(eq(userReviews.tenantId, tenantId), eq(userReviews.userA, id)))
    await tx.delete(userReviews).where(and(eq(userReviews.tenantId, tenantId), eq(userReviews.userB, id)))
    // Contraseña y sesiones se borran en cascada.
    await tx.delete(users).where(and(eq(users.tenantId, tenantId), eq(users.id, id)))
  })
}

export async function setRole(db: Db, tenantId: string, role: RoleId, permissions: PermissionId[]) {
  await db.insert(rolePermissions).values({ tenantId, role, permissions }).onConflictDoUpdate({ target: [rolePermissions.tenantId, rolePermissions.role], set: { permissions } })
}

export async function deleteReview(db: Db, tenantId: string, id: string) {
  await db.delete(userReviews).where(and(eq(userReviews.tenantId, tenantId), eq(userReviews.id, id)))
}

// --- Contraseñas ---

export async function credentialMap(db: Db, tenantId: string): Promise<Map<string, { hash: string; mustChange: boolean }>> {
  const rows = await db.select().from(credentials).where(eq(credentials.tenantId, tenantId))
  return new Map(rows.map((r) => [r.userId, { hash: r.hash, mustChange: r.mustChange }]))
}

export async function setCredential(db: Db, tenantId: string, userId: string, hash: string, mustChange: boolean) {
  const values = { tenantId, userId, hash, mustChange, updatedAt: new Date() }
  await db.insert(credentials).values(values).onConflictDoUpdate({ target: [credentials.tenantId, credentials.userId], set: { hash, mustChange, updatedAt: values.updatedAt } })
}

export async function deleteCredential(db: Db, tenantId: string, userId: string) {
  await db.delete(credentials).where(and(eq(credentials.tenantId, tenantId), eq(credentials.userId, userId)))
  await db.delete(sessions).where(and(eq(sessions.tenantId, tenantId), eq(sessions.userId, userId)))
}

// --- Sesiones ---

export async function createSession(db: Db, tenantId: string, userId: string, id: string, hours: number) {
  // De paso se limpian las vencidas.
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()))
  await db.insert(sessions).values({ id, tenantId, userId, expiresAt: new Date(Date.now() + hours * 3600_000) })
}

export async function findSession(db: Db, id: string) {
  const [s] = await db.select().from(sessions).where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date())))
  if (s) await db.update(sessions).set({ lastSeenAt: new Date() }).where(eq(sessions.id, id))
  return s ?? null
}

export async function deleteSession(db: Db, id: string) {
  await db.delete(sessions).where(eq(sessions.id, id))
}

/** Cierra las demás sesiones de una persona (al cambiar la contraseña). */
export async function deleteOtherSessions(db: Db, tenantId: string, userId: string, keepId: string) {
  const all = await db.select({ id: sessions.id }).from(sessions).where(and(eq(sessions.tenantId, tenantId), eq(sessions.userId, userId)))
  for (const s of all) if (s.id !== keepId) await deleteSession(db, s.id)
}
