import { AlertTriangle, CheckCircle2, CircleDot, RotateCcw, Save, Undo2 } from 'lucide-react'
import { useEffect } from 'react'
import { NavLink, Navigate, useBlocker, useParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { useConfirm } from '../../components/ui/confirmContext'
import { SECTION_META, SECTION_ORDER } from './defaults'
import { FontLinks } from './FontLinks'
import { activeExternalFonts } from './theme'
import { FooterSection, HeaderSection, InfoSection, IntegrationsSection, SeoSection, SocialSection, CustomCodeSection } from './SectionsContent'
import { IdentitySection, LayoutSection, ThemeSection, TypographySection } from './SectionsSite'
import { useSettings, type SettingsStatus } from './settingsStoreContext'
import type { SettingsSection } from './types'
import { errorsBySection } from './validation'

function StatusChip({ status, savedAt, errorCount }: { status: SettingsStatus; savedAt: string | null; errorCount: number }) {
  const time = savedAt ? new Date(savedAt).toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit' }) : null
  if (status === 'error') {
    return (
      <span role="status" data-testid="general-status" className="flex items-center gap-1.5 text-xs font-medium text-danger-ink">
        <AlertTriangle className="size-3.5" aria-hidden /> Error al guardar
      </span>
    )
  }
  if (status === 'dirty') {
    return (
      <span role="status" data-testid="general-status" className="flex items-center gap-1.5 text-xs font-medium text-warning-ink">
        <CircleDot className="size-3.5" aria-hidden /> Cambios sin guardar{errorCount > 0 && ` · ${errorCount} ${errorCount === 1 ? 'error' : 'errores'}`}
      </span>
    )
  }
  return (
    <span role="status" data-testid="general-status" className="flex items-center gap-1.5 text-xs font-medium text-success-ink">
      <CheckCircle2 className="size-3.5" aria-hidden /> {status === 'saving' ? 'Guardando…' : time ? `Guardado ${time}` : 'Valores predeterminados'}
    </span>
  )
}

const SECTION_COMPONENTS: Record<SettingsSection, () => React.JSX.Element> = {
  identity: IdentitySection,
  theme: ThemeSection,
  typography: TypographySection,
  layout: LayoutSection,
  header: HeaderSection,
  footer: FooterSection,
  info: InfoSection,
  social: SocialSection,
  seo: SeoSection,
  integrations: IntegrationsSection,
  customCode: CustomCodeSection,
}

const pathToSection = Object.fromEntries(SECTION_ORDER.map((s) => [SECTION_META[s].path, s])) as Record<string, SettingsSection>

/** /general/:seccion · Configuración global del sitio. */
export function GeneralPage() {
  const { seccion } = useParams()
  const { status, savedAt, errors, dirty, save, discard, restoreDefaults, draft } = useSettings()
  const confirm = useConfirm()
  const counts = errorsBySection(errors)
  const errorCount = Object.keys(errors).length

  // Ctrl+S guarda.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (dirty) void save()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dirty, save])

  // Al salir de General con cambios pendientes, se pide confirmación (entre secciones no hace falta).
  const blocker = useBlocker(({ nextLocation }) => dirty && !nextLocation.pathname.startsWith('/general'))
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    void confirm({ title: 'Salir sin guardar', message: 'La configuración del sitio tiene cambios sin guardar. Si salís, se pierden.', confirmLabel: 'Salir sin guardar' }).then((ok) => {
      if (ok) {
        discard()
        blocker.proceed()
      } else blocker.reset()
    })
  }, [blocker, confirm, discard])

  const section = seccion ? pathToSection[seccion] : undefined
  if (!section) return <Navigate to={`/general/${SECTION_META.identity.path}`} replace />
  const Section = SECTION_COMPONENTS[section]

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Las previsualizaciones usan el borrador: sus fuentes activas y en uso se cargan acá. */}
      <FontLinks fonts={activeExternalFonts(draft)} source="borrador" />
      <PageHeader
        title="General"
        description="Configuración global del sitio. Son valores por defecto: templates, objetos y notas pueden definir los suyos."
        actions={
          <>
            <StatusChip status={status} savedAt={savedAt} errorCount={errorCount} />
            <Button
              onClick={async () => {
                const ok = await confirm({ title: 'Restaurar valores predeterminados', message: 'Se cargarán los valores predeterminados en todas las secciones. Hasta que guardes, no se aplican.', confirmLabel: 'Restaurar', tone: 'primary' })
                if (ok) restoreDefaults()
              }}
              data-testid="general-restore"
            >
              <RotateCcw className="size-4" aria-hidden /> Restaurar predeterminados
            </Button>
            <Button
              disabled={!dirty}
              onClick={async () => {
                const ok = await confirm({ title: 'Cancelar cambios', message: 'Se descartarán los cambios hechos desde el último guardado.', confirmLabel: 'Descartar cambios' })
                if (ok) discard()
              }}
              data-testid="general-cancel"
            >
              <Undo2 className="size-4" aria-hidden /> Cancelar
            </Button>
            <Button variant="primary" disabled={!dirty || status === 'saving'} onClick={() => void save()} title="Guardar (Ctrl+S)" data-testid="general-save">
              <Save className="size-4" aria-hidden /> Guardar
            </Button>

          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <nav aria-label="Secciones de General" className="shrink-0 border-b border-line-soft bg-white p-2 lg:w-60 lg:overflow-y-auto lg:border-r lg:border-b-0 lg:p-3">
          <ul className="flex gap-1 overflow-x-auto lg:flex-col">
            {SECTION_ORDER.map((s) => (
              <li key={s} className="shrink-0">
                <NavLink
                  to={`/general/${SECTION_META[s].path}`}
                  className={({ isActive }) =>
                    `flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm whitespace-nowrap transition-colors ${isActive ? 'bg-primary-soft font-semibold text-primary' : 'text-ink-2 hover:bg-hover hover:text-ink'}`
                  }
                  data-testid={`general-nav-${SECTION_META[s].path}`}
                >
                  {SECTION_META[s].label}
                  {counts[s] ? (
                    <span className="rounded-full bg-danger-soft px-1.5 text-xs font-semibold text-danger-ink" title="Campos con errores">
                      {counts[s]}
                    </span>
                  ) : null}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-h-0 flex-1 overflow-y-auto" data-testid="general-content">
          <div className="mx-auto max-w-[1400px] p-5">
            <div className="mb-4">
              <h2 className="text-base font-bold text-ink">{SECTION_META[section].label}</h2>
              <p className="text-xs text-ink-secondary">{SECTION_META[section].description}</p>
            </div>
            <Section />
          </div>
        </div>
      </div>
    </div>
  )
}
