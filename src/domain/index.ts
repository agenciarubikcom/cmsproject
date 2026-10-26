// Contratos de dominio de la arquitectura multiempresa (ADR 0011, docs/architecture/auditoria-multiempresa.md).
// Reúne en un lugar los nombres del dominio y lo que cada módulo ya define, para que la futura API
// (NestJS + PostgreSQL) parta de tipos explícitos. No agrega comportamiento: los módulos siguen
// usando sus propios tipos, y estos alias apuntan a ellos.
import type { BannerPosition } from '../features/banners/types'
import type { Note, NoteDesignOverrides, NoteEmbed, NoteStatus } from '../features/contenidos/types'
import type { SiteSettings } from '../features/general/types'
import type { Category as TaxonomyCategory, Tag as TaxonomyTag } from '../features/taxonomy/types'
import type { NoteTemplate, TemplateColumn, TemplateRegion, ElementInstance } from '../features/notetemplates/types'
import type { Page, PortadaDoc, PortadaObject, Template } from '../features/portada/types'
import type { TenantRef } from '../lib/tenant'

// ---------------------------------------------------------------------------
// Medio (tenant), usuarios y roles
// ---------------------------------------------------------------------------

export type TenantStatus = 'activo' | 'suspendido' | 'baja'

/** Un medio o cliente. En el prototipo hay uno solo (DEMO_TENANT). */
export interface Tenant extends TenantRef {
  status: TenantStatus
  createdAt: string
  updatedAt: string
}

/**
 * Roles previstos. Un administrador de plataforma NO es un usuario de un medio: no tiene
 * membresía y opera sobre la plataforma. Hoy los perfiles y la sesión se simulan en el navegador (features/usuarios, ADR 0017).
 */
export type TenantRole = 'propietario' | 'administrador' | 'editor' | 'redactor' | 'colaborador'
export type PlatformRole = 'administrador-plataforma'

/** Identidad de acceso: puede pertenecer a más de un medio (a través de membresías). */
export interface User {
  id: string
  email: string
  name: string
  status: 'activo' | 'invitado' | 'bloqueado'
  createdAt: string
  updatedAt: string
}

export interface Membership {
  id: string
  tenantId: string
  userId: string
  role: TenantRole
  status: 'activa' | 'suspendida'
  createdAt: string
}

// ---------------------------------------------------------------------------
// Entidades del prototipo con su nombre de dominio
// ---------------------------------------------------------------------------

/**
 * Nota / artículo. Sección y tags son referencias por id (`categoryId`, `tagIds`; ADR 0012);
 * `section` y `tags` son nombres derivados al leer. El autor sigue siendo texto (pendiente).
 */
export type Article = Note
export type ArticleStatus = NoteStatus
export type ArticleInlineModule = NoteEmbed
/** Asignación de plantilla: `Note.templateId` + ajustes acotados de la nota. */
export interface ArticleTemplateAssignment {
  articleId: Article['id']
  templateId: NoteTemplate['id'] | undefined
  overrides: NoteDesignOverrides | undefined
}
export type ArticleTemplate = NoteTemplate
export type ArticleTemplateRegion = TemplateRegion
export type ArticleTemplateColumn = TemplateColumn
export type ArticleTemplateBlock = ElementInstance
export type FrontPageDocument = PortadaDoc
export type FrontPage = Page
export type FrontPageTemplate = Template
export type FrontPageBlock = PortadaObject
export type Banner = BannerPosition
/** Categoría (sección) con jerarquía, y etiqueta (tag). Documento `taxonomy` (ADR 0012). */
export type Category = TaxonomyCategory
export type Tag = TaxonomyTag
export type { SiteSettings }

export function articleTemplateAssignment(note: Pick<Note, 'id' | 'templateId' | 'designOverrides'>): ArticleTemplateAssignment {
  return { articleId: note.id, templateId: note.templateId, overrides: note.designOverrides }
}

// ---------------------------------------------------------------------------
// Qué pertenece a un medio
// ---------------------------------------------------------------------------

/**
 * Documentos guardados que pertenecen a un medio. Hoy cada uno es un sobre en localStorage con
 * `tenantId` (lib/localStore.ts); en PostgreSQL, cada fila de estas entidades llevará `tenantId`.
 */
export const TENANT_OWNED_DOCUMENTS = ['portada', 'contenidos', 'general', 'banners', 'noteTemplates', 'taxonomy'] as const

/**
 * Catálogos globales del sistema (no llevan `tenantId`): son código, no datos de un medio.
 * Excepción documentada en la auditoría.
 */
export const GLOBAL_CATALOGS = [
  'tipos de objeto de Portada (portada/catalog.ts)',
  'tipos de elemento de plantillas de notas (notetemplates/catalog.ts)',
  'estados editoriales (contenidos/catalog.ts)',
  'fuentes del sistema y redes predefinidas (general/defaults.ts)',
] as const
