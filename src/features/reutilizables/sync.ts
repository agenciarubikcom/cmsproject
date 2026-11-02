// Sincronización de las colocaciones con los templates (ADR 0019). Función pura: recibe las anclas
// (objetos y elementos de tipo 'modulo') de lo GUARDADO y de los BORRADORES abiertos y devuelve las
// colocaciones al día. Reglas:
// - ancla guardada → la colocación queda 'ubicada' con su lugar y orden actuales;
// - ancla solo en un borrador → 'pendiente' (se conserva mientras el borrador esté abierto);
// - colocación sin ancla en ningún lado → se elimina (se quitó el módulo o el template), salvo que esa
//   fuente no se haya podido leer (`unknownKinds`);
// - ancla sin colocación (nueva o duplicada) → se crea; si es una copia, con los ajustes del original.
// Es idempotente: con los mismos datos devuelve lo mismo y `changed: false`.
import type { NoteTemplate } from '../notetemplates/types'
import { regionContainers } from '../notetemplates/model'
import type { PortadaDoc } from '../portada/types'
import type { ModulePlacement, PlacementTarget } from './types'

export interface Anchor {
  id: string
  /** Definición elegida en el ancla ('' = todavía sin elegir). */
  moduleId: string
  copyOf?: string
  target: PlacementTarget
  order: number
}

export function portadaAnchors(doc: Pick<PortadaDoc, 'templates' | 'objects'>): Anchor[] {
  const out: Anchor[] = []
  for (const t of doc.templates) {
    for (const [regionId, ids] of Object.entries(t.regions)) {
      ids.forEach((id, order) => {
        const o = doc.objects[id]
        if (o?.type === 'modulo') out.push({ id, moduleId: o.module?.moduleId ?? '', copyOf: o.module?.copyOf, target: { kind: 'portada', templateId: t.id, regionId }, order })
      })
    }
  }
  return out
}

export function noteTemplateAnchors(templates: Array<Pick<NoteTemplate, 'id' | 'regions'>>): Anchor[] {
  const out: Anchor[] = []
  for (const t of templates) {
    for (const r of t.regions) {
      for (const c of regionContainers(r)) {
        c.elements.forEach((e, order) => {
          if (e.type === 'modulo') out.push({ id: e.id, moduleId: e.config.moduleId ?? '', copyOf: e.config.copyOf, target: { kind: 'nota', templateId: t.id, regionId: r.id, columnId: c.id }, order })
        })
      }
    }
  }
  return out
}

const sameTarget = (a: PlacementTarget | null, b: PlacementTarget | null) => JSON.stringify(a) === JSON.stringify(b)

export function syncPlacements(
  placements: ModulePlacement[],
  input: { saved: Anchor[]; drafts: Anchor[]; unknownKinds?: ReadonlySet<PlacementTarget['kind']>; moduleIds: ReadonlySet<string> },
  now: string,
): { placements: ModulePlacement[]; changed: boolean } {
  const saved = new Map(input.saved.map((a) => [a.id, a]))
  const drafts = new Map(input.drafts.map((a) => [a.id, a]))
  const byId = new Map(placements.map((p) => [p.id, p]))
  let changed = false
  const out: ModulePlacement[] = []

  for (const p of placements) {
    const s = saved.get(p.id)
    const d = drafts.get(p.id)
    if (s) {
      if (p.status !== 'ubicada' || p.order !== s.order || !sameTarget(p.target, s.target)) {
        out.push({ ...p, status: 'ubicada', target: s.target, order: s.order, updatedAt: now })
        changed = true
      } else out.push(p)
    } else if (d) {
      // Solo en un borrador: queda pendiente (con el lugar del borrador como referencia).
      if (p.status !== 'pendiente' || !sameTarget(p.target, d.target) || p.order !== d.order) {
        out.push({ ...p, status: 'pendiente', target: d.target, order: d.order, updatedAt: now })
        changed = true
      } else out.push(p)
    } else if (p.target && input.unknownKinds?.has(p.target.kind)) {
      out.push(p)
    } else {
      changed = true // ya no está en ningún lado: se elimina
    }
  }

  // Anclas sin colocación: nuevas o copias.
  const seen = new Set(out.map((p) => p.id))
  for (const [a, status] of [...input.saved.map((x) => [x, 'ubicada'] as const), ...input.drafts.map((x) => [x, 'pendiente'] as const)]) {
    if (seen.has(a.id)) continue
    const source = a.copyOf ? byId.get(a.copyOf) : undefined
    const moduleId = source?.moduleId ?? a.moduleId
    if (!moduleId || !input.moduleIds.has(moduleId)) continue
    seen.add(a.id)
    out.push({ id: a.id, moduleId, target: a.target, order: a.order, status, overrides: source ? structuredClone(source.overrides) : {}, createdAt: now, updatedAt: now })
    changed = true
  }
  return { placements: changed ? out : placements, changed }
}

/** Dónde se usa cada definición (colocaciones ubicadas y pendientes). */
export function placementsByModule(placements: ModulePlacement[]): Map<string, ModulePlacement[]> {
  const m = new Map<string, ModulePlacement[]>()
  for (const p of placements) m.set(p.moduleId, [...(m.get(p.moduleId) ?? []), p])
  return m
}
