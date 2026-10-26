// Secciones de General: identidad, colores y tema, tipografías y layout.
import { Plus, RotateCcw, Trash2, Type } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button, IconButton } from '../../components/ui/Button'
import { Checkbox, Field, TextInput } from '../../components/ui/Field'
import { Notice } from '../../components/ui/Notice'
import { uid } from '../../lib/ids'
import { useNow } from '../../lib/useNow'
import { DARK_PALETTE, FONT_ROLES, LANGUAGES, LIGHT_PALETTE, PALETTE_FIELDS, SYSTEM_FONTS, timezones } from './defaults'
import { ColorField, FormCard, ImageSourceField, NumberField, SelectField, TextAreaField, TextField } from './fields'
import { PreviewFrame } from './PreviewFrame'
import { useSettings } from './settingsStoreContext'
import { SiteHeader } from './site/SiteChrome'
import { SiteMenuHeader } from '../menus/SiteMenuHeader'
import type { ExternalFont, SitePalette } from './types'
import { contrastRatio } from './validation'
import { GoogleFontCard } from './googleFonts/GoogleFontCard'
import { GoogleFontsPicker, type GoogleFontChoice } from './googleFonts/GoogleFontsPicker'
import { CATEGORY_FALLBACK } from './googleFonts/model'
import { useGoogleCatalog } from './googleFonts/useGoogleCatalog'
import { normalizeExternalFont } from './storage'
import { MediaImg } from '../../components/ui/MediaImg'

/** Formulario a la izquierda y previsualización fija a la derecha (apiladas en pantallas chicas). */
export function SectionLayout({ form, preview }: { form: ReactNode; preview: ReactNode }) {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-5">{form}</div>
      <div className="min-w-0 space-y-4 xl:sticky xl:top-0">{preview}</div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Identidad
// ---------------------------------------------------------------------------

export function IdentitySection() {
  const { draft } = useSettings()
  const zones = timezones()
  const nowMs = useNow()
  const now = new Date(nowMs).toLocaleString('es-UY', { timeZone: zones.includes(draft.identity.timezone) ? draft.identity.timezone : 'UTC', hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' })
  return (
    <SectionLayout
      form={
        <>
          <FormCard title="Datos del sitio">
            <TextField path="identity.name" label="Nombre del sitio" maxLength={80} />
            <TextField path="identity.shortName" label="Nombre corto" hint="Para pestañas, accesos directos y espacios reducidos." maxLength={24} />
            <TextAreaField path="identity.description" label="Descripción" maxLength={300} />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField path="identity.language" label="Idioma principal" options={Object.entries(LANGUAGES).map(([value, label]) => ({ value, label }))} />
              <SelectField path="identity.timezone" label="Zona horaria" hint={`Hora actual en esa zona: ${now}`} options={zones.map((z) => ({ value: z, label: z.replace(/_/g, ' ') }))} />
            </div>
          </FormCard>
          <FormCard title="Logotipos y favicon" description="Subí un archivo o usá una URL https. Se valida el tipo y el tamaño.">
            <ImageSourceField path="identity.logo" label="Logotipo principal" kind="logo" previewClass="max-h-14" />
            <ImageSourceField path="identity.logoDark" label="Logotipo para fondos oscuros" kind="logo" previewClass="max-h-14" hint="Se usa con el tema oscuro. Si falta, se usa el principal." />
            <ImageSourceField path="identity.favicon" label="Favicon" kind="favicon" previewClass="size-8" />
          </FormCard>
        </>
      }
      preview={
        <>
          <PreviewFrame settings={draft} label="Cabecera con el tema claro">
            <SiteHeader settings={{ ...draft, header: { ...draft.header, showNav: false, sticky: false } }} subtitle={draft.identity.description} />
          </PreviewFrame>
          <PreviewFrame settings={draft} theme="oscuro" label="Cabecera con el tema oscuro (logotipo alternativo)">
            <div className="bg-site-bg">
              <SiteHeader settings={{ ...draft, header: { ...draft.header, background: draft.theme.dark.background, showNav: false, sticky: false } }} dark />
            </div>
          </PreviewFrame>
          <figure aria-label="Pestaña del navegador">
            <figcaption className="mb-1.5 text-xs font-semibold text-ink-2">Pestaña del navegador</figcaption>
            <div className="flex w-72 items-center gap-2 rounded-t-lg bg-hover px-3 py-2 text-xs text-ink-2 ring-1 ring-line-soft">
              {draft.identity.favicon ? <MediaImg src={draft.identity.favicon} alt="" className="size-4 object-contain" /> : <span className="size-4 rounded-sm bg-line" aria-hidden />}
              <span className="truncate">{draft.identity.shortName || draft.identity.name}</span>
            </div>
          </figure>
        </>
      }
    />
  )
}

// ---------------------------------------------------------------------------
// Colores y tema
// ---------------------------------------------------------------------------

function ContrastRow({ label, fg, bg }: { label: string; fg: string; bg: string }) {
  const ratio = contrastRatio(fg, bg)
  const ok = ratio >= 4.5
  return (
    <li className="flex items-center justify-between gap-2 text-xs">
      <span className="text-ink-2">{label}</span>
      <span className={`rounded-full px-2 py-0.5 font-semibold tabular-nums ${ok ? 'bg-success-soft text-success-ink' : 'bg-warning-soft text-warning-ink'}`}>
        {ratio.toFixed(1)}:1 {ok ? 'AA' : 'bajo'}
      </span>
    </li>
  )
}

export function ThemeSection() {
  const { draft, update } = useSettings()
  const [editing, setEditing] = useState<'light' | 'dark'>('light')
  const palette: SitePalette = draft.theme[editing]
  const theme = editing === 'light' ? 'claro' : 'oscuro'
  return (
    <SectionLayout
      form={
        <>
          <FormCard title="Tema del sitio">
            <SelectField
              path="theme.mode"
              label="Tema que ve el lector"
              hint="“Según el dispositivo” usa el oscuro cuando el lector lo prefiere en su sistema."
              options={[
                { value: 'claro', label: 'Claro' },
                { value: 'oscuro', label: 'Oscuro' },
                { value: 'sistema', label: 'Según el dispositivo' },
              ]}
            />
          </FormCard>
          <FormCard title="Paleta" description="Cada color es una variable CSS global (--site-*) que usan las vistas previas del sitio.">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div role="tablist" aria-label="Paleta a editar" className="flex rounded-md bg-hover p-0.5">
                {(
                  [
                    ['light', 'Tema claro'],
                    ['dark', 'Tema oscuro'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={editing === value}
                    onClick={() => setEditing(value)}
                    className={`h-8 rounded px-3 text-sm font-semibold ${editing === value ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
                    data-testid={`palette-${value}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <Button size="sm" variant="ghost" onClick={() => update((d) => ({ ...d, theme: { ...d.theme, [editing]: { ...(editing === 'light' ? LIGHT_PALETTE : DARK_PALETTE) } } }))}>
                <RotateCcw className="size-3.5" aria-hidden /> Paleta predeterminada
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2" key={editing}>
              {PALETTE_FIELDS.map((f) => (
                <ColorField key={f.key} path={`theme.${editing}.${f.key}`} label={f.label} hint={f.hint} />
              ))}
            </div>
          </FormCard>
        </>
      }
      preview={
        <>
          <PreviewFrame settings={draft} theme={theme} label={`Vista previa · ${theme === 'claro' ? 'tema claro' : 'tema oscuro'}`}>
            <SiteMenuHeader pageType="home" settings={{ ...draft, header: { ...draft.header, background: palette.background, sticky: false } }} dark={editing === 'dark'} />
            <div className="space-y-3 p-4">
              <article className="rounded-md bg-site-card p-4 ring-1 ring-site-border">
                <p className="font-site-meta text-xs font-bold text-site-accent">Ciudad</p>
                <h3 className="mt-1 font-site-heading text-xl leading-snug font-bold text-site-text">Valdemora inaugura un parque de lectura junto al río</h3>
                <p className="mt-1 font-site-summary text-sm text-site-text-secondary">El espacio ficticio contará con bibliotecas abiertas y talleres los fines de semana.</p>
                <p className="mt-2 text-sm text-site-text">
                  Más información en <span className="text-site-link underline">el sitio de la intendencia</span>.
                </p>
              </article>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-site-primary px-3 py-1.5 text-sm font-semibold text-site-bg">Suscribite</span>
                <span className="rounded-md bg-site-secondary px-3 py-1.5 text-sm font-semibold text-site-bg">Últimas noticias</span>
                <span className="rounded-full border border-site-success px-2 py-0.5 text-xs font-semibold text-site-success">Enviado</span>
                <span className="rounded-full border border-site-warning px-2 py-0.5 text-xs font-semibold text-site-warning">En vivo</span>
                <span className="rounded-full border border-site-error px-2 py-0.5 text-xs font-semibold text-site-error">Error</span>
              </div>
              <hr className="border-site-border" />
            </div>
          </PreviewFrame>
          <FormCard title="Contraste (WCAG AA ≥ 4,5:1)">
            <ul className="space-y-1.5" data-testid="contrast-checks">
              <ContrastRow label="Texto principal sobre el fondo" fg={palette.text} bg={palette.background} />
              <ContrastRow label="Texto secundario sobre el fondo" fg={palette.textSecondary} bg={palette.background} />
              <ContrastRow label="Enlaces sobre el fondo" fg={palette.link} bg={palette.background} />
              <ContrastRow label="Texto principal sobre tarjetas" fg={palette.text} bg={palette.card} />
              <ContrastRow label="Texto del fondo sobre el primario (botones)" fg={palette.background} bg={palette.primary} />
            </ul>
          </FormCard>
        </>
      }
    />
  )
}

// ---------------------------------------------------------------------------
// Tipografías
// ---------------------------------------------------------------------------

export function TypographySection() {
  const { draft, update, errors } = useSettings()
  const [picking, setPicking] = useState(false)
  const fonts = draft.typography.externalFonts
  const hasGoogle = fonts.some((f) => f.provider === 'google')
  // El catálogo se pide solo si hay fuentes de Google (para saber qué pesos tienen) o al abrir el selector.
  const catalog = useGoogleCatalog(hasGoogle)
  const inCatalog = (family: string) => (catalog.status === 'listo' ? catalog.catalog.families.find((f) => f.family === family) : undefined)
  const familyOptions = [
    ...Object.entries(SYSTEM_FONTS).map(([value, f]) => ({ value, label: f.label })),
    ...fonts.map((f) => ({ value: `ext:${f.id}`, label: `${f.family || 'Fuente externa'} (${f.provider === 'google' ? 'Google Fonts' : 'externa'}${f.enabled ? '' : ', sin cargar'})` })),
  ]
  const usedBy = (id: string) => FONT_ROLES.filter((r) => draft.typography.families[r.key] === `ext:${id}`).map((r) => r.label)
  const addGoogle = (choice: GoogleFontChoice) => {
    const font = normalizeExternalFont({
      id: uid('fuente'),
      family: choice.family.family,
      url: '',
      fallback: CATEGORY_FALLBACK[choice.family.category],
      enabled: true,
      provider: 'google',
      weights: choice.weights,
      italic: choice.italic,
    })
    update((d) => {
      d.typography.externalFonts = [...d.typography.externalFonts, font]
      if (choice.role) d.typography.families[choice.role] = `ext:${font.id}`
      return d
    })
    setPicking(false)
  }
  const setFonts = (next: ExternalFont[]) =>
    update((d) => {
      d.typography.externalFonts = next
      // Si se elimina una fuente en uso, ese uso vuelve a una fuente del sistema.
      for (const role of Object.keys(d.typography.families) as Array<keyof typeof d.typography.families>) {
        if (d.typography.families[role].startsWith('ext:') && !next.some((f) => `ext:${f.id}` === d.typography.families[role])) d.typography.families[role] = 'system-sans'
      }
      return d
    })
  const t = draft.typography
  return (
    <SectionLayout
      form={
        <>
          <FormCard title="Familias por uso">
            <div className="grid gap-4 sm:grid-cols-2">
              {FONT_ROLES.map((r) => (
                <SelectField key={r.key} path={`typography.families.${r.key}`} label={r.label} options={familyOptions} />
              ))}
            </div>
          </FormCard>
          <FormCard title="Tamaños y escala">
            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField path="typography.baseSize" label="Tamaño base del cuerpo" min={12} max={24} unit="px" />
              <NumberField path="typography.lineHeight" label="Interlineado" min={1.1} max={2.2} step={0.05} />
              <SelectField path="typography.headingWeight" label="Peso de los titulares" options={[300, 400, 500, 600, 700, 800, 900].map((w) => ({ value: w, label: String(w) }))} />
              <NumberField path="typography.headingScale" label="Escala de titulares" min={1.05} max={1.8} step={0.05} hint="Cada nivel de titular es el anterior por este factor (1,05–1,8)." />
            </div>
          </FormCard>
          <FormCard title="Fuentes externas" description="Opcionales. Elegilas del catálogo de Google Fonts o declará una a mano (familia y hoja de estilos).">
            <Notice tone="info">
              Condiciones de carga: el catálogo de Google Fonts son solo nombres; una fuente se descarga solo si está activa y asignada a algún uso, y solo en los pesos elegidos. Si no hay conexión o está desactivada, se usan las familias de respaldo: la aplicación funciona sin servicios externos. Solo se cargan hojas de estilos https; nunca scripts.
            </Notice>
            {fonts.map((f, i) =>
              f.provider === 'google' ? (
                <GoogleFontCard
                  key={f.id}
                  font={f}
                  index={i}
                  available={inCatalog(f.family)}
                  usedBy={usedBy(f.id)}
                  headingWeight={draft.typography.families.headings === `ext:${f.id}` ? draft.typography.headingWeight : undefined}
                  errors={errors}
                  onChange={(next) => setFonts(fonts.map((x) => (x.id === f.id ? next : x)))}
                  onRemove={() => setFonts(fonts.filter((x) => x.id !== f.id))}
                />
              ) : (
                <div key={f.id} className="space-y-3 rounded-md border border-line-soft p-3" data-testid={`ext-font-${i}`}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Familia" htmlFor={`ext-${f.id}-family`} error={errors[`typography.externalFonts.${i}.family`]}>
                      <TextInput id={`ext-${f.id}-family`} value={f.family} placeholder="Merriweather" onChange={(e) => setFonts(fonts.map((x) => (x.id === f.id ? { ...x, family: e.target.value } : x)))} />
                    </Field>
                    <Field label="Respaldo" htmlFor={`ext-${f.id}-fallback`} error={errors[`typography.externalFonts.${i}.fallback`]}>
                      <TextInput id={`ext-${f.id}-fallback`} value={f.fallback} placeholder="Georgia, serif" onChange={(e) => setFonts(fonts.map((x) => (x.id === f.id ? { ...x, fallback: e.target.value } : x)))} />
                    </Field>
                  </div>
                  <Field label="URL de la hoja de estilos" htmlFor={`ext-${f.id}-url`} error={errors[`typography.externalFonts.${i}.url`]}>
                    <TextInput id={`ext-${f.id}-url`} value={f.url} placeholder="https://fonts.googleapis.com/css2?family=…&display=swap" spellCheck={false} onChange={(e) => setFonts(fonts.map((x) => (x.id === f.id ? { ...x, url: e.target.value } : x)))} className="text-xs" />
                  </Field>
                  <div className="flex items-center justify-between">
                    <Checkbox label="Cargar esta fuente" checked={f.enabled} onChange={(e) => setFonts(fonts.map((x) => (x.id === f.id ? { ...x, enabled: e.target.checked } : x)))} />
                    <IconButton label={`Quitar ${f.family || 'fuente'}`} onClick={() => setFonts(fonts.filter((x) => x.id !== f.id))}>
                      <Trash2 className="size-4" />
                    </IconButton>
                  </div>
                </div>
              ),
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="primary" onClick={() => setPicking(true)} disabled={fonts.length >= 6} data-testid="gf-open">
                <Type className="size-3.5" aria-hidden /> Agregar desde Google Fonts
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setFonts([...fonts, { id: uid('fuente'), family: '', url: '', fallback: 'Georgia, serif', enabled: false, provider: 'manual' }])} disabled={fonts.length >= 6}>
                <Plus className="size-3.5" aria-hidden /> Declarar fuente externa
              </Button>
              {fonts.length >= 6 && <span className="text-xs text-ink-secondary">Máximo 6 fuentes externas.</span>}
            </div>
            {picking && <GoogleFontsPicker onClose={() => setPicking(false)} onAdd={addGoogle} added={fonts.filter((f) => f.provider === 'google').map((f) => f.family)} headingWeight={draft.typography.headingWeight} />}
          </FormCard>
        </>
      }
      preview={
        <PreviewFrame settings={draft} label="Vista previa de tipografías">
          <SiteMenuHeader pageType="home" settings={{ ...draft, header: { ...draft.header, sticky: false } }} />
          <div className="space-y-3 p-5" style={{ fontSize: 'var(--site-font-size)', lineHeight: 'var(--site-line-height)' }}>
            <p className="font-site-meta text-xs font-semibold text-site-accent">Ciencia · 11 oct. 2026 · Inés Barrios (demo)</p>
            <h1 className="font-site-heading leading-tight" style={{ fontSize: 'var(--site-h1)', fontWeight: 'var(--site-heading-weight)' }} data-testid="preview-h1">
              Un equipo de estudiantes construye un telescopio
            </h1>
            <p className="font-site-summary text-site-text-secondary" style={{ fontSize: 'calc(var(--site-font-size) * 1.15)' }}>
              El proyecto escolar de la ciudad ficticia de Arenales ya captó imágenes de los anillos de Saturno.
            </p>
            <h2 className="font-site-heading leading-snug" style={{ fontSize: 'var(--site-h2)', fontWeight: 'var(--site-heading-weight)' }}>
              Subtítulo de nivel 2
            </h2>
            <p className="font-site-body" data-testid="preview-body">
              El equipo, que trabaja en un laboratorio imaginario, documentó cada etapa para que otros grupos puedan repetir el experimento. Los datos se compartirán en un repositorio abierto.
            </p>
            <h3 className="font-site-heading" style={{ fontSize: 'var(--site-h3)', fontWeight: 'var(--site-heading-weight)' }}>
              Subtítulo de nivel 3
            </h3>
            <p className="flex flex-wrap gap-1.5 font-site-meta text-xs">
              {['Astronomía', 'Educación', 'Arenales'].map((tag) => (
                <span key={tag} className="rounded-full bg-site-card px-2 py-0.5 ring-1 ring-site-border">
                  #{tag}
                </span>
              ))}
            </p>
            <p className="font-site-meta text-xs text-site-text-secondary">
              Base {t.baseSize} px · interlineado {t.lineHeight} · titulares {t.headingWeight}, escala {t.headingScale}
            </p>
          </div>
        </PreviewFrame>
      }
    />
  )
}

// ---------------------------------------------------------------------------
// Layout y responsive
// ---------------------------------------------------------------------------

export function LayoutSection() {
  const { draft } = useSettings()
  const l = draft.layout
  const screen = 1440
  const pct = (n: number) => `${Math.min(100, (n / screen) * 100)}%`
  return (
    <SectionLayout
      form={
        <>
          <Notice tone="info">
            Son valores por defecto del sitio público (variables --site-container, --site-gap…). No cambian los templates ni los bloques en grilla existentes: su estructura y sus anchos en columnas
            se mantienen y se dibujan dentro de este contenedor.
          </Notice>
          <FormCard title="Anchos">
            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField path="layout.containerMax" label="Ancho máximo del contenedor" min={768} max={2400} unit="px" />
              <NumberField path="layout.articleMax" label="Ancho máximo del cuerpo de las notas" min={480} max={2400} unit="px" />
              <NumberField path="layout.sidebarWidth" label="Barra lateral de las notas" min={160} max={480} unit="px" hint="Columna lateral del sitio en las notas (relacionadas, publicidad)." />
            </div>
          </FormCard>
          <FormCard title="Espaciado">
            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField path="layout.sideMargin" label="Márgenes laterales" min={0} max={96} unit="px" />
              <NumberField path="layout.columnGap" label="Separación entre columnas" min={0} max={96} unit="px" />
              <NumberField path="layout.moduleSpacing" label="Espacio vertical entre módulos" min={0} max={160} unit="px" />
            </div>
          </FormCard>
          <FormCard title="Breakpoints" description="Desde qué ancho de pantalla se usa cada layout. La vista previa de Portada ya los usa para elegir el layout de los bloques y apilar las regiones.">
            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField path="layout.breakpoints.tablet" label="Tablet desde" min={360} max={1200} unit="px" />
              <NumberField path="layout.breakpoints.desktop" label="Escritorio desde" min={600} max={2000} unit="px" />
            </div>
          </FormCard>
        </>
      }
      preview={
        <>
          <figure aria-label="Contenedor en una pantalla de 1440 px">
            <figcaption className="mb-1.5 text-xs font-semibold text-ink-2">Contenedor en una pantalla de {screen} px</figcaption>
            <div className="rounded-lg bg-hover p-2 ring-1 ring-line-soft">
              <div className="mx-auto rounded bg-white ring-1 ring-primary/40" style={{ width: pct(l.containerMax) }} data-testid="layout-container-box">
                <div className="flex h-36 py-2" style={{ paddingInline: pct(l.sideMargin), gap: pct(l.columnGap) }}>
                  <div className="flex flex-1 items-center justify-center rounded bg-primary-soft text-2xs font-semibold text-primary">8 col</div>
                  <div className="flex w-1/3 items-center justify-center rounded bg-primary-soft text-2xs font-semibold text-primary">4 col</div>
                </div>
              </div>
              <p className="mt-1.5 text-center text-xs text-ink-secondary tabular-nums" data-testid="layout-container-label">
                Contenedor: {Math.min(l.containerMax, screen)} px de {screen} · márgenes {l.sideMargin} px · separación {l.columnGap} px
              </p>
            </div>
          </figure>
          <figure aria-label="Nota con barra lateral">
            <figcaption className="mb-1.5 text-xs font-semibold text-ink-2">Nota con barra lateral</figcaption>
            <div className="rounded-lg bg-hover p-2 ring-1 ring-line-soft">
              <div className="mx-auto flex rounded bg-white p-2 ring-1 ring-line" style={{ width: pct(l.containerMax), gap: pct(l.columnGap) }}>
                <div className="h-20 rounded bg-canvas ring-1 ring-line-soft" style={{ width: `${(Math.min(l.articleMax, l.containerMax) / Math.max(l.containerMax, 1)) * 100}%` }}>
                  <p className="p-1 text-2xs text-ink-secondary">Cuerpo · {l.articleMax} px</p>
                </div>
                <div className="h-20 rounded bg-canvas ring-1 ring-line-soft" style={{ width: `${(l.sidebarWidth / Math.max(l.containerMax, 1)) * 100}%` }}>
                  <p className="p-1 text-2xs text-ink-secondary">Lateral · {l.sidebarWidth} px</p>
                </div>
              </div>
            </div>
          </figure>
          <figure aria-label="Rangos de pantalla">
            <figcaption className="mb-1.5 text-xs font-semibold text-ink-2">Rangos de pantalla</figcaption>
            <div className="flex overflow-hidden rounded-md text-xs font-semibold ring-1 ring-line-soft">
              <span className="flex-1 bg-canvas px-2 py-2 text-ink-2">Móvil: hasta {l.breakpoints.tablet - 1} px</span>
              <span className="flex-1 bg-primary-soft px-2 py-2 text-primary">Tablet: {l.breakpoints.tablet}–{l.breakpoints.desktop - 1} px</span>
              <span className="flex-1 bg-success-soft px-2 py-2 text-success-ink">Escritorio: desde {l.breakpoints.desktop} px</span>
            </div>
          </figure>
        </>
      }
    />
  )
}
