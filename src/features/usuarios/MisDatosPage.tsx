// /mi-cuenta (ADR 0018): los datos propios (nombre, mail, descripción) y el cambio de contraseña.
// El perfil y las secciones los asigna quien administra los usuarios.
import { KeyRound, LogOut } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Field, TextArea, TextInput } from '../../components/ui/Field'
import { Notice } from '../../components/ui/Notice'
import { PageHeader } from '../../components/ui/PageHeader'
import { useToast } from '../../components/ui/toastContext'
import { surfaceClass } from '../../components/ui/uiStyles'
import { categoryPath } from '../taxonomy/model'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import { PASSWORD_RULES } from './auth'
import { initialsOf, ROLES, USER_LIMITS, type UserErrors } from './model'
import type { CmsUser } from './types'
import { useAuth, useUsuarios } from './usuariosStoreContext'

export function MisDatosPage() {
  const { user, mustChange, logout } = useAuth()
  const navigate = useNavigate()
  if (!user) return null
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        title="Mis datos"
        description="Tus datos en el CMS y tu contraseña. El perfil y las secciones los asigna quien administra los usuarios."
        actions={
          <Button
            onClick={() => {
              logout()
              navigate('/login', { replace: true })
            }}
            data-testid="account-logout"
          >
            <LogOut className="size-4" aria-hidden /> Cerrar sesión
          </Button>
        }
      />
      <div className="max-w-3xl space-y-4 p-5 sm:p-6">
        {mustChange && (
          <div data-testid="must-change">
            <Notice tone="warning">Entraste con una contraseña provisoria. Elegí una propia para seguir usando el CMS.</Notice>
          </div>
        )}
        {!mustChange && <ProfileCard key={user.updatedAt} user={user} />}
        <PasswordCard />
      </div>
    </div>
  )
}

function ProfileCard({ user }: { user: CmsUser }) {
  const { saveUser } = useUsuarios()
  const { index } = useTaxonomy()
  const toast = useToast()
  const [name, setName] = useState(user.name)
  const [email, setEmail] = useState(user.email)
  const [bio, setBio] = useState(user.bio)
  const [errors, setErrors] = useState<UserErrors>({})
  const dirty = name !== user.name || email !== user.email || bio !== user.bio

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!email.trim()) return setErrors({ email: 'Tu mail es con lo que entrás: no puede quedar vacío.' })
    const r = await saveUser({ ...user, name, email, bio })
    if (!r.ok) return setErrors(r.errors)
    setErrors({})
    toast.success('Se guardaron tus datos.')
  }

  return (
    <form onSubmit={(e) => void save(e)} className={`space-y-4 p-5 ${surfaceClass}`} aria-label="Tus datos" data-testid="account-profile">
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary-hover" aria-hidden>
          {initialsOf(user.name)}
        </span>
        <div className="text-label text-ink-secondary">
          <p>
            Perfil <strong className="text-ink">{ROLES[user.role].label}</strong>
          </p>
          <p data-testid="account-sections">Secciones: {user.categoryIds.length ? user.categoryIds.map((id) => categoryPath(index, id) || '(eliminada)').join(', ') : 'todas'}</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre" htmlFor="account-name" error={errors.name} hint="Es el que aparece en la firma de tus notas.">
          <TextInput id="account-name" value={name} maxLength={USER_LIMITS.name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Mail" htmlFor="account-email" error={errors.email} hint="Con este mail iniciás sesión.">
          <TextInput id="account-email" type="email" autoComplete="email" value={email} maxLength={USER_LIMITS.email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
      </div>
      <Field label="Descripción" htmlFor="account-bio" error={errors.bio}>
        <TextArea id="account-bio" rows={2} value={bio} maxLength={USER_LIMITS.bio} onChange={(e) => setBio(e.target.value)} />
      </Field>
      {errors.role && <p className="text-xs text-danger-ink">{errors.role}</p>}
      <Button type="submit" variant="primary" disabled={!dirty} data-testid="account-save">
        Guardar mis datos
      </Button>
    </form>
  )
}

function PasswordCard() {
  const { changePassword, mustChange } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (next !== repeat) return setError('Las contraseñas nuevas no coinciden.')
    setBusy(true)
    const r = await changePassword(current, next)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setError(null)
    setCurrent('')
    setNext('')
    setRepeat('')
    toast.success('Se cambió tu contraseña.')
    if (mustChange) navigate('/', { replace: true })
  }

  return (
    <form onSubmit={(e) => void submit(e)} className={`space-y-4 p-5 ${surfaceClass}`} aria-label="Cambiar contraseña" data-testid="account-password" noValidate>
      <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
        <KeyRound className="size-4 text-ink-secondary" aria-hidden /> {mustChange ? 'Elegí tu contraseña' : 'Cambiar contraseña'}
      </h2>
      {error && (
        <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-label text-danger-ink" data-testid="password-error">
          {error}
        </p>
      )}
      <Field label={mustChange ? 'Contraseña provisoria' : 'Contraseña actual'} htmlFor="pw-current">
        <TextInput id="pw-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Contraseña nueva" htmlFor="pw-next" hint={`Al menos ${PASSWORD_RULES.min} caracteres, con letras y números.`}>
          <TextInput id="pw-next" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <Field label="Repetila" htmlFor="pw-repeat">
          <TextInput id="pw-repeat" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
        </Field>
      </div>
      <Button type="submit" variant="primary" disabled={busy || !current || !next} data-testid="password-save">
        {busy ? 'Guardando…' : 'Cambiar contraseña'}
      </Button>
    </form>
  )
}
