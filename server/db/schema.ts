// Esquema de la base (ADR 0023). Cada tabla lleva `tenant_id`: toda consulta filtra por el medio de la
// sesión. Etapa 1: medios, usuarios, perfiles, revisión de duplicados, contraseñas y sesiones.
// Etapa 2: categorías, tags, notas y sus tags. Etapa 3: archivos. Etapa 4: documentos.
import { sql } from 'drizzle-orm'
import { boolean, customType, date, foreignKey, index, integer, jsonb, pgTable, primaryKey, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' })

/** Búsqueda de texto de PostgreSQL (solo se escribe con una expresión generada). */
const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' })

export const tenants = pgTable('tenants', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  createdAt: ts('created_at').notNull().defaultNow(),
})

export const users = pgTable(
  'users',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    name: text('name').notNull(),
    /** Vacío = solo firma (no entra al CMS). */
    email: text('email').notNull().default(''),
    role: text('role').notNull(),
    status: text('status').notNull(),
    categoryIds: text('category_ids').array().notNull().default(sql`'{}'::text[]`),
    bio: text('bio').notNull().default(''),
    createdAt: ts('created_at').notNull(),
    updatedAt: ts('updated_at').notNull(),
    /** Control de concurrencia optimista. */
    version: integer('version').notNull().default(1),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.id] }),
    // Un mail por medio (los “solo firma” no tienen mail).
    uniqueIndex('users_tenant_email_key').on(t.tenantId, t.email).where(sql`${t.email} <> ''`),
  ],
)

export const rolePermissions = pgTable(
  'role_permissions',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    permissions: text('permissions').array().notNull().default(sql`'{}'::text[]`),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.role] })],
)

export const userReviews = pgTable(
  'user_reviews',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    userA: text('user_a').notNull(),
    userB: text('user_b').notNull(),
    reason: text('reason').notNull(),
    createdAt: ts('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] })],
)

/** Contraseñas: solo el hash Argon2id (PHC), nunca la contraseña. */
export const credentials = pgTable(
  'credentials',
  {
    tenantId: text('tenant_id').notNull(),
    userId: text('user_id').notNull(),
    hash: text('hash').notNull(),
    /** Provisoria (la puso quien administra): hay que cambiarla al entrar. */
    mustChange: boolean('must_change').notNull().default(false),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.userId] }), foreignKey({ columns: [t.tenantId, t.userId], foreignColumns: [users.tenantId, users.id] }).onDelete('cascade')],
)

/** Sesiones: se guarda el SHA-256 del token de la cookie, nunca el token. */
export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    userId: text('user_id').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
    expiresAt: ts('expires_at').notNull(),
    lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
  },
  (t) => [foreignKey({ columns: [t.tenantId, t.userId], foreignColumns: [users.tenantId, users.id] }).onDelete('cascade'), index('sessions_user_idx').on(t.tenantId, t.userId)],
)

// --- Etapa 2: categorías, tags y contenidos (ADR 0023) ---
// Cada registro guarda el objeto completo del panel en `data` (jsonb), que es la fuente de verdad de
// su forma; las columnas repiten lo necesario para restricciones (slug único) y consultas.

/** Qué módulos ya se inicializaron en el medio (los de ejemplo se cargan una sola vez). */
export const moduleState = pgTable(
  'module_state',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    module: text('module').notNull(),
    initializedAt: ts('initialized_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.module] })],
)

export const categories = pgTable(
  'categories',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    parentId: text('parent_id'),
    active: boolean('active').notNull(),
    sortOrder: integer('sort_order').notNull(),
    data: jsonb('data').notNull(),
    updatedAt: ts('updated_at').notNull(),
    version: integer('version').notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] }), uniqueIndex('categories_tenant_slug_key').on(t.tenantId, t.slug)],
)

export const tags = pgTable(
  'tags',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    active: boolean('active').notNull(),
    data: jsonb('data').notNull(),
    updatedAt: ts('updated_at').notNull(),
    version: integer('version').notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] }), uniqueIndex('tags_tenant_slug_key').on(t.tenantId, t.slug)],
)

export const taxonomyReviews = pgTable(
  'taxonomy_reviews',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    data: jsonb('data').notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] })],
)

export const notes = pgTable(
  'notes',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    status: text('status').notNull(),
    /** Sin claves foráneas: un borrador puede no tener sección ni autor ('' ). Lo controla la API. */
    categoryId: text('category_id').notNull(),
    authorId: text('author_id').notNull(),
    date: ts('date'),
    data: jsonb('data').notNull(),
    updatedAt: ts('updated_at').notNull(),
    version: integer('version').notNull().default(1),
    /**
     * Búsqueda interna (ADR 0032): texto sin acentos y en minúsculas (`noteSearchText`, lo arma la API al
     * guardar). El título y la volanta pesan más que la bajada, el cuerpo y el SEO.
     */
    searchTitle: text('search_title').notNull().default(''),
    searchBody: text('search_body').notNull().default(''),
    searchVector: tsvector('search_vector').generatedAlwaysAs(sql`setweight(to_tsvector('spanish', search_title), 'A') || setweight(to_tsvector('spanish', search_body), 'B')`),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.id] }),
    uniqueIndex('notes_tenant_slug_key').on(t.tenantId, t.slug),
    index('notes_search_idx').using('gin', t.searchVector),
    index('notes_tenant_status_date_idx').on(t.tenantId, t.status, t.date),
    index('notes_tenant_category_idx').on(t.tenantId, t.categoryId),
  ],
)

export const noteTags = pgTable(
  'note_tags',
  {
    tenantId: text('tenant_id').notNull(),
    noteId: text('note_id').notNull(),
    tagId: text('tag_id').notNull(),
    position: integer('position').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.noteId, t.tagId] }),
    foreignKey({ columns: [t.tenantId, t.noteId], foreignColumns: [notes.tenantId, notes.id] }).onDelete('cascade'),
    index('note_tags_tag_idx').on(t.tenantId, t.tagId),
  ],
)

// --- Etapa 3: archivos (ADR 0023) ---
// El contenido va en disco (storage/media/<medio>/<id>); acá, lo que el servidor verificó del archivo
// (media_files) y los datos de la biblioteca (media, con el objeto del panel en `data`).

/** Archivo recibido y verificado por el servidor (firma, peso, huella). Inmutable. */
export const mediaFiles = pgTable(
  'media_files',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    format: text('format').notNull(),
    mime: text('mime').notNull(),
    bytes: integer('bytes').notNull(),
    sha256: text('sha256').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] })],
)

export const media = pgTable(
  'media',
  {
    tenantId: text('tenant_id').notNull(),
    id: text('id').notNull(),
    kind: text('kind').notNull(),
    format: text('format').notNull(),
    bytes: integer('bytes').notNull(),
    sha256: text('sha256').notNull(),
    data: jsonb('data').notNull(),
    updatedAt: ts('updated_at').notNull(),
    version: integer('version').notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] }), foreignKey({ columns: [t.tenantId, t.id], foreignColumns: [mediaFiles.tenantId, mediaFiles.id] }).onDelete('cascade'), index('media_tenant_sha_idx').on(t.tenantId, t.sha256)],
)

// --- Etapa 4: documentos (ADR 0023) ---
// Portada, plantillas de notas y secciones, módulos, menús, banners y General todavía cambian seguido:
// van como un documento JSON por módulo y por medio (el mismo sobre que usaba el navegador), con
// versión para no pisar cambios ajenos. Las colecciones (plantillas, módulos, menús, banners) ya pasaron
// a tablas propias (ADR 0028): acá queda de ellas solo lo que no es un ítem.
export const documents = pgTable(
  'documents',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    module: text('module').notNull(),
    data: jsonb('data').notNull(),
    savedAt: text('saved_at'),
    version: integer('version').notNull().default(1),
    updatedAt: ts('updated_at').notNull().defaultNow(),
    updatedBy: text('updated_by'),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.module] })],
)

// --- Paso a tablas de los documentos de colecciones (ADR 0028) ---
// Plantillas, módulos (y sus colocaciones), menús y posiciones de banners: una fila por ítem, con su
// versión (dos personas que editan ítems distintos no chocan) y su lugar en la lista (`position`). El
// ítem completo, tal como lo usa el panel, va en `data`; las columnas de al lado son para consultar.
// Lo que no es un ítem (plantilla predeterminada, menús por tipo de página, versión de esquema) sigue
// en `documents`, con su propia versión. General sigue entero en `documents`.
const itemColumns = () => ({
  tenantId: text('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  id: text('id').notNull(),
  position: integer('position').notNull(),
  name: text('name').notNull().default(''),
  data: jsonb('data').notNull(),
  version: integer('version').notNull().default(1),
  updatedAt: ts('updated_at').notNull().defaultNow(),
  updatedBy: text('updated_by'),
})

export const noteTemplates = pgTable(
  'note_templates',
  { ...itemColumns(), pageType: text('page_type'), active: boolean('active') },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] })],
)

export const reusableModules = pgTable(
  'reusable_modules',
  { ...itemColumns(), type: text('type'), active: boolean('active') },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] })],
)

export const modulePlacements = pgTable(
  'module_placements',
  { ...itemColumns(), moduleId: text('module_id') },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] }), index('module_placements_module_idx').on(t.tenantId, t.moduleId)],
)

export const menus = pgTable('menus', { ...itemColumns() }, (t) => [primaryKey({ columns: [t.tenantId, t.id] })])

export const bannerPositions = pgTable(
  'banner_positions',
  { ...itemColumns(), key: text('key'), enabled: boolean('enabled') },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] })],
)

// Portada (ADR 0028, segunda etapa): estructuras (templates), bloques (objects, que en el documento son un
// mapa por id) y páginas. En `documents` queda solo `schemaVersion`.
export const portadaTemplates = pgTable(
  'portada_templates',
  { ...itemColumns(), pageType: text('page_type') },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] })],
)

export const portadaObjects = pgTable(
  'portada_objects',
  { ...itemColumns(), type: text('type') },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] })],
)

export const portadaPages = pgTable(
  'portada_pages',
  { ...itemColumns(), slug: text('slug'), templateId: text('template_id'), categoryId: text('category_id') },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] }), index('portada_pages_template_idx').on(t.tenantId, t.templateId)],
)

// Enlaces de vista previa de notas sin publicar (ADR 0031). Como las sesiones: se guarda solo el SHA-256
// del token (el enlace completo lo ve solo quien lo crea). Vencen y se pueden revocar; si la nota se
// borra, se borran con ella.
export const previewLinks = pgTable(
  'preview_links',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    noteId: text('note_id').notNull(),
    createdBy: text('created_by').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
    expiresAt: ts('expires_at').notNull(),
    revokedAt: ts('revoked_at'),
  },
  (t) => [foreignKey({ columns: [t.tenantId, t.noteId], foreignColumns: [notes.tenantId, notes.id] }).onDelete('cascade'), index('preview_links_note_idx').on(t.tenantId, t.noteId)],
)

// Registro de errores (ADR 0037): de la API, del navegador (sitio y panel) y avisos del sistema (disco).
// El mismo error en la misma dirección suma `count` durante una hora en lugar de repetirse; se guardan
// 30 días. Es de toda la instalación (no de un medio).
export const errorEvents = pgTable(
  'error_events',
  {
    id: serial('id').primaryKey(),
    source: text('source').notNull(),
    message: text('message').notNull(),
    detail: text('detail').notNull().default(''),
    path: text('path').notNull().default(''),
    count: integer('count').notNull().default(1),
    firstAt: ts('first_at').notNull().defaultNow(),
    lastAt: ts('last_at').notNull().defaultNow(),
  },
  (t) => [index('error_events_last_idx').on(t.lastAt)],
)

// Métricas propias del sitio, sin cookies (ADR 0038). Solo sumas por día: nunca una fila por lector.
// `kind` es el tipo de página y `ref_id` lo que se vio (nota, categoría, página, tag o autor; '' si nada).
export const pageViews = pgTable(
  'page_views',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    day: date('day').notNull(),
    kind: text('kind').notNull(),
    refId: text('ref_id').notNull().default(''),
    /** De dónde llegó: buscadores, redes, directo, otros o interno (desde el propio sitio). */
    referrer: text('referrer').notNull(),
    /** celular, tablet o escritorio. */
    device: text('device').notNull(),
    views: integer('views').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.day, t.kind, t.refId, t.referrer, t.device] }), index('page_views_ref_idx').on(t.tenantId, t.kind, t.refId, t.day)],
)

/** Visitantes distintos por día (la suma; las huellas viven aparte y se borran a los 2 días). */
export const dailyVisitors = pgTable(
  'daily_visitors',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    day: date('day').notNull(),
    visitors: integer('visitors').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.day] })],
)

/**
 * Huella del día de cada visitante (para no contarlo dos veces ese día): un hash de su dirección y su
 * navegador con un valor secreto que cambia cada día y no se guarda. No identifica a nadie y se borra a
 * los 2 días.
 */
export const visitorHashes = pgTable(
  'visitor_hashes',
  {
    tenantId: text('tenant_id').notNull(),
    day: date('day').notNull(),
    hash: text('hash').notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.day, t.hash] })],
)
