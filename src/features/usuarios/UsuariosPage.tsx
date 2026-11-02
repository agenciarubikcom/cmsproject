// /usuarios (ADR 0017): el equipo editorial. Cada usuario es también un autor que puede firmar notas.
// Crear, editar (perfil, secciones, estado), “ver como”, eliminar reasignando sus notas y revisar los
// posibles duplicados que dejó la conversión de autores de texto.
// ⚠️ Sin inicio de sesión real: no hay contraseñas ni invitaciones por mail (hace falta un servidor).
import { STORAGE_MODE } from '../../lib/api'
import { Eye, Merge, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { Button, IconButton } from '../../components/ui/Button'
import { Checkbox, control, Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { ImageInput } from '../../components/ui/ImageInput'
import { Modal } from '../../components/ui/Modal'
import { Notice } from '../../components/ui/Notice'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusLabel, type StatusTone } from '../../components/ui/StatusLabel'
import { useToast } from '../../components/ui/toastContext'
import { filterLabelClass, surfaceClass, tabClass } from '../../components/ui/uiStyles'
import { uid } from '../../lib/ids'
import { useContenidos } from '../contenidos/contenidosStoreContext'
import { categoryPath, categoryTree } from '../taxonomy/model'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import { canSignIn, deleteProblem, filterUsers, initialsOf, ROLE_ORDER, ROLES, STATUS_LABEL, USER_LIMITS, type UserErrors } from './model'
import type { CmsUser, RoleId, UserStatus } from './types'
import { PASSWORD_RULES } from './auth'
import { useAccess, useAuth, useUsuarios } from './usuariosStoreContext'

const STATUS_TONE: Record<UserStatus, StatusTone> = { activo: 'success', invitado: 'warning', bloqueado: 'danger' }

type Dialog = { type: 'edit'; user: CmsUser; isNew: boolean } | { type: 'delete'; user: CmsUser } | { type: 'merge'; ids: [string, string]; reviewId?: string } | null

/** Pestañas compartidas por Usuarios y Perfiles. */
export function UsersTabs() {
  return (
    <nav aria-label="Usuarios y perfiles" className="flex gap-6">
      <NavLink to="/usuarios" className={({ isActive }) => tabClass(isActive)}>
        Usuarios
      </NavLink>
      <NavLink to="/perfiles" className={({ isActive }) => tabClass(isActive)}>
        Perfiles y permisos
      </NavLink>
    </nav>
  )
}

export function UsuariosPage() {
  const { users, review, dismissReview } = useUsuarios()
  const access = useAccess()
  const { notes } = useContenidos()
  const { index } = useTaxonomy()
  const { hasPassword, user: me } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [role, setRole] = useState<RoleId | ''>('')
  const [status, setStatus] = useState<UserStatus | ''>('')
  const [dialog, setDialog] = useState<Dialog>(null)

  const noteCount = useMemo(() => {
    const m = new Map<string, number>()
    for (const n of notes) if (n.authorId) m.set(n.authorId, (m.get(n.authorId) ?? 0) + 1)
    return m
  }, [notes])
  const shown = filterUsers(users, { query, role, status })
  const byId = new Map(users.map((u) => [u.id, u]))

  const create = () => {
    const now = new Date().toISOString()
    setDialog({ type: 'edit', isNew: true, user: { id: uid('usr'), name: '', email: '', role: 'redactor', status: 'activo', categoryIds: [], photo: '', photoAlt: '', bio: '', createdAt: now, updatedAt: now } })
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        title="Usuarios"
        description="El equipo editorial y quienes firman las notas. El perfil define qué puede hacer cada uno; las secciones, dónde."
        actions={
          <Button variant="primary" onClick={create} data-testid="users-new">
            <Plus className="size-4" aria-hidden /> Nuevo usuario
          </Button>
        }
        tabs={<UsersTabs />}
      />
      <div className="max-w-[1200px] space-y-4 p-5 sm:p-6">
        <Notice tone="info">
          Para que alguien entre necesita mail y una contraseña provisoria (se la das acá y la cambia al entrar). {STORAGE_MODE === 'api' ? 'Las contraseñas se guardan solo como hash en la base local y la API controla los permisos.' : 'Las contraseñas se guardan solo como hash en este navegador: es un prototipo y no reemplaza a un servidor, que es quien tiene que controlar los permisos.'} Con el ojo de cada fila (“Ver como”) ves el panel con los permisos de esa persona.
        </Notice>

        {review.length > 0 && (
          <section className="rounded-lg border border-warning/40 bg-warning-soft p-4" aria-label="Posibles duplicados" data-testid="users-review">
            <h2 className="text-sm font-semibold text-warning-ink">
              {review.length} {review.length === 1 ? 'posible duplicado' : 'posibles duplicados'} para revisar
            </h2>
            <p className="mb-2 text-xs text-warning-ink">Al pasar los autores de texto a usuarios, estos nombres parecen la misma persona. No se unificaron solos.</p>
            <ul className="space-y-1.5">
              {review.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-md bg-white px-3 py-2 text-sm text-ink-2" data-testid={`users-review-${r.id}`}>
                  <span className="min-w-0 flex-1">{r.reason}</span>
                  <Button size="sm" onClick={() => setDialog({ type: 'merge', ids: r.ids, reviewId: r.id })} data-testid="users-review-merge">
                    <Merge className="size-3.5" aria-hidden /> Unificar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    data-testid="users-review-dismiss"
                    onClick={async () => {
                      if (await dismissReview(r.id)) toast.info('Marcados como personas distintas.')
                    }}
                  >
                    Son distintas
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-label="Búsqueda y filtros" className={`flex flex-wrap items-end gap-3 p-3 ${surfaceClass}`}>
          <label className="relative min-w-56 flex-[2_1_14rem]">
            <span className={filterLabelClass}>Buscar</span>
            <Search className="pointer-events-none absolute bottom-2.5 left-3 size-4 text-ink-muted" aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nombre o mail" aria-label="Buscar usuarios" className={`${control} h-9 pl-9`} data-testid="users-search" />
          </label>
          <label className="min-w-40 flex-1">
            <span className={filterLabelClass}>Perfil</span>
            <Select value={role} onChange={(e) => setRole(e.target.value as RoleId | '')} aria-label="Filtrar por perfil" data-testid="users-filter-role">
              <option value="">Todos</option>
              {ROLE_ORDER.map((r) => (
                <option key={r} value={r}>
                  {ROLES[r].label}
                </option>
              ))}
            </Select>
          </label>
          <label className="min-w-36 flex-1">
            <span className={filterLabelClass}>Estado</span>
            <Select value={status} onChange={(e) => setStatus(e.target.value as UserStatus | '')} aria-label="Filtrar por estado" data-testid="users-filter-status">
              <option value="">Todos</option>
              {(Object.keys(STATUS_LABEL) as UserStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </label>
        </section>

        <section aria-label="Usuarios" className={`overflow-hidden ${surfaceClass}`}>
          {shown.length === 0 ? (
            <p className="p-8 text-center text-sm text-ink-secondary" data-testid="users-no-results">
              Ningún usuario coincide con la búsqueda.
            </p>
          ) : (
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm" data-testid="users-table">
                <thead className="border-b border-line bg-canvas/60 text-xs text-ink-secondary">
                  <tr>
                    <th className="py-2.5 pr-3 pl-4 font-semibold">Nombre</th>
                    <th className="px-3 py-2.5 font-semibold">Perfil</th>
                    <th className="hidden px-3 py-2.5 font-semibold md:table-cell">Secciones</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Notas</th>
                    <th className="px-3 py-2.5 font-semibold">Estado</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft">
                  {shown.map((u) => {
                    const count = noteCount.get(u.id) ?? 0
                    // “Vos” es quien inició sesión (no la persona de “Ver como”).
                    const isSession = u.id === me?.id
                    return (
                      <tr key={u.id} className="hover:bg-canvas/60" data-testid={`user-row-${u.id}`}>
                        <td className="py-2.5 pr-3 pl-4">
                          <div className="flex items-center gap-3">
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary-hover" aria-hidden>
                              {initialsOf(u.name)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-ink">
                                {u.name}
                                {isSession && <span className="ml-1.5 text-xs font-medium text-ink-secondary">(vos)</span>}
                              </p>
                              <p className="truncate text-xs text-ink-secondary" data-testid="user-access">
                                {u.email || 'Solo firma (sin acceso al CMS)'}
                                {u.email && !hasPassword(u.id) && <span className="text-warning-ink"> · sin contraseña</span>}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-ink-2" data-testid="user-role">
                          {ROLES[u.role].label}
                        </td>
                        <td className="hidden max-w-56 px-3 py-2.5 text-ink-2 md:table-cell" data-testid="user-sections">
                          {u.categoryIds.length === 0 ? <span className="text-ink-secondary">Todas</span> : <span className="line-clamp-2">{u.categoryIds.map((id) => categoryPath(index, id) || '(eliminada)').join(', ')}</span>}
                        </td>
                        <td className="px-3 py-2.5 text-right text-ink-2 tabular-nums">
                          {count > 0 ? (
                            <button type="button" className="text-primary hover:underline" onClick={() => navigate(`/contenidos?autor=${encodeURIComponent(u.id)}`)} title="Ver sus notas en Contenidos">
                              {count}
                            </button>
                          ) : (
                            0
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <StatusLabel tone={STATUS_TONE[u.status]}>{STATUS_LABEL[u.status]}</StatusLabel>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex justify-end gap-1">
                            {canSignIn(u) && !isSession && (
                              <IconButton
                                label={`Ver como ${u.name}`}
                                title={`Ver el CMS con los permisos de ${u.name}`}
                                onClick={() => {
                                  access.viewAs(u.id)
                                  toast.info(`Estás viendo el CMS como ${u.name}. Para volver, usá “Volver a mi usuario” arriba.`)
                                  navigate('/')
                                }}
                                data-testid={`user-viewas-${u.id}`}
                              >
                                <Eye className="size-4" />
                              </IconButton>
                            )}
                            <IconButton label={`Editar ${u.name}`} onClick={() => setDialog({ type: 'edit', user: u, isNew: false })} data-testid={`user-edit-${u.id}`}>
                              <Pencil className="size-4" />
                            </IconButton>
                            <IconButton label={`Eliminar ${u.name}`} onClick={() => setDialog({ type: 'delete', user: u })} data-testid={`user-delete-${u.id}`}>
                              <Trash2 className="size-4" />
                            </IconButton>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {dialog?.type === 'edit' && <UserDialog key={dialog.user.id} initial={dialog.user} isNew={dialog.isNew} onClose={() => setDialog(null)} />}
      {dialog?.type === 'delete' && <DeleteUserDialog user={dialog.user} notes={noteCount.get(dialog.user.id) ?? 0} onClose={() => setDialog(null)} />}
      {dialog?.type === 'merge' && byId.has(dialog.ids[0]) && byId.has(dialog.ids[1]) && (
        <MergeUsersDialog a={byId.get(dialog.ids[0])!} b={byId.get(dialog.ids[1])!} counts={noteCount} reviewId={dialog.reviewId} onClose={() => setDialog(null)} />
      )}
    </div>
  )
}

function UserDialog({ initial, isNew, onClose }: { initial: CmsUser; isNew: boolean; onClose: () => void }) {
  const { saveUser } = useUsuarios()
  const { user: me } = useAuth()
  const { categories, index } = useTaxonomy()
  const toast = useToast()
  const [u, setU] = useState<CmsUser>(initial)
  const [errors, setErrors] = useState<UserErrors>({})
  const [busy, setBusy] = useState(false)
  const actorIsOwner = me?.role === 'propietario'
  const isSelf = initial.id === me?.id
  // Un propietario solo lo puede cambiar otro propietario.
  const lockedOwner = !actorIsOwner && initial.role === 'propietario' && !isNew
  const set = <K extends keyof CmsUser>(k: K, v: CmsUser[K]) => setU((x) => ({ ...x, [k]: v }))
  const tree = categoryTree(categories)
  const toggleCategory = (id: string) => set('categoryIds', u.categoryIds.includes(id) ? u.categoryIds.filter((c) => c !== id) : [...u.categoryIds, id])

  const save = async () => {
    setBusy(true)
    const r = await saveUser({ ...u, name: u.name.trim(), email: u.email.trim().toLowerCase(), photoAlt: (u.photoAlt ?? '').trim(), bio: u.bio.trim() })
    setBusy(false)
    if (!r.ok) {
      setErrors(r.errors)
      return
    }
    toast.success(isNew ? `Se creó “${u.name.trim()}”.` : 'Cambios guardados.')
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? 'Nuevo usuario' : `Editar ${initial.name}`}
      subtitle={isNew ? 'También aparece como autor para firmar notas.' : undefined}
      width="lg"
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void save()} disabled={busy || lockedOwner} data-testid="user-save">
            {isNew ? 'Crear usuario' : 'Guardar'}
          </Button>
        </>
      }
    >
      <fieldset disabled={lockedOwner} className="min-w-0 space-y-4" data-testid="user-form">
        {lockedOwner && <Notice tone="warning">Solo un propietario puede cambiar a otro propietario.</Notice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre" htmlFor="user-name" error={errors.name} hint="Es el que aparece en la firma de las notas.">
            <TextInput id="user-name" value={u.name} maxLength={USER_LIMITS.name} onChange={(e) => set('name', e.target.value)} aria-invalid={Boolean(errors.name)} data-autofocus />
          </Field>
          <Field label="Mail" htmlFor="user-email" error={errors.email} hint="Vacío = solo firma: aparece como autor pero no entra al CMS.">
            <TextInput id="user-email" type="email" value={u.email} maxLength={USER_LIMITS.email} onChange={(e) => set('email', e.target.value)} aria-invalid={Boolean(errors.email)} placeholder="nombre@medio.com" />
          </Field>
          <Field label="Perfil" htmlFor="user-role" error={errors.role} hint={ROLES[u.role].description}>
            <Select id="user-role" value={u.role} onChange={(e) => set('role', e.target.value as RoleId)} aria-invalid={Boolean(errors.role)}>
              {ROLE_ORDER.map((r) => (
                <option key={r} value={r} disabled={r === 'propietario' && !actorIsOwner}>
                  {ROLES[r].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Estado" htmlFor="user-status" error={errors.status} hint={u.status === 'invitado' ? 'Invitado: todavía no entró (la invitación por mail necesita un servidor).' : u.status === 'bloqueado' ? 'Bloqueado: no entra, pero sus notas siguen firmadas por él.' : undefined}>
            <Select id="user-status" value={u.status} onChange={(e) => set('status', e.target.value as UserStatus)} aria-invalid={Boolean(errors.status)}>
              {(Object.keys(STATUS_LABEL) as UserStatus[]).map((s) => (
                <option key={s} value={s} disabled={isSelf && s !== 'activo'}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <fieldset className="min-w-0" data-testid="user-sections-field">
          <legend className="mb-1.5 text-label font-semibold text-ink">Secciones</legend>
          <p className="mb-2 text-xs text-ink-secondary">Dónde puede crear y editar notas (cada sección incluye sus subcategorías). Sin ninguna marcada: todas.</p>
          {tree.length === 0 ? (
            <p className="text-xs text-ink-secondary">Todavía no hay categorías.</p>
          ) : (
            <div className="grid max-h-48 gap-1.5 overflow-y-auto rounded-md p-2 ring-1 ring-line sm:grid-cols-2">
              {tree.map(({ category }) => (
                <Checkbox key={category.id} label={`${categoryPath(index, category.id)}${category.active ? '' : ' (inactiva)'}`} checked={u.categoryIds.includes(category.id)} onChange={() => toggleCategory(category.id)} data-testid={`user-cat-${category.id}`} />
              ))}
            </div>
          )}
        </fieldset>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <ImageInput
            id="user-photo"
            label="Foto del autor"
            value={u.photo ?? ''}
            onChange={(value) => set('photo', value)}
            rules={{ formats: ['jpeg', 'png', 'webp', 'gif', 'svg'], maxBytes: 2_000_000 }}
            hint="Opcional. Se puede mostrar en la firma de las notas y en la página pública del autor."
            previewClass="size-full max-h-full object-cover"
            replaceLabel="Reemplazar foto"
          />
          <Field label="Texto alternativo de la foto" htmlFor="user-photo-alt" error={errors.photoAlt} hint="Opcional. Si lo dejás vacío, se usa el nombre del autor.">
            <TextInput id="user-photo-alt" value={u.photoAlt ?? ''} maxLength={USER_LIMITS.photoAlt} onChange={(e) => set('photoAlt', e.target.value)} aria-invalid={Boolean(errors.photoAlt)} />
          </Field>
        </div>
        <Field label="Descripción" htmlFor="user-bio" error={errors.bio} hint="Opcional. Una línea para la firma (por ejemplo, “Editora de Ciudad”).">
          <TextArea id="user-bio" rows={2} value={u.bio} maxLength={USER_LIMITS.bio} onChange={(e) => set('bio', e.target.value)} />
        </Field>
        {!isSelf && <PasswordField userId={u.id} hasEmail={Boolean(u.email.trim())} isNew={isNew} />}
        {isSelf && <p className="text-xs text-ink-secondary">Tu contraseña se cambia en Mis datos (menú de tu usuario).</p>}
      </fieldset>
    </Modal>
  )
}

/**
 * Acceso de otra persona: contraseña provisoria (la tiene que cambiar al entrar) o quitarle el acceso.
 * En un usuario nuevo se aplica al crearlo. La contraseña no se guarda ni se vuelve a mostrar.
 */
function PasswordField({ userId, hasEmail, isNew }: { userId: string; hasEmail: boolean; isNew: boolean }) {
  const { hasPassword, setTemporaryPassword } = useAuth()
  const toast = useToast()
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const has = hasPassword(userId)
  if (isNew) return <p className="text-xs text-ink-secondary">Después de crearlo, editalo para darle una contraseña provisoria.</p>
  const apply = async (pw: string) => {
    const r = await setTemporaryPassword(userId, pw)
    if (!r.ok) return setError(r.error)
    setError(null)
    setValue('')
    toast.success(pw ? 'Se asignó la contraseña provisoria: pasásela a la persona por un canal seguro.' : 'Se quitó el acceso (ya no puede iniciar sesión).')
  }
  return (
    <div className="space-y-2 rounded-md p-3 ring-1 ring-line" data-testid="user-password">
      <p className="text-label font-semibold text-ink">Acceso al CMS</p>
      <p className="text-xs text-ink-secondary" data-testid="user-password-state">
        {!hasEmail ? 'Sin mail: solo firma, no puede iniciar sesión.' : has ? 'Tiene contraseña.' : 'Sin contraseña: todavía no puede iniciar sesión.'}
      </p>
      {hasEmail && (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-48 flex-1">
              <label htmlFor="user-temp-password" className="mb-1 block text-xs font-semibold text-ink-2">
                {has ? 'Nueva contraseña provisoria' : 'Contraseña provisoria'}
              </label>
              <TextInput id="user-temp-password" type="password" autoComplete="new-password" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={Boolean(error)} />
            </div>
            <Button onClick={() => void apply(value)} disabled={!value} data-testid="user-password-set">
              Asignar
            </Button>
            {has && (
              <Button variant="ghost" onClick={() => void apply('')} data-testid="user-password-remove">
                Quitar acceso
              </Button>
            )}
          </div>
          {error ? <p className="text-xs text-danger-ink">{error}</p> : <p className="text-xs text-ink-secondary">Al menos {PASSWORD_RULES.min} caracteres, con letras y números. Al entrar, la persona tiene que cambiarla.</p>}
        </>
      )}
    </div>
  )
}

function DeleteUserDialog({ user, notes, onClose }: { user: CmsUser; notes: number; onClose: () => void }) {
  const { users, deleteUser } = useUsuarios()
  const { updateNotes } = useContenidos()
  const { user: me } = useAuth()
  const toast = useToast()
  const problem = deleteProblem(user, users, me)
  const others = users.filter((u) => u.id !== user.id && u.status !== 'bloqueado').sort((a, b) => a.name.localeCompare(b.name, 'es'))
  const [target, setTarget] = useState('')
  const [busy, setBusy] = useState(false)

  const remove = async () => {
    if (notes > 0 && !target) return
    setBusy(true)
    // Primero las notas: si algo falla, el usuario sigue existiendo y nada queda sin autor.
    if (notes > 0) {
      const changed = await updateNotes((n) => (n.authorId === user.id ? { ...n, authorId: target } : n))
      if (changed < 0) {
        setBusy(false)
        return
      }
    }
    const r = await deleteUser(user.id)
    setBusy(false)
    if (!r.ok) {
      toast.error(r.error)
      return
    }
    toast.success(notes > 0 ? `Se eliminó “${user.name}” y sus ${notes} notas pasaron a “${users.find((u) => u.id === target)?.name}”.` : `Se eliminó “${user.name}”.`)
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Eliminar ${user.name}`}
      width="sm"
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="danger" onClick={() => void remove()} disabled={busy || Boolean(problem) || (notes > 0 && !target)} data-testid="user-delete-confirm">
            Eliminar
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-ink-2" data-testid="user-delete-dialog">
        {problem ? (
          <Notice tone="warning">{problem}</Notice>
        ) : notes > 0 ? (
          <>
            <p>
              Firma <strong>{notes}</strong> {notes === 1 ? 'nota' : 'notas'}. Para que no queden sin autor, elegí quién las firma desde ahora. Si solo querés que no entre más, bloquealo en lugar de eliminarlo.
            </p>
            <Field label="Pasar sus notas a" htmlFor="user-reassign">
              <Select id="user-reassign" value={target} onChange={(e) => setTarget(e.target.value)} data-testid="user-reassign">
                <option value="">Elegí un usuario…</option>
                {others.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        ) : (
          <p>No firma ninguna nota. No se puede deshacer.</p>
        )}
      </div>
    </Modal>
  )
}

/** Unificar dos usuarios que son la misma persona: las notas del que se quita pasan al que queda. */
function MergeUsersDialog({ a, b, counts, reviewId, onClose }: { a: CmsUser; b: CmsUser; counts: Map<string, number>; reviewId?: string; onClose: () => void }) {
  const { users, deleteUser, dismissReview } = useUsuarios()
  const { updateNotes } = useContenidos()
  const { user: me } = useAuth()
  const toast = useToast()
  // Por defecto queda el que puede entrar al CMS (o el primero).
  const [keep, setKeep] = useState(canSignIn(b) && !canSignIn(a) ? b.id : a.id)
  const [busy, setBusy] = useState(false)
  const drop = keep === a.id ? b : a
  const kept = keep === a.id ? a : b
  const problem = deleteProblem(drop, users, me)

  const merge = async () => {
    setBusy(true)
    const changed = await updateNotes((n) => (n.authorId === drop.id ? { ...n, authorId: kept.id } : n))
    if (changed < 0) {
      setBusy(false)
      return
    }
    const r = await deleteUser(drop.id)
    if (r.ok && reviewId) await dismissReview(reviewId)
    setBusy(false)
    if (!r.ok) {
      toast.error(r.error)
      return
    }
    toast.success(`Se unificaron: queda “${kept.name}”${changed > 0 ? ` con ${changed} notas más` : ''}.`)
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Unificar usuarios"
      subtitle="Las notas del que se quita pasan a firmarlas el que queda."
      width="sm"
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void merge()} disabled={busy || Boolean(problem)} data-testid="users-merge-confirm">
            Unificar
          </Button>
        </>
      }
    >
      <fieldset className="space-y-2" data-testid="users-merge-dialog">
        <legend className="mb-1 text-label font-semibold text-ink">¿Cuál queda?</legend>
        {[a, b].map((u) => (
          <label key={u.id} className="flex items-start gap-2 rounded-md p-2 text-sm ring-1 ring-line has-checked:ring-2 has-checked:ring-primary">
            <input type="radio" name="merge-keep" checked={keep === u.id} onChange={() => setKeep(u.id)} className="mt-0.5 accent-primary" />
            <span>
              <span className="block font-semibold text-ink">{u.name}</span>
              <span className="block text-xs text-ink-secondary">
                {ROLES[u.role].label} · {u.email || 'solo firma'} · {counts.get(u.id) ?? 0} notas
              </span>
            </span>
          </label>
        ))}
        {problem && <Notice tone="warning">{problem}</Notice>}
      </fieldset>
    </Modal>
  )
}
