// Pantallas de la cuenta del lector (spec de usuarios, paywall y suscripciones, §4): alta, ingreso,
// confirmación del mail, recuperación de la contraseña y Mi cuenta.
// Se dibujan con el aspecto del sitio (SiteFrame, cabecera y pie) y hablan con la API por el mismo
// origen (`/api/readers/...`): el servidor del sitio reenvía esos pedidos, así la cookie de sesión del
// lector es HttpOnly y el navegador nunca ve el token.
import { useEffect, useRef, useState, type ComponentPropsWithoutRef, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { SiteFooter } from '../features/general/site/SiteChrome'
import { useSettings } from '../features/general/settingsStoreContext'
import { READER_LIMITS, type ReaderPublic } from '../features/lectores/types'
import { SiteMenuHeader } from '../features/menus/SiteMenuHeader'
import { billingLabel, formatPrice, SUBSCRIPTION_STATUS_LABEL, TRANSACTION_STATUS_LABEL } from '../features/suscripciones/model'
import type { PaymentTransaction, SubscriptionPublic } from '../features/suscripciones/types'
import { PASSWORD_RULES } from '../features/usuarios/auth'
import { api, type ApiResult } from '../lib/api'
import { SiteFrame } from './pages'

/** Un pedido a la cuenta: si la API no responde, el mismo aviso que en el resto del sitio. */
async function ask<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    return await api<T>(method, path, body)
  } catch {
    return { ok: false, status: 0, error: 'No pudimos conectarnos. Probá de nuevo en un momento.' }
  }
}

const LINK = 'font-semibold text-site-link hover:underline'

/** Marco de las pantallas de la cuenta: el aspecto del sitio, con el contenido en una columna angosta. */
function CuentaFrame({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  const { saved: settings } = useSettings()
  return (
    <SiteFrame>
      <SiteMenuHeader pageType="pagina" settings={settings} />
      <main className="py-8" style={{ paddingInline: 'var(--site-margin)' }} data-testid="site-cuenta">
        <header className="mb-6 max-w-prose border-b-2 border-site-text pb-4">
          <p className="font-site-meta text-xs font-bold tracking-wider text-site-accent uppercase">Tu cuenta</p>
          <h1 className="font-site-heading text-3xl font-bold text-site-text">{title}</h1>
          {intro && <p className="mt-2 font-site-summary text-site-text-secondary">{intro}</p>}
        </header>
        <div className="max-w-md">{children}</div>
      </main>
      <SiteFooter settings={settings} />
    </SiteFrame>
  )
}

function Field({ id, text, error, type = 'text', ...rest }: { id: string; text: string; error?: string; type?: 'text' | 'email' | 'password' } & Omit<ComponentPropsWithoutRef<'input'>, 'id' | 'type'>) {
  return (
    <div className="mt-4">
      <label htmlFor={id} className="block font-site-meta text-sm font-semibold text-site-text">
        {text}
      </label>
      <input id={id} name={id} type={type} className="mt-1 w-full rounded border border-site-border bg-site-bg px-3 py-2 font-site-body text-site-text" {...rest} />
      {error && (
        <p className="mt-1 font-site-meta text-xs text-site-error" data-testid={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  )
}

function Check({ id, text, error }: { id: string; text: string; error?: string }) {
  return (
    <div className="mt-3">
      <label htmlFor={id} className="flex items-start gap-2 font-site-summary text-sm text-site-text">
        <input id={id} name={id} type="checkbox" className="mt-0.5 size-4 shrink-0 accent-site-primary" />
        <span>{text}</span>
      </label>
      {error && (
        <p className="mt-1 font-site-meta text-xs text-site-error" data-testid={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  )
}

function Submit({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button type="submit" disabled={busy} className="mt-6 cursor-pointer rounded bg-site-primary px-4 py-2 font-site-meta text-sm font-semibold text-site-bg disabled:opacity-60">
      {busy ? 'Un momento…' : children}
    </button>
  )
}

function Bad({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mt-4 rounded border border-site-error px-3 py-2 font-site-summary text-sm text-site-error" data-testid="cuenta-alert">
      {children}
    </p>
  )
}

function Ok({ children }: { children: ReactNode }) {
  return (
    <p className="mt-4 rounded border border-site-border px-3 py-2 font-site-summary text-sm text-site-text-secondary" data-testid="cuenta-note">
      {children}
    </p>
  )
}

/** Alta (§4.1): crea la cuenta y manda el enlace de confirmación. */
export function RegisterView() {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [alert, setAlert] = useState('')
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    const email = String(f.get('email') ?? '').trim()
    setBusy(true)
    setErrors({})
    setAlert('')
    const r = await ask<{ ok: true }>('POST', '/api/readers/register', {
      firstName: f.get('firstName'),
      lastName: f.get('lastName'),
      email,
      password: f.get('password'),
      passwordConfirm: f.get('passwordConfirm'),
      acceptTerms: f.get('acceptTerms') === 'on',
      acceptPrivacy: f.get('acceptPrivacy') === 'on',
      marketingConsent: f.get('marketingConsent') === 'on',
    })
    setBusy(false)
    if (!r.ok) {
      if (r.errors && Object.keys(r.errors).length) setErrors(r.errors)
      else setAlert(r.error)
      return
    }
    setSentTo(email)
  }

  if (sentTo) {
    return (
      <CuentaFrame title="Revisá tu correo" intro={`Te mandamos un enlace a ${sentTo} para confirmar tu cuenta.`}>
        <p className="font-site-summary text-site-text-secondary">Abrilo cuanto antes: el enlace vence. Si no lo ves, fijate en el correo no deseado.</p>
        <p className="mt-4 font-site-summary text-site-text-secondary">
          <Link to="/cuenta/entrar" className={LINK}>
            Ya confirmé mi cuenta
          </Link>
        </p>
      </CuentaFrame>
    )
  }

  return (
    <CuentaFrame title="Creá tu cuenta" intro="Es gratis y te sirve para seguir las coberturas y guardar lo que te interesa.">
      <form onSubmit={submit}>
        <Field id="firstName" text="Nombre" autoComplete="given-name" maxLength={READER_LIMITS.firstName} error={errors.firstName} required />
        <Field id="lastName" text="Apellido" autoComplete="family-name" maxLength={READER_LIMITS.lastName} error={errors.lastName} />
        <Field id="email" text="Mail" type="email" autoComplete="email" maxLength={READER_LIMITS.email} error={errors.email} required />
        <Field id="password" text="Contraseña" type="password" autoComplete="new-password" minLength={PASSWORD_RULES.min} maxLength={PASSWORD_RULES.max} error={errors.password} required />
        <Field id="passwordConfirm" text="Repetí la contraseña" type="password" autoComplete="new-password" maxLength={PASSWORD_RULES.max} error={errors.passwordConfirm} required />
        <p className="mt-1 font-site-meta text-xs text-site-text-secondary">
          Al menos {PASSWORD_RULES.min} caracteres, con letras y números.
        </p>
        <div className="mt-5">
          <Check id="acceptTerms" text="Acepto los términos y condiciones." error={errors.acceptTerms} />
          <Check id="acceptPrivacy" text="Acepto la política de privacidad." error={errors.acceptPrivacy} />
          <Check id="marketingConsent" text="Quiero recibir novedades y promociones (opcional)." />
        </div>
        {alert && <Bad>{alert}</Bad>}
        <Submit busy={busy}>Crear cuenta</Submit>
      </form>
      <p className="mt-4 font-site-summary text-site-text-secondary">
        ¿Ya tenés cuenta?{' '}
        <Link to="/cuenta/entrar" className={LINK}>
          Iniciá sesión
        </Link>
      </p>
    </CuentaFrame>
  )
}

/** Ingreso (§4.2), con el reenvío del mail de confirmación a mano. */
export function LoginView() {
  const navigate = useNavigate()
  const [alert, setAlert] = useState('')
  const [busy, setBusy] = useState(false)
  const [typed, setTyped] = useState('')
  const [resend, setResend] = useState(false)
  const [resending, setResending] = useState(false)
  const [resent, setResent] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    setBusy(true)
    setAlert('')
    const r = await ask<{ ok: true; reader: ReaderPublic }>('POST', '/api/readers/login', { email: f.get('email'), password: f.get('password') })
    setBusy(false)
    if (r.ok) {
      void navigate('/cuenta')
      return
    }
    setAlert(r.error)
  }

  async function resendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    setResending(true)
    await ask<{ ok: true }>('POST', '/api/readers/resend-verification', { email: f.get('resendEmail') })
    setResending(false)
    setResent(true)
  }

  return (
    <CuentaFrame title="Iniciá sesión" intro="Entrá con el mail y la contraseña de tu cuenta.">
      <form onSubmit={submit}>
        <Field id="email" text="Mail" type="email" autoComplete="email" maxLength={READER_LIMITS.email} onChange={(e) => setTyped(e.currentTarget.value)} required />
        <Field id="password" text="Contraseña" type="password" autoComplete="current-password" maxLength={PASSWORD_RULES.max} required />
        {alert && <Bad>{alert}</Bad>}
        <Submit busy={busy}>Entrar</Submit>
      </form>
      <p className="mt-4 font-site-summary text-site-text-secondary">
        <Link to="/cuenta/recuperar" className={LINK}>
          Olvidé mi contraseña
        </Link>
      </p>
      {resend ? (
        <form onSubmit={resendLink} className="mt-6 border-t border-site-border pt-4">
          <p className="font-site-summary text-sm text-site-text-secondary">Te mandamos otro enlace para confirmar tu cuenta.</p>
          <Field id="resendEmail" text="Mail de la cuenta" type="email" autoComplete="email" defaultValue={typed} />
          {resent && <Ok>Si hay una cuenta pendiente con ese mail, el enlace ya va en camino.</Ok>}
          <Submit busy={resending}>Reenviar el enlace</Submit>
        </form>
      ) : (
        <p className="mt-4 font-site-summary text-site-text-secondary">
          <button type="button" onClick={() => setResend(true)} className={`cursor-pointer ${LINK}`}>
            ¿No te llegó el correo de confirmación?
          </button>
        </p>
      )}
    </CuentaFrame>
  )
}

/** Confirmación del mail (§4.1): el enlace del correo apunta acá y se usa una sola vez. */
export function VerifyView({ token }: { token: string }) {
  const [state, setState] = useState<'working' | 'ok' | 'bad'>(token ? 'working' : 'bad')
  const started = useRef(false)
  useEffect(() => {
    if (!token || started.current) return
    started.current = true
    void ask<{ ok: true }>('POST', '/api/readers/verify-email', { token }).then((r) => setState(r.ok ? 'ok' : 'bad'))
  }, [token])

  if (state === 'working') {
    return (
      <CuentaFrame title="Confirmando tu cuenta" intro="Estamos comprobando el enlace del correo.">
        <p className="font-site-summary text-site-text-secondary" data-testid="cuenta-working">
          Un segundo…
        </p>
      </CuentaFrame>
    )
  }
  if (state === 'ok') {
    return (
      <CuentaFrame title="Tu cuenta está lista" intro="Ya confirmamos tu mail y dejamos la sesión iniciada.">
        <Link to="/cuenta" className={LINK}>
          Ir a mi cuenta
        </Link>
      </CuentaFrame>
    )
  }
  return (
    <CuentaFrame title="Ese enlace ya no sirve" intro="Puede que se haya usado antes o que haya vencido.">
      <p className="font-site-summary text-site-text-secondary">Entrá con tu mail y pedí uno nuevo desde ahí.</p>
      <p className="mt-4 font-site-summary text-site-text-secondary">
        <Link to="/cuenta/entrar" className={LINK}>
          Ir a iniciar sesión
        </Link>
      </p>
    </CuentaFrame>
  )
}

/** Recuperación (§4.3): primero se pide el enlace, después se elige la contraseña nueva. */
export function RecoverView({ token }: { token: string }) {
  return token ? <NewPasswordForm token={token} /> : <ForgotForm />
}

function ForgotForm() {
  const [busy, setBusy] = useState(false)
  const [alert, setAlert] = useState('')
  const [sent, setSent] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setAlert('')
    const r = await ask<{ ok: true }>('POST', '/api/readers/forgot-password', { email: new FormData(event.currentTarget).get('email') })
    setBusy(false)
    if (r.ok) setSent(true)
    else setAlert(r.error)
  }

  if (sent) {
    return (
      <CuentaFrame title="Revisá tu correo" intro="Si hay una cuenta con ese mail, te mandamos un enlace para elegir una contraseña nueva.">
        <p className="font-site-summary text-site-text-secondary">
          <Link to="/cuenta/entrar" className={LINK}>
            Volver a iniciar sesión
          </Link>
        </p>
      </CuentaFrame>
    )
  }
  return (
    <CuentaFrame title="Olvidé mi contraseña" intro="Poné el mail de tu cuenta y te mandamos un enlace para cambiarla.">
      <form onSubmit={submit}>
        <Field id="email" text="Mail" type="email" autoComplete="email" maxLength={READER_LIMITS.email} required />
        {alert && <Bad>{alert}</Bad>}
        <Submit busy={busy}>Mandarme el enlace</Submit>
      </form>
    </CuentaFrame>
  )
}

function NewPasswordForm({ token }: { token: string }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [alert, setAlert] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    setBusy(true)
    setAlert('')
    const r = await ask<{ ok: true }>('POST', '/api/readers/reset-password', { token, password: f.get('password'), passwordConfirm: f.get('passwordConfirm') })
    setBusy(false)
    if (r.ok) {
      void navigate('/cuenta')
      return
    }
    setAlert(r.error)
  }

  return (
    <CuentaFrame title="Elegí una contraseña nueva" intro="Al guardarla, las sesiones abiertas en otros equipos se cierran.">
      <form onSubmit={submit}>
        <Field id="password" text="Contraseña nueva" type="password" autoComplete="new-password" minLength={PASSWORD_RULES.min} maxLength={PASSWORD_RULES.max} required />
        <Field id="passwordConfirm" text="Repetí la contraseña" type="password" autoComplete="new-password" maxLength={PASSWORD_RULES.max} required />
        <p className="mt-1 font-site-meta text-xs text-site-text-secondary">
          Al menos {PASSWORD_RULES.min} caracteres, con letras y números.
        </p>
        {alert && <Bad>{alert}</Bad>}
        <Submit busy={busy}>Guardar y entrar</Submit>
      </form>
    </CuentaFrame>
  )
}

/** Mi cuenta: los datos del lector y la salida. El estado lo dice el servidor, no el navegador (§4.4). */
export function AccountView() {
  const navigate = useNavigate()
  const [reader, setReader] = useState<ReaderPublic | null>(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    void ask<{ reader: ReaderPublic }>('GET', '/api/readers/me').then((r) => {
      if (r.ok) {
        setReader(r.data.reader)
        setReady(true)
      } else void navigate('/cuenta/entrar', { replace: true })
    })
  }, [navigate])

  async function signOut() {
    setBusy(true)
    await ask<{ ok: true }>('POST', '/api/readers/logout')
    void navigate('/', { replace: true })
  }

  if (!ready || !reader) {
    return (
      <CuentaFrame title="Mi cuenta">
        <p className="font-site-summary text-site-text-secondary" data-testid="cuenta-working">
          Un segundo…
        </p>
      </CuentaFrame>
    )
  }
  return (
    <CuentaFrame title="Mi cuenta" intro="Estos son los datos con los que entrás al sitio.">
      <dl className="font-site-summary text-site-text">
        <dt className="font-site-meta text-xs font-bold tracking-wider text-site-text-secondary uppercase">Nombre</dt>
        <dd className="mb-3">{`${reader.firstName} ${reader.lastName}`.trim() || 'Sin completar'}</dd>
        <dt className="font-site-meta text-xs font-bold tracking-wider text-site-text-secondary uppercase">Mail</dt>
        <dd className="mb-3">{reader.email}</dd>
        <dt className="font-site-meta text-xs font-bold tracking-wider text-site-text-secondary uppercase">Novedades y promociones</dt>
        <dd>{reader.marketingConsent ? 'Sí, quiero recibirlas' : 'No'}</dd>
      </dl>
      <p className="mt-4 font-site-summary text-site-text-secondary">
        <Link to="/cuenta/suscripcion" className={LINK}>
          Mi suscripción
        </Link>
      </p>
      <button type="button" onClick={signOut} disabled={busy} className="mt-6 cursor-pointer rounded border border-site-border px-4 py-2 font-site-meta text-sm font-semibold text-site-text disabled:opacity-60">
        {busy ? 'Saliendo…' : 'Cerrar sesión'}
      </button>
    </CuentaFrame>
  )
}

const day = (iso: string) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-UY', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

const TERM = 'font-site-meta text-xs font-bold tracking-wider text-site-text-secondary uppercase'
const VALUE = 'mb-3 font-site-summary text-site-text'

/** Mi suscripción (§9): el plan, el estado, las fechas, los pagos y la baja. */
export function MySubscriptionView() {
  const navigate = useNavigate()
  const [ready, setReady] = useState(false)
  const [sub, setSub] = useState<SubscriptionPublic | null>(null)
  const [payments, setPayments] = useState<PaymentTransaction[]>([])
  const [alert, setAlert] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    void ask<{ reader: ReaderPublic }>('GET', '/api/readers/me').then(async (me) => {
      if (!me.ok) {
        void navigate('/cuenta/entrar', { replace: true })
        return
      }
      const [mine, moves] = await Promise.all([
        ask<{ subscription: SubscriptionPublic | null }>('GET', '/api/readers/subscription'),
        ask<{ payments: PaymentTransaction[] }>('GET', '/api/readers/payments'),
      ])
      if (mine.ok) setSub(mine.data.subscription)
      else setAlert(mine.error)
      if (moves.ok) setPayments(moves.data.payments)
      setReady(true)
    })
  }, [navigate])

  /** La baja la confirma el servidor (§7.5): acá solo se pide y se muestra el estado resultante. */
  async function cancel() {
    setBusy(true)
    setAlert('')
    const r = await ask<{ ok: true }>('POST', '/api/readers/subscription/cancel')
    setBusy(false)
    setConfirming(false)
    if (!r.ok) {
      setAlert(r.error)
      return
    }
    const mine = await ask<{ subscription: SubscriptionPublic | null }>('GET', '/api/readers/subscription')
    if (mine.ok) setSub(mine.data.subscription)
  }

  if (!ready) {
    return (
      <CuentaFrame title="Mi suscripción">
        <p className="font-site-summary text-site-text-secondary" data-testid="cuenta-working">
          Un segundo…
        </p>
      </CuentaFrame>
    )
  }

  if (!sub) {
    return (
      <CuentaFrame title="Mi suscripción" intro="Todavía no tenés una suscripción a tu nombre.">
        <p className="font-site-summary text-site-text-secondary">Con una suscripción seguís las coberturas completas del sitio.</p>
        <p className="mt-4 font-site-summary text-site-text-secondary">
          <Link to="/suscripcion" className={LINK}>
            Ver los planes
          </Link>
        </p>
      </CuentaFrame>
    )
  }

  const endsAt = sub.currentPeriodEnd ? day(sub.currentPeriodEnd) : ''
  return (
    <CuentaFrame title="Mi suscripción" intro="Así está tu suscripción hoy. Los cambios los confirma el medio de pago y pueden demorar unos minutos.">
      <dl>
        <dt className={TERM}>Plan</dt>
        <dd className={VALUE}>{sub.plan.name}</dd>
        <dt className={TERM}>Precio</dt>
        <dd className={VALUE}>{`${formatPrice(sub.plan.price, sub.plan.currency)} ${billingLabel(sub.plan)}`}</dd>
        <dt className={TERM}>Estado</dt>
        <dd className="mb-3 font-site-summary font-semibold text-site-text" data-testid="suscripcion-status">
          {SUBSCRIPTION_STATUS_LABEL[sub.status]}
        </dd>
        <dt className={TERM}>Empezó</dt>
        <dd className={VALUE}>{day(sub.currentPeriodStart || sub.createdAt)}</dd>
        <dt className={TERM}>{sub.cancelAtPeriodEnd ? 'Termina el' : 'Se renueva el'}</dt>
        <dd className={VALUE}>{endsAt || '—'}</dd>
      </dl>

      {sub.cancelAtPeriodEnd && (
        <Ok>Diste de baja la suscripción: el acceso sigue hasta el {endsAt || 'fin del período'} y no se renueva.</Ok>
      )}
      {sub.status === 'pending' && <Ok>Estamos esperando la confirmación del medio de pago. Si abandonaste el pago, podés cancelarlo acá abajo.</Ok>}
      {alert && <Bad>{alert}</Bad>}

      {payments.length > 0 && (
        <div className="mt-8">
          <h2 className="font-site-heading text-lg font-bold text-site-text">Pagos</h2>
          <table className="mt-2 w-full border-collapse font-site-summary text-sm text-site-text" data-testid="suscripcion-pagos">
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-t border-site-border">
                  <td className="py-2 pr-3">{day(p.occurredAt)}</td>
                  <td className="py-2 pr-3">{formatPrice(p.amount, p.currency)}</td>
                  <td className="py-2 text-site-text-secondary">{TRANSACTION_STATUS_LABEL[p.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {sub.status !== 'expired' && !sub.cancelAtPeriodEnd && (
        <div className="mt-8 border-t border-site-border pt-4">
          {confirming ? (
            <>
              <p className="font-site-summary text-sm text-site-text-secondary">¿Seguro que querés dar de baja la suscripción? El acceso sigue hasta el fin del período ya abonado.</p>
              <div className="mt-3 flex gap-3">
                <button type="button" onClick={() => void cancel()} disabled={busy} className="cursor-pointer rounded bg-site-primary px-4 py-2 font-site-meta text-sm font-semibold text-site-bg disabled:opacity-60" data-testid="suscripcion-cancel-confirm">
                  {busy ? 'Un momento…' : 'Sí, dar de baja'}
                </button>
                <button type="button" onClick={() => setConfirming(false)} className="cursor-pointer rounded border border-site-border px-4 py-2 font-site-meta text-sm font-semibold text-site-text">
                  No, seguir
                </button>
              </div>
            </>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className="cursor-pointer rounded border border-site-border px-4 py-2 font-site-meta text-sm font-semibold text-site-text" data-testid="suscripcion-cancel">
              Dar de baja la suscripción
            </button>
          )}
        </div>
      )}
    </CuentaFrame>
  )
}

/**
 * El pago simulado (§7.2): reemplaza a la pantalla del proveedor mientras el medio no tenga credenciales.
 * Al aprobar se disparan las mismas confirmaciones que mandaría el proveedor, por el mismo camino.
 */
export function SimulatedPaymentView({ reference }: { reference: string }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState('')
  const [alert, setAlert] = useState('')

  async function decide(decision: 'aprobar' | 'rechazar') {
    setBusy(decision)
    setAlert('')
    const r = await ask<{ ok: true }>('POST', '/api/readers/subscription/simulado', { reference, decision })
    if (r.ok) {
      void navigate('/cuenta/suscripcion', { replace: true })
      return
    }
    setBusy('')
    if (r.status === 401) {
      void navigate('/cuenta/entrar', { replace: true })
      return
    }
    setAlert(r.error)
  }

  if (!reference) {
    return (
      <CuentaFrame title="Pago sin referencia" intro="No sabemos qué suscripción hay que resolver.">
        <p className="font-site-summary text-site-text-secondary">
          <Link to="/suscripcion" className={LINK}>
            Ver los planes
          </Link>
        </p>
      </CuentaFrame>
    )
  }

  return (
    <CuentaFrame title="Pago simulado" intro="Esta pantalla reemplaza al medio de pago real mientras el sitio no tenga sus credenciales: no se cobra nada.">
      <p className="font-site-summary text-site-text-secondary">
        Si aprobás, el sistema recibe las mismas confirmaciones que mandaría el medio de pago y activa la suscripción. Si rechazás, queda como pago fallido.
      </p>
      {alert && <Bad>{alert}</Bad>}
      <div className="mt-6 flex gap-3">
        <button type="button" onClick={() => void decide('aprobar')} disabled={busy !== ''} className="cursor-pointer rounded bg-site-primary px-4 py-2 font-site-meta text-sm font-semibold text-site-bg disabled:opacity-60" data-testid="pago-approve">
          {busy === 'aprobar' ? 'Un momento…' : 'Aprobar el pago'}
        </button>
        <button type="button" onClick={() => void decide('rechazar')} disabled={busy !== ''} className="cursor-pointer rounded border border-site-border px-4 py-2 font-site-meta text-sm font-semibold text-site-text disabled:opacity-60" data-testid="pago-decline">
          {busy === 'rechazar' ? 'Un momento…' : 'Rechazar el pago'}
        </button>
      </div>
    </CuentaFrame>
  )
}
