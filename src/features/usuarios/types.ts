// Usuarios y perfiles (ADR 0017). En el prototipo no hay inicio de sesión: la sesión se simula
// (“Ver como…”) y los permisos solo cambian lo que muestra la interfaz. El control real lo tiene que
// hacer el servidor. No se guardan contraseñas ni credenciales.

/** Permisos por módulo y acción. El catálogo con sus textos está en model.ts. */
export type PermissionId =
  | 'contenidos.crear'
  | 'contenidos.editar'
  | 'contenidos.publicar'
  | 'contenidos.eliminar'
  | 'portada.editar'
  | 'portada.estructura'
  | 'archivos.subir'
  | 'archivos.gestionar'
  | 'banners.gestionar'
  | 'banners.codigo'
  | 'disenos.gestionar'
  | 'modulos.gestionar'
  | 'modulos.codigo'
  | 'menus.gestionar'
  | 'taxonomia.gestionar'
  | 'general.gestionar'
  | 'datos.gestionar'
  | 'usuarios.gestionar'
  | 'sistema.ver'
  | 'metricas.ver'
  | 'suscripciones.gestionar'

/** Perfiles fijos (los previstos en domain/index.ts). Sus permisos se pueden ajustar, salvo Propietario. */
export type RoleId = 'propietario' | 'administrador' | 'editor' | 'redactor' | 'colaborador'

export type UserStatus = 'activo' | 'invitado' | 'bloqueado'

export interface CmsUser {
  id: string
  name: string
  /** Vacío = “solo firma”: aparece como autor pero no entra al CMS (p. ej. una agencia o un colaborador externo). */
  email: string
  role: RoleId
  status: UserStatus
  /** Secciones donde puede trabajar (ids de categoría, con sus subcategorías). Vacío = todas. */
  categoryIds: string[]
  /** Foto opcional para la firma y la página pública del autor. */
  photo?: string
  /** Texto alternativo de la foto del autor. */
  photoAlt?: string
  /** Descripción breve para la firma (opcional). */
  bio: string
  createdAt: string
  updatedAt: string
}

/** Posibles duplicados creados al pasar los autores de texto a usuarios (para revisar). */
export interface UserReview {
  id: string
  ids: [string, string]
  reason: string
  createdAt: string
}

export interface UsersData {
  schemaVersion: number
  users: CmsUser[]
  /** Permisos de cada perfil (Propietario siempre tiene todos). */
  roles: Record<RoleId, PermissionId[]>
  review: UserReview[]
}
