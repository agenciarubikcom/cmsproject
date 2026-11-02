// DATOS DE DEMOSTRACIÓN: personas ficticias. Los autores de las notas de ejemplo tienen ids fijos
// (como `nota-001` o `cat-001`), así lo de ejemplo apunta siempre a lo mismo aunque un módulo esté
// guardado y otro no. Los mails usan el dominio reservado `.example` (no existen).
import { defaultRoles, USERS_SCHEMA_VERSION } from './model'
import type { CmsUser, RoleId, UsersData, UserStatus } from './types'

const DEMO_DATE = '2026-10-01T12:00:00.000Z'

/** Usuario de la sesión por defecto (el que se ve en la barra superior). */
export const DEMO_SESSION_USER_ID = 'usr-editor-demo'

interface DemoUser {
  id: string
  name: string
  email: string
  role: RoleId
  status?: UserStatus
  categoryIds?: string[]
  photo?: string
  photoAlt?: string
  bio?: string
}

const DEMO: DemoUser[] = [
  { id: DEMO_SESSION_USER_ID, name: 'Editor Demo', email: 'editor@demo.example', role: 'propietario', bio: 'Responsable del medio de demostración.' },
  { id: 'usr-tomas-rivero', name: 'Tomás Rivero (demo)', email: 'tomas.rivero@demo.example', role: 'administrador', bio: 'Cultura y espectáculos.' },
  { id: 'usr-lucia-ferraro', name: 'Lucía Ferraro (demo)', email: 'lucia.ferraro@demo.example', role: 'editor', bio: 'Editora de la sección Ciudad.' },
  { id: 'usr-martin-ocampo', name: 'Martín Ocampo (demo)', email: 'martin.ocampo@demo.example', role: 'redactor', categoryIds: ['cat-002'], bio: 'Economía y producción.' },
  { id: 'usr-ines-barrios', name: 'Inés Barrios (demo)', email: 'ines.barrios@demo.example', role: 'redactor', categoryIds: ['cat-003'], bio: 'Ciencia y ambiente.' },
  { id: 'usr-diego-saravia', name: 'Diego Saravia (demo)', email: 'diego.saravia@demo.example', role: 'colaborador', categoryIds: ['cat-005'], bio: 'Deportes.' },
  { id: 'usr-sofia-lujan', name: 'Sofía Luján (demo)', email: 'sofia.lujan@demo.example', role: 'redactor', status: 'invitado' },
  { id: 'usr-agencia-litoral', name: 'Agencia Litoral (demo)', email: '', role: 'colaborador', bio: 'Agencia de noticias ficticia: solo firma, no entra al CMS.' },
]

/** Id fijo de un autor de ejemplo por su nombre ('' si no es de ejemplo). */
export const DEMO_AUTHOR_IDS: Record<string, string> = Object.fromEntries(DEMO.map((u) => [u.name, u.id]))

export function demoAuthorId(name: string): string {
  return DEMO_AUTHOR_IDS[name] ?? ''
}

export function createDemoUsers(): CmsUser[] {
  return DEMO.map((u) => ({ categoryIds: [], status: 'activo', photo: '', photoAlt: '', bio: '', ...u, createdAt: DEMO_DATE, updatedAt: DEMO_DATE }))
}

export function createDemoUsersData(): UsersData {
  return { schemaVersion: USERS_SCHEMA_VERSION, users: createDemoUsers(), roles: defaultRoles(), review: [] }
}
