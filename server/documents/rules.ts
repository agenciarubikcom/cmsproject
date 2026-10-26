// Reglas de los documentos (ADR 0023, etapa 4): quién puede guardar cada uno. Puras. Usan las mismas
// funciones del panel para detectar cambios de código (HTML de módulos, código de banners).
import { BANNERS_SCHEMA_VERSION } from '../../src/features/banners/model'
import type { BannerPosition } from '../../src/features/banners/types'
import { SETTINGS_SCHEMA_VERSION } from '../../src/features/general/defaults'
import { MENUS_SCHEMA_VERSION } from '../../src/features/menus/model'
import { NOTE_TEMPLATES_SCHEMA_VERSION } from '../../src/features/notetemplates/model'
import { SCHEMA_VERSION } from '../../src/features/portada/mockData'
import { MODULES_SCHEMA_VERSION } from '../../src/features/reutilizables/model'
import { htmlSignature } from '../../src/features/reutilizables/grid'
import type { ModuleDefinition } from '../../src/features/reutilizables/types'
import type { PermissionId } from '../../src/features/usuarios/types'
import { stableJson } from '../../src/lib/sync'

/** Módulos que viven como documento (claves de `STORAGE_KEYS`). */
export const DOCUMENT_MODULES = ['portada', 'noteTemplates', 'modulos', 'menus', 'banners', 'general'] as const
export type DocumentModule = (typeof DOCUMENT_MODULES)[number]

export const isDocumentModule = (v: string): v is DocumentModule => (DOCUMENT_MODULES as readonly string[]).includes(v)

/** Versión de esquema más nueva que conoce cada módulo (un documento más nuevo se rechaza). Las del panel. */
export const MAX_SCHEMA: Record<DocumentModule, number> = {
  portada: SCHEMA_VERSION,
  noteTemplates: NOTE_TEMPLATES_SCHEMA_VERSION,
  modulos: MODULES_SCHEMA_VERSION,
  menus: MENUS_SCHEMA_VERSION,
  banners: BANNERS_SCHEMA_VERSION,
  general: SETTINGS_SCHEMA_VERSION,
}

type Can = (p: PermissionId) => boolean

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])

/** Firma del código publicitario de cada posición (lo que exige `banners.codigo` para cambiarlo). */
function bannerCode(positions: BannerPosition[]): Map<string, string> {
  return new Map(
    positions.map((p) => [
      p.id,
      // Ordenadas por dispositivo: la base (jsonb) devuelve las claves en otro orden que el panel.
      JSON.stringify(
        Object.entries(obj(p.variants))
          .sort(([x], [y]) => (x < y ? -1 : 1))
          .map(([device, v]) => [device, obj(v).contentType === 'codigo' ? stableJson(obj(v).code) : null]),
      ),
    ]),
  )
}

/**
 * Motivo por el que no puede guardar el documento, o null. `prev` es lo guardado (null si no había).
 * Igual que el panel: cada documento con su permiso, y el código (HTML o publicitario) con el suyo.
 */
export function documentProblem(module: DocumentModule, prev: unknown, next: unknown, can: Can): string | null {
  const d = obj(next)
  if (typeof d.schemaVersion === 'number' && d.schemaVersion > MAX_SCHEMA[module]) return 'El documento es de una versión más nueva del CMS.'
  switch (module) {
    case 'portada':
      return can('portada.editar') || can('portada.estructura') ? null : 'Tu perfil no permite cambiar Portada.'
    case 'noteTemplates':
      return can('disenos.gestionar') ? null : 'Tu perfil no permite cambiar el diseño de notas y secciones.'
    case 'menus':
      return can('menus.gestionar') ? null : 'Tu perfil no permite cambiar los menús.'
    case 'general':
      return can('general.gestionar') ? null : 'Tu perfil no permite cambiar la configuración General.'
    case 'banners': {
      if (!can('banners.gestionar')) return 'Tu perfil no permite cambiar los banners.'
      const before = bannerCode(list<BannerPosition>(obj(prev).positions))
      const after = bannerCode(list<BannerPosition>(d.positions))
      const hasCode = (sig: string) => (JSON.parse(sig) as [string, unknown][]).some(([, code]) => code !== null)
      // Una posición nueva exige el permiso si trae código; una existente, si su código cambió.
      const changed = [...after].some(([id, sig]) => (before.has(id) ? before.get(id) !== sig : hasCode(sig)))
      return changed && !can('banners.codigo') ? 'Tu perfil no permite cargar ni cambiar código publicitario.' : null
    }
    case 'modulos': {
      const before = list<ModuleDefinition>(obj(prev).modules)
      const after = list<ModuleDefinition>(d.modules)
      // Las colocaciones las sincroniza el panel solo (al editar Portada o una plantilla): con sesión alcanza.
      if (JSON.stringify(before) === JSON.stringify(after)) return null
      if (!can('modulos.gestionar')) return 'Tu perfil no permite cambiar los módulos.'
      const sig = (ms: ModuleDefinition[]) => new Map(ms.map((m) => [m.id, htmlSignature(m.grid)]))
      const was = sig(before)
      const html = [...sig(after)].some(([id, s]) => (was.get(id) ?? htmlSignature(undefined)) !== s)
      return html && !can('modulos.codigo') ? 'Tu perfil no puede cargar ni cambiar código HTML en los módulos.' : null
    }
  }
}

/**
 * Referencias de Portada que tienen que cerrar (ADR 0028): cada página con una estructura que existe,
 * cada bloque de una estructura existente y direcciones de página únicas. Con los ítems guardados por
 * separado, dos personas podrían dejarlas rotas sin pisarse (una borra un bloque, otra lo coloca); el
 * servidor rechaza solo lo que el cambio rompe (lo que ya estaba roto no bloquea a nadie).
 */
export function portadaBroken(doc: unknown): Set<string> {
  const d = obj(doc)
  const templates = list<Record<string, unknown>>(d.templates)
  const objects = obj(d.objects)
  const ids = new Set(templates.map((t) => t.id))
  const out = new Set<string>()
  const slugs = new Map<unknown, number>()
  for (const p of list<Record<string, unknown>>(d.pages)) {
    if (!ids.has(p.templateId)) out.add(`La página “${String(p.name ?? p.id)}” usa una estructura que ya no existe.`)
    slugs.set(p.slug, (slugs.get(p.slug) ?? 0) + 1)
  }
  for (const [slug, n] of slugs) if (n > 1) out.add(`Hay dos páginas con la dirección “${String(slug)}”.`)
  for (const t of templates)
    for (const objectIds of Object.values(obj(t.regions)))
      for (const id of Array.isArray(objectIds) ? objectIds : []) if (typeof id === 'string' && !(id in objects)) out.add(`Una estructura usa un bloque que ya no existe (${id}).`)
  return out
}
