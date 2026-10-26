// Claves de localStorage de cada repositorio. Centralizadas para que una migración pueda leer
// datos de otro módulo (por ejemplo, las noticias que antes vivían dentro de Portada).
// Solo `lib/localStore.ts` (y la migración de Contenidos, a través de él) accede a estas claves.
export const STORAGE_KEYS = {
  portada: 'redaccion-cms.portada.v1',
  contenidos: 'redaccion-cms.contenidos.v1',
  general: 'redaccion-cms.general.v1',
  banners: 'redaccion-cms.banners.v1',
  noteTemplates: 'redaccion-cms.note-templates.v1',
  taxonomy: 'redaccion-cms.taxonomy.v1',
  /** Metadatos de la biblioteca; los archivos en sí van en IndexedDB (lib/mediaDb, ADR 0016). */
  archivos: 'redaccion-cms.archivos.v1',
  /** Usuarios y perfiles (ADR 0017). Sin contraseñas: no hay inicio de sesión en el prototipo. */
  usuarios: 'redaccion-cms.usuarios.v1',
  /** Módulos reutilizables: definiciones y colocaciones (ADR 0019). */
  modulos: 'redaccion-cms.modulos.v1',
  /** Menús del sitio y cuál usa cada tipo de página (ADR 0022). */
  menus: 'redaccion-cms.menus.v1',
} as const

export type StorageModule = keyof typeof STORAGE_KEYS

/** Nombre de cada módulo para mostrar (respaldo de datos, avisos). */
export const STORAGE_MODULE_LABELS: Record<StorageModule, string> = {
  portada: 'Portada',
  contenidos: 'Contenidos',
  general: 'General',
  banners: 'Banners',
  noteTemplates: 'Diseño de notas y secciones',
  taxonomy: 'Categorías y tags',
  archivos: 'Archivos (datos de los archivos)',
  usuarios: 'Usuarios y perfiles',
  modulos: 'Módulos reutilizables',
  menus: 'Menús',
}

/** Copia de respaldo de lo que no se pudo leer (ver localStore.quarantine). */
export const recoveryKey = (key: string) => `${key}.respaldo`
