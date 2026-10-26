// Usuarios y perfiles (ADR 0017): reglas, permisos por perfil y sección, y migración de autores.
import { beforeEach, describe, expect, it } from 'vitest'

const mem = new Map<string, string>()
;(globalThis as unknown as { window: unknown }).window = {
  localStorage: { getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null), setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k) },
}

const { ALL_PERMISSIONS, canSignIn, defaultRoles, deleteProblem, filterUsers, initialsOf, looksSamePerson, normalizeUsers, rolePermissions, validateUser } = await import('../../src/features/usuarios/model')
const { accessFor, canDeleteNote, canPublishNote, editNoteProblem, withDescendants } = await import('../../src/features/usuarios/access')
const { createDemoUsers, DEMO_SESSION_USER_ID } = await import('../../src/features/usuarios/demo')
const { runUsersMigration, noteToV3 } = await import('../../src/features/usuarios/migration')
const { STORAGE_KEYS } = await import('../../src/lib/storageKeys')
const { createDemoContenidos } = await import('../../src/features/contenidos/mockData')
const { selectNotes, defaultSelection } = await import('../../src/features/contenidos/selection')
import type { CmsUser } from '../../src/features/usuarios/types'
import type { Note } from '../../src/features/contenidos/types'

const NOW = '2026-10-14T12:00:00.000Z'
const users = createDemoUsers()
const byId = (id: string) => users.find((u) => u.id === id)!
const owner = byId(DEMO_SESSION_USER_ID)
const admin = byId('usr-tomas-rivero')
const redactor = byId('usr-martin-ocampo')
const roles = defaultRoles()
const cats = [
  { id: 'cat-001', parentId: null },
  { id: 'cat-002', parentId: null },
  { id: 'cat-002-a', parentId: 'cat-002' },
  { id: 'cat-002-a-1', parentId: 'cat-002-a' },
]

describe('perfiles', () => {
  it('Propietario tiene todo siempre; los demás, lo que diga la matriz', () => {
    const custom = { ...roles, propietario: [], redactor: ['contenidos.crear' as const, 'contenidos.publicar' as const] }
    expect(rolePermissions(custom, 'propietario')).toEqual(ALL_PERMISSIONS)
    expect(rolePermissions(custom, 'redactor')).toEqual(['contenidos.crear', 'contenidos.publicar'])
    expect(roles.editor).not.toContain('banners.codigo')
    expect(roles.administrador).toEqual(ALL_PERMISSIONS)
  })
  it('normaliza datos guardados: descarta permisos desconocidos, ids repetidos y mails inválidos', () => {
    const d = normalizeUsers({ users: [{ ...owner }, { ...owner }, { id: 'u2', name: ' Ana ', email: 'no-es-mail', role: 'rey' }, { id: '<x>', name: 'Mal' }], roles: { redactor: ['contenidos.crear', 'inventado'], propietario: [] } }, NOW)!
    expect(d.users.map((u) => u.id)).toEqual([owner.id, 'u2'])
    expect(d.users[1]).toMatchObject({ name: 'Ana', email: '', role: 'colaborador', status: 'activo' })
    expect(d.roles.redactor).toEqual(['contenidos.crear'])
    expect(rolePermissions(d.roles, 'propietario')).toEqual(ALL_PERMISSIONS)
  })
})

describe('validaciones', () => {
  const edit = (u: CmsUser, patch: Partial<CmsUser>) => ({ ...u, ...patch })
  it('mail válido y único; vacío = solo firma (no puede estar invitado)', () => {
    expect(validateUser(edit(redactor, { email: 'x' }), users, owner).email).toMatch(/no es válido/)
    expect(validateUser(edit(redactor, { email: 'EDITOR@demo.example' }), users, owner).email).toMatch(/Ya hay/)
    expect(validateUser(edit(redactor, { email: '', status: 'invitado' }), users, owner).email).toMatch(/invitar/)
    expect(validateUser(edit(redactor, { email: '' }), users, owner)).toEqual({})
    expect(canSignIn(edit(redactor, { email: '' }))).toBe(false)
  })
  it('solo un propietario asigna o cambia el perfil Propietario', () => {
    expect(validateUser(edit(redactor, { role: 'propietario' }), users, admin).role).toMatch(/Solo un propietario/)
    expect(validateUser(edit(owner, { name: 'Otro nombre' }), users, admin).role).toMatch(/Solo un propietario/)
    expect(validateUser(edit(redactor, { role: 'propietario' }), users, owner)).toEqual({})
  })
  it('siempre queda un propietario activo y nadie se bloquea a sí mismo', () => {
    expect(validateUser(edit(owner, { role: 'administrador' }), users, owner).role).toMatch(/al menos un propietario/)
    expect(validateUser(edit(owner, { status: 'bloqueado' }), users, owner).status).toMatch(/a vos mismo/)
    const two = [...users, edit(redactor, { id: 'usr-otro', email: 'otro@demo.example', role: 'propietario' })]
    expect(validateUser(edit(owner, { role: 'administrador' }), two, two[two.length - 1]).role).toBeUndefined()
  })
  it('eliminar: ni a uno mismo ni al único propietario', () => {
    expect(deleteProblem(owner, users, owner)).toMatch(/propio/)
    expect(deleteProblem(owner, users, admin)).toMatch(/Solo un propietario/)
    expect(deleteProblem(redactor, users, admin)).toBeNull()
  })
  it('posibles duplicados y búsqueda', () => {
    expect(looksSamePerson('Lucía Ferraro (demo)', 'lucia ferraro')).toBe(true)
    expect(looksSamePerson('Lucía Ferraro', 'Lucía Ferraro Paz')).toBe(true)
    expect(looksSamePerson('Ana', 'Ana María')).toBe(false)
    expect(filterUsers(users, { query: 'martin' }).map((u) => u.id)).toEqual(['usr-martin-ocampo'])
    expect(filterUsers(users, { role: 'redactor', status: 'activo' }).length).toBe(2)
    expect(initialsOf('Martín Ocampo (demo)')).toBe('MO')
  })
})

describe('acceso por perfil y sección', () => {
  const note = (authorId: string, categoryId: string, status = 'borrador') => ({ authorId, categoryId, status })
  it('las secciones incluyen sus subcategorías', () => {
    expect([...withDescendants(['cat-002'], cats)].sort()).toEqual(['cat-002', 'cat-002-a', 'cat-002-a-1'])
  })
  it('redactor: solo sus notas, en sus secciones, sin publicar', () => {
    const a = accessFor(redactor, { roles }, cats)
    expect(editNoteProblem(a, note(redactor.id, 'cat-002-a-1'))).toBeNull()
    expect(editNoteProblem(a, note(admin.id, 'cat-002'))).toMatch(/solo permite editar las notas que firmás/)
    expect(editNoteProblem(a, note(redactor.id, 'cat-001'))).toMatch(/sección que no tenés/)
    expect(editNoteProblem(a, note(redactor.id, 'cat-002', 'publicada'))).toMatch(/no permite publicar/)
    expect(canPublishNote(a, note(redactor.id, 'cat-002'))).toBe(false)
    expect(canDeleteNote(a, note(redactor.id, 'cat-002'))).toBe(false)
  })
  it('editor: notas de todos; un usuario sin acceso al CMS no tiene permisos', () => {
    const a = accessFor(byId('usr-lucia-ferraro'), { roles }, cats)
    expect(editNoteProblem(a, note(admin.id, 'cat-001', 'publicada'))).toBeNull()
    expect(canDeleteNote(a, note(admin.id, 'cat-001'))).toBe(true)
    expect(accessFor(byId('usr-agencia-litoral'), { roles }, cats).permissions.size).toBe(0)
    expect(accessFor(byId('usr-sofia-lujan'), { roles }, cats).permissions.size).toBe(0)
  })
})

describe('autores = usuarios', () => {
  it('las notas de ejemplo firman con los usuarios de ejemplo', () => {
    const ids = new Set(users.map((u) => u.id))
    const notes = createDemoContenidos().notes
    expect(notes.every((n) => ids.has(n.authorId) && !('author' in n))).toBe(true)
  })
  it('la selección filtra por id y sigue aceptando el nombre guardado antes', () => {
    const base = { title: 't', status: 'publicada', date: NOW, updatedAt: NOW, categoryId: '', tagIds: [], tags: [] } as unknown as Note
    const notes = [
      { ...base, id: 'a', authorId: 'usr-1', author: 'Ana Paz' },
      { ...base, id: 'b', authorId: 'usr-2', author: 'Beto' },
    ] as Note[]
    const sel = (authors: string[], exc = false) => ({ ...defaultSelection('automatico', 10), [exc ? 'exclude' : 'include']: { authors, sections: [], tags: [] } })
    expect(selectNotes(notes, sel(['usr-2']), { now: Date.parse(NOW) + 1 }).items.map((s) => s.note.id)).toEqual(['b'])
    expect(selectNotes(notes, sel(['Ana Paz']), { now: Date.parse(NOW) + 1 }).items.map((s) => s.note.id)).toEqual(['a'])
    expect(selectNotes(notes, sel(['usr-1'], true), { now: Date.parse(NOW) + 1 }).items.map((s) => s.note.id)).toEqual(['b'])
    expect(selectNotes(notes, sel(['@contexto']), { now: Date.parse(NOW) + 1, context: { author: 'usr-1' } }).items.map((s) => s.note.id)).toEqual(['a'])
  })
})

describe('migración de autores (contenidos v2 → v3)', () => {
  let n = 0
  const makeId = (p: string) => `${p}-${++n}`
  const put = (key: string, data: unknown) => mem.set(key, JSON.stringify({ tenantId: 'tenant-demo', savedAt: NOW, data }))
  const read = (key: string) => JSON.parse(mem.get(key)!).data
  beforeEach(() => {
    mem.clear()
    n = 0
  })

  it('convierte los textos en usuarios (solo firma), respeta los de ejemplo y anota posibles duplicados', () => {
    put(STORAGE_KEYS.contenidos, {
      schemaVersion: 2,
      notes: [
        { id: 'n1', title: 'a', author: 'Lucía Ferraro (demo)' },
        { id: 'n2', title: 'b', author: '  Nueva   Autora ' },
        { id: 'n3', title: 'c', author: 'Nueva Autora' },
        { id: 'n4', title: 'd', author: 'Lucia Ferraro' },
        { id: 'n5', title: 'e', author: '' },
      ],
    })
    const r = runUsersMigration(NOW, makeId)
    expect(r.errors).toEqual([])
    expect(r).toMatchObject({ notesConverted: 5, createdUsers: 2, review: 1 })
    const notes = read(STORAGE_KEYS.contenidos)
    expect(notes.schemaVersion).toBe(3)
    expect(notes.notes.map((x: { authorId: string }) => x.authorId)).toEqual(['usr-lucia-ferraro', 'usr-1', 'usr-1', 'usr-2', ''])
    expect(notes.notes.every((x: object) => !('author' in x))).toBe(true)
    const u = read(STORAGE_KEYS.usuarios)
    expect(u.users.find((x: CmsUser) => x.id === 'usr-1')).toMatchObject({ name: 'Nueva Autora', email: '', role: 'colaborador' })
    expect(u.review[0].ids).toEqual(['usr-lucia-ferraro', 'usr-2'])
    // Copia previa en Respaldo de datos.
    expect(JSON.parse(mem.get(`${STORAGE_KEYS.contenidos}.respaldo`)!).raw).toContain('Nueva   Autora')
  })
  it('es idempotente y no hace nada con las notas de ejemplo (sin guardar)', () => {
    expect(runUsersMigration(NOW, makeId).notesConverted).toBe(0)
    expect(mem.size).toBe(0)
    put(STORAGE_KEYS.contenidos, { schemaVersion: 2, notes: [{ id: 'n1', author: 'Ana' }] })
    runUsersMigration(NOW, makeId)
    const snapshot = JSON.stringify([...mem.entries()])
    expect(runUsersMigration(NOW, makeId).notesConverted).toBe(0)
    expect(JSON.stringify([...mem.entries()])).toBe(snapshot)
  })
  it('reusa los usuarios guardados (por nombre) y conserva un authorId que ya exista', () => {
    put(STORAGE_KEYS.usuarios, { schemaVersion: 1, users: [{ ...owner }, { ...redactor, id: 'usr-x', name: 'Ana', email: 'ana@demo.example' }], roles })
    expect(noteToV3({ id: 'z', authorId: 'usr-y', author: 'Otro' }, () => 'nunca')).toEqual({ id: 'z', authorId: 'usr-y' })
    put(STORAGE_KEYS.contenidos, { schemaVersion: 2, notes: [{ id: 'n1', author: 'Ana' }] })
    const r = runUsersMigration(NOW, makeId)
    expect(r.createdUsers).toBe(0)
    expect(read(STORAGE_KEYS.contenidos).notes[0].authorId).toBe('usr-x')
    expect(read(STORAGE_KEYS.usuarios).users.length).toBe(2)
  })
})
