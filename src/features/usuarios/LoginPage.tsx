// /login (ADR 0018): iniciar sesión con mail y contraseña. En el primer uso (ningún propietario con
// contraseña), configurar el acceso del propietario. ⚠️ Prototipo: la verificación es local.
import { STORAGE_MODE } from '../../lib/api'
import { LogIn, Newspaper, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Field, Select, TextInput } from '../../components/ui/Field'
import { Notice } from '../../components/ui/Notice'
import { APP_NAME } from '../../config/navigation'
import { PASSWORD_RULES, safeReturn } from './auth'
import { useAuth } from './usuariosStoreContext'

export function LoginPage() {
  const auth = useAuth()
  const [params] = useSearchParams()
  const back = safeReturn(params.get('volver'))
  if (auth.status === 'in') return <Navigate to={auth.mustChange ? '/mi-cuenta' : back} replace />
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-md bg-primary text-white">
            <Newspaper className="size-5" aria-hidden />
          </span>
          <span className="text-xl font-bold tracking-[-0.01em] text-ink">{APP_NAME}</span>
        </div>
        <div className="rounded-lg border border-line bg-surface p-6 shadow-sm">{auth.status === 'setup' ? <SetupForm back={back} /> : <LoginForm back={back} />}</div>
        <p className="mt-4 text-center text-xs leading-relaxed text-ink-secondary">
          {STORAGE_MODE === 'api' ? 'Prototipo de estudio. El acceso lo verifica la API local.' : 'Prototipo de estudio. El acceso se verifica en este navegador: no reemplaza a un servidor.'}
        </p>
      </div>
    </main>
  )
}

function LoginForm({ back }: { back: string }) {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) return setError('Completá el mail y la contraseña.')
    setBusy(true)
    const r = await login(email, password)
    setBusy(false)
    if (!r.ok) {
      setError(r.error)
      setPassword('')
      return
    }
    navigate(back, { replace: true })
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4" data-testid="login-form" noValidate>
      <div>
        <h1 className="text-lg font-semibold text-ink">Iniciar sesión</h1>
        <p className="text-label text-ink-secondary">Entrá con tu mail y tu contraseña.</p>
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-label text-danger-ink" data-testid="login-error">
          {error}
        </p>
      )}
      <Field label="Mail" htmlFor="login-email">
        <TextInput id="login-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
      </Field>
      <Field label="Contraseña" htmlFor="login-password">
        <TextInput id="login-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Button type="submit" variant="primary" className="w-full" disabled={busy} data-testid="login-submit">
        <LogIn className="size-4" aria-hidden /> {busy ? 'Verificando…' : 'Entrar'}
      </Button>
      <p className="text-xs text-ink-secondary">¿Olvidaste la contraseña? Pedile a quien administra los usuarios una provisoria (la recuperación por mail necesita un servidor).</p>
    </form>
  )
}

function SetupForm({ back }: { back: string }) {
  const { setupCandidates, setupOwner } = useAuth()
  const navigate = useNavigate()
  const [userId, setUserId] = useState(setupCandidates[0]?.id ?? '')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password !== repeat) return setError('Las contraseñas no coinciden.')
    setBusy(true)
    const r = await setupOwner(userId, password)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    navigate(back, { replace: true })
  }

  if (setupCandidates.length === 0) {
    return <Notice tone="warning">No hay ningún propietario con mail para configurar el acceso. {STORAGE_MODE === 'api' ? 'Importá los usuarios de un respaldo con `npm run db:import`.' : 'Restaurá los usuarios desde un respaldo (Respaldo de datos) o borrá los datos de este sitio en el navegador.'}</Notice>
  }
  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4" data-testid="setup-form" noValidate>
      <div>
        <h1 className="flex items-center gap-2 text-lg font-semibold text-ink">
          <ShieldCheck className="size-5 text-primary" aria-hidden /> Configurar el acceso
        </h1>
        <p className="text-label text-ink-secondary">Es el primer ingreso: elegí la contraseña del propietario. Después, desde Usuarios, le das acceso al resto del equipo.</p>
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-label text-danger-ink" data-testid="setup-error">
          {error}
        </p>
      )}
      <Field label="Propietario" htmlFor="setup-user">
        <Select id="setup-user" value={userId} onChange={(e) => setUserId(e.target.value)}>
          {setupCandidates.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} · {u.email}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Contraseña" htmlFor="setup-password" hint={`Al menos ${PASSWORD_RULES.min} caracteres, con letras y números.`}>
        <TextInput id="setup-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Field label="Repetila" htmlFor="setup-repeat">
        <TextInput id="setup-repeat" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
      </Field>
      <Button type="submit" variant="primary" className="w-full" disabled={busy} data-testid="setup-submit">
        {busy ? 'Guardando…' : 'Guardar y entrar'}
      </Button>
    </form>
  )
}
