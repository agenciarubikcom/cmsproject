// Carga inicial desde un respaldo del panel (ADR 0023): `npm run db:import -- <archivo.json>`.
// Usa el JSON de Respaldo de datos (lo que quedó en el navegador). Importa lo que vive en la base:
// usuarios y perfiles (etapa 1), categorías, tags y noticias (etapa 2) y los documentos de Portada,
// plantillas, módulos, menús, banners y General (etapa 4). Reemplaza lo que haya en la base de esos
// módulos. Las contraseñas no viajan en el respaldo; los archivos se copian desde Archivos (etapa 3).
import { existsSync, readFileSync } from 'node:fs'
import { isStoredNote } from '../../src/features/contenidos/shape'
import { CONTENIDOS_SCHEMA_VERSION } from '../../src/features/contenidos/mockData'
import { normalizeTaxonomy } from '../../src/features/taxonomy/model'
import { normalizeUsers } from '../../src/features/usuarios/model'
import type { StoredNote } from '../../src/features/contenidos/types'
import { and, eq } from 'drizzle-orm'
import { createDb } from '../db/client'
import { documents } from '../db/schema'
import { isCollectionModule, metaOf } from '../documents/collections'
import { replaceItems } from '../documents/repo'
import { DOCUMENT_MODULES, MAX_SCHEMA, type DocumentModule } from '../documents/rules'
import { markInitialized, replaceNotes, replaceTaxonomy } from '../content/repo'
import { defaultTenant, ensureTenant, replaceUsersData } from '../users/repo'

const file = process.argv[2]
if (!file) {
  console.error('Uso: npm run db:import -- <archivo-de-respaldo.json>')
  process.exit(1)
}

if (!existsSync(file)) {
  console.error(`No se encontró el archivo: ${file}`)
  console.error('Exportalo desde Respaldo de datos › Exportar datos y pasá la ruta completa del archivo descargado (en el Explorador: Shift + clic derecho › Copiar como ruta).')
  process.exit(1)
}

const raw = JSON.parse(readFileSync(file, 'utf8')) as { format?: string; tenant?: { id?: string }; modules?: Record<string, { data?: unknown }> }
if (raw.format !== 'redaccion-cms.export') {
  console.error('No es un respaldo del CMS (falta el formato “redaccion-cms.export”).')
  process.exit(1)
}
const tenant = defaultTenant()
if (raw.tenant?.id && raw.tenant.id !== tenant.id) {
  console.error(`El respaldo es de otro medio (${raw.tenant.id}).`)
  process.exit(1)
}

const now = new Date().toISOString()
const modules = raw.modules ?? {}

// Se valida todo antes de escribir nada.
const users = modules.usuarios?.data ? normalizeUsers(modules.usuarios.data, now) : null
if (modules.usuarios?.data && (!users || users.users.length === 0)) {
  console.error('Los usuarios del respaldo no tienen un formato válido.')
  process.exit(1)
}
const taxonomy = modules.taxonomy?.data ? normalizeTaxonomy(modules.taxonomy.data, now) : null
if (modules.taxonomy?.data && !taxonomy) {
  console.error('Las categorías y tags del respaldo no tienen un formato válido.')
  process.exit(1)
}
let notes: StoredNote[] | null = null
if (modules.contenidos?.data) {
  const d = modules.contenidos.data as { schemaVersion?: unknown; notes?: unknown }
  if (d.schemaVersion !== CONTENIDOS_SCHEMA_VERSION) {
    console.error(`Las noticias del respaldo son del esquema ${String(d.schemaVersion)} (se esperaba ${CONTENIDOS_SCHEMA_VERSION}). Abrí el panel sin la API (sin VITE_STORAGE) para que se actualicen y exportá de nuevo.`)
    process.exit(1)
  }
  if (!Array.isArray(d.notes) || !d.notes.every(isStoredNote)) {
    console.error('Las noticias del respaldo no tienen un formato válido.')
    process.exit(1)
  }
  notes = d.notes
  const slugs = new Set<string>()
  const repeated = notes.find((n) => (slugs.has(n.slug) ? true : (slugs.add(n.slug), false)))
  if (repeated) {
    console.error(`Hay dos noticias con el slug “${repeated.slug}”: cambiá uno en el panel y exportá de nuevo.`)
    process.exit(1)
  }
}
// Documentos (etapa 4): el sobre del navegador, con su versión de esquema.
const docs: { module: DocumentModule; data: Record<string, unknown>; savedAt: string | null }[] = []
for (const module of DOCUMENT_MODULES) {
  const entry = modules[module] as { data?: unknown; savedAt?: unknown } | undefined
  if (!entry?.data) continue
  const data = entry.data as Record<string, unknown>
  if (typeof data !== 'object' || Array.isArray(data)) {
    console.error(`El documento “${module}” del respaldo no tiene un formato válido.`)
    process.exit(1)
  }
  if (typeof data.schemaVersion === 'number' && data.schemaVersion > MAX_SCHEMA[module]) {
    console.error(`El documento “${module}” es de una versión más nueva del CMS.`)
    process.exit(1)
  }
  docs.push({ module, data, savedAt: typeof entry.savedAt === 'string' ? entry.savedAt : null })
}

if (!users && !taxonomy && !notes && !docs.length) {
  console.log('El respaldo no tiene datos para importar.')
  process.exit(0)
}

const { db, pool } = createDb()
try {
  await ensureTenant(db, tenant)
  if (users) {
    await replaceUsersData(db, tenant.id, users)
    console.log(`Usuarios: ${users.users.length} y los permisos de los perfiles.`)
  }
  await db.transaction(async (tx) => {
    if (taxonomy) {
      await replaceTaxonomy(tx, tenant.id, taxonomy)
      await markInitialized(tx, tenant.id, 'taxonomy')
    }
    if (notes) {
      await replaceNotes(tx, tenant.id, notes)
      await markInitialized(tx, tenant.id, 'contenidos')
    }
    for (const d of docs) {
      // Plantillas, módulos, menús y banners: cada ítem a su tabla y en `documents` lo demás (ADR 0028).
      if (isCollectionModule(d.module)) await replaceItems(tx, tenant.id, d.module, d.data, null)
      const data = isCollectionModule(d.module) ? metaOf(d.module, d.data) : d.data
      const row = { tenantId: tenant.id, module: d.module, data, savedAt: d.savedAt, version: 1, updatedAt: new Date(), updatedBy: null }
      const [current] = await tx.select({ version: documents.version }).from(documents).where(and(eq(documents.tenantId, tenant.id), eq(documents.module, d.module)))
      // Si ya había, la versión sube: un panel abierto con la anterior recibe un aviso de conflicto.
      await tx.insert(documents).values({ ...row, version: (current?.version ?? 0) + 1 }).onConflictDoUpdate({ target: [documents.tenantId, documents.module], set: { ...row, version: (current?.version ?? 0) + 1 } })
    }
  })
  if (taxonomy) console.log(`Categorías: ${taxonomy.categories.length}. Tags: ${taxonomy.tags.length}.`)
  if (notes) console.log(`Noticias: ${notes.length}.`)
  if (docs.length) console.log(`Documentos: ${docs.map((d) => d.module).join(', ')}.`)
  console.log('Las contraseñas no están en el respaldo: quien no tenga una en la base configura su acceso de nuevo.')
} finally {
  await pool.end()
}
