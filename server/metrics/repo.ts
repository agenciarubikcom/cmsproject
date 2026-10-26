// Métricas en la base (ADR 0038): sumas por día; visitantes distintos con huellas del día que se borran a
// los 2 días. Siempre por medio.
import { and, eq, gte, lt, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { dailyVisitors, pageViews, visitorHashes } from '../db/schema'
import type { DeviceKind, PageKind, ReferrerKind } from './classify'

export interface Hit {
  day: string
  kind: PageKind
  refId: string
  referrer: ReferrerKind
  device: DeviceKind
  /** Huella del día del visitante (null = no contar visitante, p. ej. sin dirección). */
  visitor: string | null
}

export async function recordHit(db: Db, tenantId: string, h: Hit) {
  await db
    .insert(pageViews)
    .values({ tenantId, day: h.day, kind: h.kind, refId: h.refId, referrer: h.referrer, device: h.device, views: 1 })
    .onConflictDoUpdate({ target: [pageViews.tenantId, pageViews.day, pageViews.kind, pageViews.refId, pageViews.referrer, pageViews.device], set: { views: sql`${pageViews.views} + 1` } })
  if (!h.visitor) return
  const added = await db.insert(visitorHashes).values({ tenantId, day: h.day, hash: h.visitor }).onConflictDoNothing().returning({ hash: visitorHashes.hash })
  if (added.length)
    await db
      .insert(dailyVisitors)
      .values({ tenantId, day: h.day, visitors: 1 })
      .onConflictDoUpdate({ target: [dailyVisitors.tenantId, dailyVisitors.day], set: { visitors: sql`${dailyVisitors.visitors} + 1` } })
}

/** Borra las huellas de más de 2 días y las sumas de más de 400 días. */
export async function purgeMetrics(db: Db, today: string) {
  const minus = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
  await db.delete(visitorHashes).where(lt(visitorHashes.day, minus(2)))
  await db.delete(pageViews).where(lt(pageViews.day, minus(400)))
  await db.delete(dailyVisitors).where(lt(dailyVisitors.day, minus(400)))
}

const rowsOf = <T>(r: unknown) => (r as { rows: T[] }).rows

export interface MetricsSummary {
  from: string
  to: string
  totals: { views: number; visitors: number; entries: number }
  byDay: { day: string; views: number; visitors: number }[]
  topNotes: { noteId: string; views: number }[]
  topSections: { categoryId: string; views: number }[]
  referrers: { referrer: ReferrerKind; views: number }[]
  devices: { device: DeviceKind; views: number }[]
  kinds: { kind: PageKind; views: number }[]
}

/** Resumen entre dos días (incluidos). Las secciones suman sus páginas y las notas que tienen hoy. */
export async function metricsSummary(db: Db, tenantId: string, from: string, to: string): Promise<MetricsSummary> {
  const inRange = and(eq(pageViews.tenantId, tenantId), gte(pageViews.day, from), sql`${pageViews.day} <= ${to}`)
  const sum = sql<number>`coalesce(sum(${pageViews.views}), 0)::int`
  const days = await db.select({ day: pageViews.day, views: sum }).from(pageViews).where(inRange).groupBy(pageViews.day)
  const visitors = await db
    .select({ day: dailyVisitors.day, visitors: dailyVisitors.visitors })
    .from(dailyVisitors)
    .where(and(eq(dailyVisitors.tenantId, tenantId), gte(dailyVisitors.day, from), sql`${dailyVisitors.day} <= ${to}`))
  const viewsBy = new Map(days.map((d) => [d.day, Number(d.views)]))
  const visitorsBy = new Map(visitors.map((d) => [d.day, d.visitors]))
  const byDay: MetricsSummary['byDay'] = []
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) {
    const day = new Date(t).toISOString().slice(0, 10)
    byDay.push({ day, views: viewsBy.get(day) ?? 0, visitors: visitorsBy.get(day) ?? 0 })
  }
  const group = async (col: 'referrer' | 'device' | 'kind') =>
    (await db.select({ key: pageViews[col], views: sum }).from(pageViews).where(inRange).groupBy(pageViews[col]).orderBy(sql`2 desc`)).map((r) => ({ key: r.key, views: Number(r.views) }))
  const topNotes = await db
    .select({ noteId: pageViews.refId, views: sum })
    .from(pageViews)
    .where(and(inRange, eq(pageViews.kind, 'nota')))
    .groupBy(pageViews.refId)
    .orderBy(sql`2 desc`)
    .limit(20)
  const sections = rowsOf<{ category_id: string; views: number }>(
    await db.execute(sql`
      select category_id, sum(views)::int as views from (
        select ref_id as category_id, views from page_views where tenant_id = ${tenantId} and day >= ${from} and day <= ${to} and kind = 'seccion'
        union all
        select n.category_id, v.views from page_views v join notes n on n.tenant_id = v.tenant_id and n.id = v.ref_id
          where v.tenant_id = ${tenantId} and v.day >= ${from} and v.day <= ${to} and v.kind = 'nota' and n.category_id <> ''
      ) x group by category_id order by 2 desc limit 20`),
  )
  const referrers = (await group('referrer')).map((r) => ({ referrer: r.key as ReferrerKind, views: r.views }))
  return {
    from,
    to,
    totals: {
      views: byDay.reduce((a, d) => a + d.views, 0),
      visitors: byDay.reduce((a, d) => a + d.visitors, 0),
      entries: referrers.filter((r) => r.referrer !== 'interno').reduce((a, r) => a + r.views, 0),
    },
    byDay,
    topNotes: topNotes.map((r) => ({ noteId: r.noteId, views: Number(r.views) })),
    topSections: sections.map((r) => ({ categoryId: r.category_id, views: Number(r.views) })),
    referrers,
    devices: (await group('device')).map((r) => ({ device: r.key as DeviceKind, views: r.views })),
    kinds: (await group('kind')).map((r) => ({ kind: r.key as PageKind, views: r.views })),
  }
}

/** Vistas de cada nota desde un día (para la lista de Contenidos). */
export async function noteViews(db: Db, tenantId: string, from: string): Promise<Record<string, number>> {
  const rows = await db
    .select({ noteId: pageViews.refId, views: sql<number>`sum(${pageViews.views})::int` })
    .from(pageViews)
    .where(and(eq(pageViews.tenantId, tenantId), eq(pageViews.kind, 'nota'), gte(pageViews.day, from)))
    .groupBy(pageViews.refId)
  return Object.fromEntries(rows.map((r) => [r.noteId, Number(r.views)]))
}
