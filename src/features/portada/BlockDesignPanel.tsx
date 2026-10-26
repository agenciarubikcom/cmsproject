// Pestañas Encabezado, Sponsor, Diseño y Responsive del editor de un bloque en grilla.
// Editan el borrador de Portada (acción setBlockDesign) y se ven al instante en el lienzo; se guardan
// con el resto de Portada. El sponsor se edita aparte del encabezado y de las noticias.
import { ArrowDown, ArrowUp, ExternalLink, Monitor, Plus, RotateCcw, Save, Smartphone, Tablet, Trash2, Undo2 } from 'lucide-react'
import { createContext, useContext, useState, type ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { ColorInput } from '../../components/ui/ColorInput'
import { useConfirm } from '../../components/ui/confirmContext'
import { Checkbox, Field, Select, TextInput } from '../../components/ui/Field'
import { ImageInput } from '../../components/ui/ImageInput'
import { Notice } from '../../components/ui/Notice'
import { AA_NORMAL } from '../../lib/color'
import { uid } from '../../lib/ids'
import type { ImageRules } from '../../lib/imageSafety'
import { getAt, setAt } from '../general/useField'
import {
  defaultAppearance,
  defaultHeader,
  defaultSponsor,
  defaultSponsorItem,
  DESIGN_LIMITS,
  headerHasLogo,
  headerHasTitle,
  passesAA,
  resolveBlockColors,
  resolveHeaderColors,
  resolveLink,
  type LinkContext,
  TITLE_SIZES,
  type DesignErrors,
} from './blockDesign'
import { BREAKPOINTS, RESPONSIVE_MODES } from './catalog'
import { getPortalPages } from './selectors'
import type { BlockDesign, BlockLayoutConfig, BlockLink, Breakpoint, PortadaDoc, ResponsiveMode } from './types'
import { MediaImg } from '../../components/ui/MediaImg'

export type DesignTab = 'encabezado' | 'sponsor' | 'diseno' | 'responsive'

/** Logos: se recomienda SVG (se valida que no tenga contenido activo). */
const LOGO_RULES: ImageRules = { formats: ['svg', 'png', 'webp', 'jpeg'], maxBytes: 200_000 }

interface Ctx {
  design: BlockDesign
  errors: DesignErrors
  set: (path: string, value: unknown) => void
  doc: LinkContext
}
const DesignCtx = createContext<Ctx | null>(null)
function useD() {
  const ctx = useContext(DesignCtx)
  if (!ctx) throw new Error('Fuera del panel de diseño')
  return ctx
}
const fid = (path: string) => `bd-${path.replace(/\./g, '-')}`

// ---------------------------------------------------------------------------
// Campos conectados al diseño por ruta
// ---------------------------------------------------------------------------

function DText({ path, label, placeholder, maxLength, hint }: { path: string; label: string; placeholder?: string; maxLength?: number; hint?: ReactNode }) {
  const { design, errors, set } = useD()
  const value = getAt(design, path) as string
  const id = fid(path)
  return (
    <Field label={label} htmlFor={id} error={errors[path]} hint={hint} aside={maxLength ? <span className="text-[11px] text-ink-secondary tabular-nums">{value.length}/{maxLength}</span> : undefined}>
      <TextInput id={id} value={value} placeholder={placeholder} maxLength={maxLength} onChange={(e) => set(path, e.target.value)} aria-invalid={Boolean(errors[path])} data-testid={id} />
    </Field>
  )
}

/** Número con límites: se aplica al escribir si está en rango; al salir del campo se ajusta al rango. */
function DNumber({ path, label, range, unit = 'px' }: { path: string; label: string; range: readonly [number, number]; unit?: string }) {
  const { design, set } = useD()
  const value = getAt(design, path) as number
  const id = fid(path)
  const [text, setText] = useState(String(value))
  const [last, setLast] = useState(value)
  if (value !== last) {
    setLast(value)
    setText(String(value))
  }
  const [min, max] = range
  const n = Number(text)
  const invalid = text === '' || !Number.isFinite(n) || n < min || n > max
  return (
    <Field label={label} htmlFor={id} error={invalid ? `Entre ${min} y ${max}.` : undefined}>
      <div className="flex items-center gap-2">
        <TextInput
          id={id}
          type="number"
          min={min}
          max={max}
          value={text}
          className="w-24"
          data-testid={id}
          aria-invalid={invalid}
          onChange={(e) => {
            setText(e.target.value)
            const v = e.target.valueAsNumber
            if (Number.isFinite(v) && v >= min && v <= max) set(path, Math.round(v))
          }}
          onBlur={() => {
            const v = Number.isFinite(n) ? Math.round(Math.min(max, Math.max(min, n))) : value
            setText(String(v))
            if (v !== value) set(path, v)
          }}
        />
        <span className="text-xs text-ink-secondary">{unit}</span>
      </div>
    </Field>
  )
}

function DSelect<T extends string | number>({ path, label, options, hint }: { path: string; label: string; options: Array<{ value: T; label: string }>; hint?: ReactNode }) {
  const { design, set } = useD()
  const value = getAt(design, path) as T
  const id = fid(path)
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <Select id={id} value={String(value)} data-testid={id} onChange={(e) => set(path, typeof value === 'number' ? Number(e.target.value) : e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </Field>
  )
}

function DToggle({ path, label }: { path: string; label: string }) {
  const { design, set } = useD()
  const id = fid(path)
  return <Checkbox id={id} label={label} checked={getAt(design, path) as boolean} onChange={(e) => set(path, e.target.checked)} data-testid={id} />
}

function DColor({ path, label, hint }: { path: string; label: string; hint?: string }) {
  const { design, errors, set } = useD()
  return <ColorInput id={fid(path)} label={label} value={getAt(design, path) as string} onChange={(v) => set(path, v)} error={errors[path]} hint={hint} />
}

function DImage({ path, label, hint }: { path: string; label: string; hint?: string }) {
  const { design, errors, set } = useD()
  return <ImageInput id={fid(path)} label={label} value={getAt(design, path) as string} onChange={(v) => set(path, v)} rules={LOGO_RULES} error={errors[path]} hint={hint} replaceLabel="Reemplazar logo" previewClass="max-h-16" />
}

/** Botones de opción excluyentes (alineaciones, tipo de encabezado). */
function Segmented<T extends string>({ path, label, options }: { path: string; label: string; options: Array<{ value: T; label: string }> }) {
  const { design, set } = useD()
  const value = getAt(design, path) as T
  return (
    <fieldset>
      <legend className="mb-1.5 text-[13px] font-semibold text-ink">{label}</legend>
      <div className="flex flex-wrap gap-1 rounded-md bg-hover p-0.5" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => set(path, o.value)}
            data-testid={`${fid(path)}-${o.value}`}
            className={`h-8 flex-1 rounded px-2 text-xs font-semibold whitespace-nowrap ${value === o.value ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function Group({ title, children, open = false, testId }: { title: string; children: ReactNode; open?: boolean; testId?: string }) {
  return (
    <details open={open} className="group rounded-md ring-1 ring-line-soft" data-testid={testId}>
      <summary className="cursor-pointer list-none rounded-md px-3 py-2 text-[13px] font-semibold text-ink select-none hover:bg-hover [&::-webkit-details-marker]:hidden">
        <span className="mr-1 inline-block transition-transform group-open:rotate-90" aria-hidden>
          ›
        </span>
        {title}
      </summary>
      <div className="space-y-3 px-3 pt-1 pb-3">{children}</div>
    </details>
  )
}

const ALIGN_OPTIONS = [
  { value: 'izquierda', label: 'Izquierda' },
  { value: 'centro', label: 'Centro' },
  { value: 'derecha', label: 'Derecha' },
] as const

/** Destino de un enlace: página o sección del sitio (con selector) o URL externa. */
function LinkEditor({ path, sponsored = false }: { path: string; sponsored?: boolean }) {
  const { design, errors, set, doc } = useD()
  const link = getAt(design, path) as BlockLink
  const id = fid(path)
  const resolved = resolveLink(link, doc, { sponsored })
  const setLink = (patch: Partial<BlockLink>) => set(path, { ...link, ...patch })
  return (
    <div className="space-y-3" data-testid={`${id}-editor`}>
      <Field label="Destino" htmlFor={`${id}-kind`}>
        <Select id={`${id}-kind`} value={link.kind} data-testid={`${id}-kind`} onChange={(e) => setLink({ kind: e.target.value as BlockLink['kind'] })}>
          <option value="ninguno">Sin enlace</option>
          <option value="pagina">Página del sitio</option>
          <option value="seccion">Sección</option>
          <option value="externo">URL externa</option>
        </Select>
      </Field>
      {link.kind === 'pagina' && (
        <Field label="Página" htmlFor={`${id}-page`} error={errors[path]}>
          <Select id={`${id}-page`} value={link.pageId} data-testid={`${id}-page`} onChange={(e) => setLink({ pageId: e.target.value })} aria-invalid={Boolean(errors[path])}>
            <option value="">Elegí una página…</option>
            {getPortalPages(doc as PortadaDoc).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {link.kind === 'seccion' && (
        <Field label="Sección" htmlFor={`${id}-section`} error={errors[path]}>
          <Select id={`${id}-section`} value={link.categoryId} data-testid={`${id}-section`} onChange={(e) => setLink({ categoryId: e.target.value })} aria-invalid={Boolean(errors[path])}>
            <option value="">Elegí una sección…</option>
            {(doc.categories ?? [])
              .filter((c) => c.active || c.id === link.categoryId)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.active ? '' : ' (inactiva)'}
                </option>
              ))}
          </Select>
        </Field>
      )}
      {link.kind === 'externo' && (
        <Field label="URL" htmlFor={`${id}-url`} error={errors[path]} hint="Dirección http o https.">
          <TextInput id={`${id}-url`} value={link.url} placeholder="https://…" spellCheck={false} data-testid={`${id}-url`} onChange={(e) => setLink({ url: e.target.value })} aria-invalid={Boolean(errors[path])} />
        </Field>
      )}
      {link.kind !== 'ninguno' && <Checkbox label="Abrir en una pestaña nueva" checked={link.newTab} onChange={(e) => setLink({ newTab: e.target.checked })} data-testid={`${id}-newtab`} />}
      {resolved && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-secondary" data-testid={`${id}-preview`}>
          <span>
            Destino: <span className="font-mono break-all text-ink">{resolved.href}</span>
            {resolved.rel && <span> · rel=“{resolved.rel}”</span>}
          </span>
          {resolved.external ? (
            <a href={resolved.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary underline">
              Probar enlace <ExternalLink className="size-3" aria-hidden />
            </a>
          ) : (
            <span>(ruta del sitio público)</span>
          )}
        </p>
      )}
    </div>
  )
}

function ContrastLine({ label, ratio, testId }: { label: string; ratio: number | null; testId: string }) {
  if (ratio === null) return null
  const ok = passesAA(ratio)
  return (
    <li className={ok ? 'text-success-ink' : 'text-warning-ink'} data-testid={testId} data-ratio={ratio.toFixed(2)}>
      {label}: {ratio.toFixed(2)}:1 {ok ? '· cumple AA' : `· no llega a ${AA_NORMAL}:1`}
    </li>
  )
}

function Swatch({ color, label }: { color: string | null; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">
      {color && <span className="size-4 rounded-sm ring-1 ring-line" style={{ background: color }} aria-hidden />}
      {label}: <span className="font-mono">{color ?? 'tema del sitio'}</span>
    </span>
  )
}

// ---------------------------------------------------------------------------
// Pestañas
// ---------------------------------------------------------------------------

function HeaderTab({ objectName }: { objectName: string }) {
  const { design } = useD()
  const h = design.header
  const hasTitle = h.type === 'titulo' || h.type === 'titulo-logo'
  const hasLogo = headerHasLogo(h)
  const hc = resolveHeaderColors(design, resolveBlockColors(design.appearance))
  return (
    <div className="space-y-3">
      <Segmented
        path="header.type"
        label="Tipo de encabezado"
        options={[
          { value: 'titulo', label: 'Título' },
          { value: 'logo', label: 'Logo' },
          { value: 'titulo-logo', label: 'Título y logo' },
          { value: 'ninguno', label: 'Ninguno' },
        ]}
      />
      {h.type === 'ninguno' && <p className="text-xs text-ink-secondary">El bloque se muestra sin título ni logo. El sponsor, si está activo, va en su propia fila.</p>}
      {hasTitle && (
        <Group title="Título" open testId="group-title">
          <DText path="header.title.text" label="Texto" placeholder={objectName} maxLength={DESIGN_LIMITS.titleLength} hint="Vacío: se usa el que figura de ejemplo en el campo (el nombre del objeto o del módulo)." />
          <DToggle path="header.title.visible" label="Mostrar el título" />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <DSelect path="header.title.size" label="Tamaño" options={Object.entries(TITLE_SIZES).map(([value, v]) => ({ value: value as BlockDesign['header']['title']['size'], label: `${v.label} (${v.px} px)` }))} />
            <DSelect
              path="header.title.weight"
              label="Peso"
              options={[400, 500, 600, 700, 800, 900].map((w) => ({ value: w as BlockDesign['header']['title']['weight'], label: { 400: 'Normal', 500: 'Medio', 600: 'Seminegrita', 700: 'Negrita', 800: 'Extra', 900: 'Negra' }[w]! + ` (${w})` }))}
            />
          </div>
          <DToggle path="header.title.uppercase" label="Mayúsculas" />
          <Segmented path="header.alignment" label="Alineación" options={[...ALIGN_OPTIONS]} />
          <DSelect
            path="header.title.colorMode"
            label="Color del título"
            options={[
              { value: 'auto', label: 'Automático (según el fondo)' },
              { value: 'manual', label: 'Manual' },
            ]}
            hint={h.title.colorMode === 'auto' ? <Swatch color={hc.title} label="Se usa" /> : undefined}
          />
          {h.title.colorMode === 'manual' && <DColor path="header.title.color" label="Color manual del título" />}
        </Group>
      )}
      {hasLogo && (
        <Group title="Logo" open testId="group-logo">
          <DImage path="header.logo.src" label="Logo del bloque" hint="Recomendado: SVG. También PNG, WebP o JPG, hasta 200 KB. Los SVG con scripts o recursos externos se rechazan." />
          <DText path="header.logo.alt" label="Texto alternativo" maxLength={DESIGN_LIMITS.alt} hint="Describe el logo para lectores de pantalla." />
          <div className="grid grid-cols-2 gap-3">
            <DNumber path="header.logo.maxWidth" label="Ancho máximo" range={DESIGN_LIMITS.logoWidth} />
            <DNumber path="header.logo.maxHeight" label="Alto máximo" range={DESIGN_LIMITS.logoHeight} />
          </div>
          <p className="text-xs text-ink-secondary">El logo conserva su proporción y nunca supera estos tamaños.</p>
          {h.type === 'titulo-logo' && (
            <DSelect
              path="header.logoPosition"
              label="Orden"
              options={[
                { value: 'antes', label: 'Logo antes del título' },
                { value: 'despues', label: 'Logo después del título' },
              ]}
            />
          )}
          {h.type === 'logo' && <Segmented path="header.alignment" label="Alineación" options={[...ALIGN_OPTIONS]} />}
        </Group>
      )}
      {h.type !== 'ninguno' && (
        <Group title="Enlace del encabezado" testId="group-header-link">
          <LinkEditor path="header.link" />
          {h.link.kind !== 'ninguno' && headerHasTitle(h) && h.logo.src && hasLogo && (
            <DSelect
              path="header.linkTarget"
              label="Se aplica a"
              options={[
                { value: 'ambos', label: 'Título y logo' },
                { value: 'titulo', label: 'Solo el título' },
                { value: 'logo', label: 'Solo el logo' },
              ]}
            />
          )}
        </Group>
      )}
      {h.type !== 'ninguno' && (
        <Group title="Presentación" testId="group-header-layout">
          <Segmented
            path="header.verticalAlign"
            label="Alineación vertical"
            options={[
              { value: 'arriba', label: 'Arriba' },
              { value: 'centro', label: 'Centro' },
              { value: 'abajo', label: 'Abajo' },
            ]}
          />
          {h.type === 'titulo-logo' && (
            <DSelect
              path="header.distribution"
              label="Distribución del título y el logo"
              options={[
                { value: 'juntos', label: 'Juntos' },
                { value: 'extremos', label: 'En los extremos' },
              ]}
            />
          )}
          <div className="grid grid-cols-3 gap-2">
            <DNumber path="header.minHeight" label="Altura mín." range={DESIGN_LIMITS.headerMinHeight} />
            <DNumber path="header.paddingY" label="Relleno" range={DESIGN_LIMITS.headerPaddingY} />
            <DNumber path="header.gap" label="Separación" range={DESIGN_LIMITS.headerGap} />
          </div>
          <DToggle path="header.separator" label="Línea separadora inferior" />
          <DSelect
            path="header.backgroundMode"
            label="Fondo del encabezado"
            options={[
              { value: 'heredado', label: 'Heredado de la grilla' },
              { value: 'transparente', label: 'Transparente' },
              { value: 'personalizado', label: 'Personalizado' },
            ]}
          />
          {h.backgroundMode === 'personalizado' && <DColor path="header.backgroundColor" label="Color de fondo del encabezado" hint="El color del título se recalcula sobre este fondo." />}
        </Group>
      )}
      <ResetButton part="header" label="Restablecer encabezado" />
    </div>
  )
}

/** Un sponsor del grupo: plegable, con su logo, su enlace, visibilidad, orden y quitar. */
function SponsorCard({ index, total }: { index: number; total: number }) {
  const { design, errors, set } = useD()
  const confirm = useConfirm()
  const items = design.sponsor.items
  const it = items[index]
  const base = `sponsor.items.${index}`
  const errorCount = Object.keys(errors).filter((k) => k.startsWith(`${base}.`)).length
  // Abierto al crearlo (vacío); después lo controla quien edita. Editar los campos no lo cierra.
  const [open, setOpen] = useState(!it.name && !it.logo.src)
  const move = (delta: -1 | 1) => {
    const next = [...items]
    const [moved] = next.splice(index, 1)
    next.splice(index + delta, 0, moved)
    set('sponsor.items', next)
  }
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="group rounded-md ring-1 ring-line-soft" data-testid={`sponsor-card-${index}`}>
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md px-3 py-2 select-none hover:bg-hover [&::-webkit-details-marker]:hidden">
        <span className="inline-block text-ink-secondary transition-transform group-open:rotate-90" aria-hidden>
          ›
        </span>
        <span className="flex h-6 w-12 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-canvas">
          {it.logo.src ? <MediaImg src={it.logo.src} alt="" className="max-h-6 max-w-12 object-contain" /> : <span className="text-[10px] text-ink-secondary">sin logo</span>}
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">{it.name.trim() || `Sponsor ${index + 1}`}</span>
        {!it.visible && <span className="rounded-full bg-hover px-1.5 text-[11px] font-medium text-ink-secondary">oculto</span>}
        {errorCount > 0 && <span className="rounded-full bg-danger-soft px-1.5 text-[11px] font-semibold text-danger-ink">{errorCount}</span>}
      </summary>
      <div className="space-y-3 px-3 pt-1 pb-3">
        <DToggle path={`${base}.visible`} label="Mostrar este sponsor" />
        <DText path={`${base}.name`} label="Nombre interno" maxLength={DESIGN_LIMITS.sponsorName} hint="Para identificarlo en el CMS y en la medición de clics. No se muestra." />
        <DImage path={`${base}.logo.src`} label="Logo" hint="Recomendado: SVG. También PNG, WebP o JPG, hasta 200 KB." />
        <DText path={`${base}.logo.alt`} label="Texto alternativo" maxLength={DESIGN_LIMITS.alt} hint="Por ejemplo, el nombre de la marca." />
        <div className="grid grid-cols-2 gap-3">
          <DNumber path={`${base}.logo.maxWidth`} label="Ancho máximo" range={DESIGN_LIMITS.logoWidth} />
          <DNumber path={`${base}.logo.maxHeight`} label="Alto máximo" range={DESIGN_LIMITS.logoHeight} />
        </div>
        <LinkEditor path={`${base}.link`} sponsored />
        <div className="flex flex-wrap gap-2 border-t border-line-soft pt-3">
          <Button size="sm" onClick={() => move(-1)} disabled={index === 0} data-testid={`sponsor-up-${index}`} aria-label={`Subir ${it.name || `sponsor ${index + 1}`}`}>
            <ArrowUp className="size-3.5" aria-hidden /> Antes
          </Button>
          <Button size="sm" onClick={() => move(1)} disabled={index === total - 1} data-testid={`sponsor-down-${index}`} aria-label={`Bajar ${it.name || `sponsor ${index + 1}`}`}>
            <ArrowDown className="size-3.5" aria-hidden /> Después
          </Button>
          <Button
            size="sm"
            variant="danger"
            data-testid={`sponsor-delete-${index}`}
            onClick={async () => {
              const ok = await confirm({ title: 'Quitar sponsor', message: `Se quita “${it.name.trim() || `Sponsor ${index + 1}`}” de este bloque. Los demás sponsors, el encabezado y las noticias no cambian.`, confirmLabel: 'Quitar sponsor' })
              if (ok) set('sponsor.items', items.filter((x) => x.id !== it.id))
            }}
          >
            <Trash2 className="size-3.5" aria-hidden /> Quitar
          </Button>
        </div>
      </div>
    </details>
  )
}

function SponsorTab() {
  const { design, errors, set } = useD()
  const confirm = useConfirm()
  const s = design.sponsor
  const full = s.items.length >= DESIGN_LIMITS.sponsors
  return (
    <div className="space-y-3" data-testid="sponsor-tab">
      <Checkbox
        label="Mostrar sponsors en este bloque"
        checked={s.enabled}
        onChange={(e) => set('sponsor', { ...s, enabled: e.target.checked, items: e.target.checked && s.items.length === 0 ? [defaultSponsorItem(uid('spn'))] : s.items })}
        data-testid="bd-sponsor-enabled"
      />
      <p className="text-xs text-ink-secondary">Los sponsors son independientes del título y de las noticias: no ocupan columnas de la grilla.</p>
      {s.enabled && (
        <>
          <DText path="sponsor.label" label="Texto del grupo" placeholder="Patrocinado por" maxLength={DESIGN_LIMITS.sponsorLabel} hint="Opcional. Se muestra una vez, antes de los logos." />
          <section className="space-y-2" aria-label="Sponsors del bloque" data-testid="sponsor-items">
            <div className="flex items-baseline justify-between">
              <h4 className="text-[13px] font-semibold text-ink">Sponsors</h4>
              <span className="text-xs text-ink-secondary tabular-nums" data-testid="sponsor-count">
                {s.items.length} de {DESIGN_LIMITS.sponsors}
              </span>
            </div>
            {errors['sponsor.items'] && <p className="text-xs text-danger-ink">{errors['sponsor.items']}</p>}
            {s.items.map((it, i) => (
              <SponsorCard key={it.id} index={i} total={s.items.length} />
            ))}
            <Button size="sm" onClick={() => set('sponsor.items', [...s.items, defaultSponsorItem(uid('spn'))])} disabled={full} data-testid="sponsor-add" title={full ? `Hasta ${DESIGN_LIMITS.sponsors} sponsors por bloque` : undefined}>
              <Plus className="size-3.5" aria-hidden /> Agregar sponsor
            </Button>
            <p className="text-xs text-ink-secondary">Cada sponsor tiene su propio logo y su propio enlace (con rel=“sponsored”). Sin destino, el logo se muestra sin enlace. Los clics emiten un evento para medirlos más adelante.</p>
          </section>
          <Group title="Ubicación del grupo" open testId="group-sponsor-position">
            <DSelect
              path="sponsor.position"
              label="Posición"
              options={[
                { value: 'derecha', label: 'A la derecha del título o logo' },
                { value: 'izquierda', label: 'A la izquierda del encabezado' },
                { value: 'debajo', label: 'En una fila debajo del encabezado' },
                { value: 'oculto', label: 'Sin sponsors visibles' },
              ]}
              hint={s.position === 'derecha' || s.position === 'izquierda' ? 'En móvil pasan a una fila propia para no solaparse con el título. Si no entran, los logos bajan de línea.' : undefined}
            />
            <Segmented path="sponsor.alignment" label="Alineación en su fila" options={[...ALIGN_OPTIONS]} />
            <fieldset>
              <legend className="mb-1.5 text-[13px] font-semibold text-ink">Mostrar en</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <DToggle path="sponsor.devices.desktop" label="Escritorio" />
                <DToggle path="sponsor.devices.tablet" label="Tablet" />
                <DToggle path="sponsor.devices.mobile" label="Móvil" />
              </div>
            </fieldset>
          </Group>
          <Button
            size="sm"
            variant="danger"
            data-testid="sponsor-remove"
            onClick={async () => {
              const ok = await confirm({ title: 'Quitar todos los sponsors', message: 'Se borran todos los sponsors de este bloque (logos, enlaces y texto). Las noticias y el encabezado no cambian.', confirmLabel: 'Quitar todos' })
              if (ok) set('sponsor', defaultSponsor())
            }}
          >
            <Trash2 className="size-3.5" aria-hidden /> Quitar todos los sponsors
          </Button>
        </>
      )}
    </div>
  )
}

function DesignTabPanel({ siteBackground }: { siteBackground: string }) {
  const { design, set } = useD()
  const a = design.appearance
  const colors = resolveBlockColors(a, siteBackground)
  return (
    <div className="space-y-3">
      <Checkbox
        label="Color de fondo propio"
        checked={Boolean(a.backgroundColor)}
        onChange={(e) => set('appearance.backgroundColor', e.target.checked ? '#1f3a5f' : '')}
        data-testid="bd-appearance-hasBackground"
      />
      {a.backgroundColor ? <DColor path="appearance.backgroundColor" label="Color de fondo" /> : <p className="text-xs text-ink-secondary">Transparente: el bloque usa los colores del tema del sitio (General).</p>}
      {a.backgroundColor && (
        <div>
          <Checkbox label="Fondo a todo el ancho de la pantalla" checked={a.fullBleed} onChange={(e) => set('appearance.fullBleed', e.target.checked)} data-testid="bd-appearance-fullBleed" />
          <p className="mt-1 text-xs text-ink-secondary">En el sitio, si el bloque ocupa todo el ancho de la página: el color llega a los bordes y el contenido sigue en el contenedor.</p>
        </div>
      )}
      <DSelect
        path="appearance.textColorMode"
        label="Color del texto"
        options={[
          { value: 'auto', label: 'Automático (según el fondo)' },
          { value: 'claro', label: 'Texto claro (blanco)' },
          { value: 'oscuro', label: 'Texto oscuro (negro)' },
          { value: 'manual', label: 'Color manual' },
        ]}
      />
      {a.textColorMode === 'manual' && <DColor path="appearance.textColor" label="Color manual del texto" />}
      <DSelect
        path="appearance.linkColorMode"
        label="Color de los enlaces"
        options={[
          { value: 'auto', label: 'Igual que el texto (subrayado al pasar)' },
          { value: 'manual', label: 'Color manual' },
        ]}
      />
      {a.linkColorMode === 'manual' && <DColor path="appearance.linkColor" label="Color manual de los enlaces" />}
      <div className="space-y-1.5 rounded-md bg-canvas p-2.5" data-testid="contrast-report">
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          <Swatch color={colors.text} label="Texto" />
          <Swatch color={colors.textSecondary} label="Secundario" />
        </div>
        <ul className="space-y-0.5 text-xs">
          <ContrastLine label="Texto" ratio={colors.contrast.text} testId="contrast-text" />
          <ContrastLine label="Texto secundario" ratio={colors.contrast.secondary} testId="contrast-secondary" />
          <ContrastLine label="Enlaces" ratio={a.linkColorMode === 'manual' ? colors.contrast.link : null} testId="contrast-link" />
        </ul>
        {!colors.background && a.textColorMode !== 'auto' && <p className="text-xs text-ink-secondary">Sin fondo propio, el contraste se calcula con el fondo del sitio.</p>}
      </div>
      <Checkbox label="Borde" checked={Boolean(a.borderColor)} onChange={(e) => set('appearance.borderColor', e.target.checked ? '#d0d0d0' : '')} data-testid="bd-appearance-hasBorder" />
      {a.borderColor && <DColor path="appearance.borderColor" label="Color del borde" />}
      <div className="grid grid-cols-2 gap-3">
        <DNumber path="appearance.borderRadius" label="Radio de las esquinas" range={DESIGN_LIMITS.borderRadius} />
        <DNumber path="appearance.padding" label="Espaciado interno" range={DESIGN_LIMITS.padding} />
        <DNumber path="appearance.marginTop" label="Espacio arriba" range={DESIGN_LIMITS.margin} />
        <DNumber path="appearance.marginBottom" label="Espacio abajo" range={DESIGN_LIMITS.margin} />
      </div>
      <ResetButton part="appearance" label="Restablecer diseño" />
    </div>
  )
}

function ResponsiveTab({ config, onMode, bp, onBreakpoint }: { config: BlockLayoutConfig; onMode: (bp: 'tablet' | 'mobile', mode: ResponsiveMode) => void; bp: Breakpoint; onBreakpoint: (bp: Breakpoint) => void }) {
  const { design } = useD()
  const s = design.sponsor
  const icons = { desktop: Monitor, tablet: Tablet, mobile: Smartphone }
  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-semibold text-ink">Ver el bloque en</legend>
        <div className="flex gap-1">
          {(Object.keys(BREAKPOINTS) as Breakpoint[]).map((b) => {
            const Icon = icons[b]
            return (
              <Button key={b} size="sm" variant={bp === b ? 'primary' : 'secondary'} onClick={() => onBreakpoint(b)} aria-pressed={bp === b}>
                <Icon className="size-3.5" aria-hidden /> {BREAKPOINTS[b].label}
              </Button>
            )
          })}
        </div>
      </fieldset>
      {(['tablet', 'mobile'] as const).map((b) => (
        <Field key={b} label={`Noticias en ${BREAKPOINTS[b].label.toLowerCase()}`} htmlFor={`bd-mode-${b}`} hint={RESPONSIVE_MODES[config[b]].help}>
          <Select id={`bd-mode-${b}`} value={config[b]} onChange={(e) => onMode(b, e.target.value as ResponsiveMode)}>
            {(Object.keys(RESPONSIVE_MODES) as ResponsiveMode[]).map((m) => (
              <option key={m} value={m}>
                {RESPONSIVE_MODES[m].label}
              </option>
            ))}
          </Select>
        </Field>
      ))}
      <DToggle path="header.stackOnMobile" label="En móvil, título y logo uno debajo del otro" />
      <Notice tone="info">
        El encabezado se adapta al ancho disponible. En móvil, un sponsor ubicado a la derecha o a la izquierda pasa a una fila propia.
        {s.enabled && ` Sponsor visible en: ${(Object.keys(s.devices) as Breakpoint[]).filter((b) => s.devices[b]).map((b) => BREAKPOINTS[b].label.toLowerCase()).join(', ') || 'ningún tamaño'}.`}
      </Notice>
    </div>
  )
}

function ResetButton({ part, label }: { part: 'appearance' | 'header'; label: string }) {
  const { set } = useD()
  const confirm = useConfirm()
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={async () => {
        const ok = await confirm({ title: label, message: 'Se vuelven a los valores predeterminados de esta sección. Las noticias no cambian.', confirmLabel: 'Restablecer', tone: 'primary' })
        if (ok) set(part, part === 'appearance' ? defaultAppearance() : defaultHeader())
      }}
    >
      <RotateCcw className="size-3.5" aria-hidden /> {label}
    </Button>
  )
}

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------

interface BlockDesignPanelProps {
  tab: DesignTab
  design: BlockDesign
  errors: DesignErrors
  onChange: (design: BlockDesign) => void
  doc: LinkContext
  objectName: string
  siteBackground: string
  dirty: boolean
  onDiscard: () => void
  onSave?: () => void
  config: BlockLayoutConfig
  onMode: (bp: 'tablet' | 'mobile', mode: ResponsiveMode) => void
  bp: Breakpoint
  onBreakpoint: (bp: Breakpoint) => void
  /** Sin la barra de Descartar y Guardar (cuando la pantalla tiene su propio guardado, p. ej. Módulos). */
  hideFooter?: boolean
}

export function BlockDesignPanel({ tab, design, errors, onChange, doc, objectName, siteBackground, dirty, onDiscard, onSave, config, onMode, bp, onBreakpoint, hideFooter = false }: BlockDesignPanelProps) {
  const confirm = useConfirm()
  const set = (path: string, value: unknown) => onChange(setAt(structuredClone(design), path, value))
  const errorCount = Object.keys(errors).length
  return (
    <DesignCtx.Provider value={{ design, errors, set, doc }}>
      <div className="flex min-h-full flex-col">
        <div className="flex-1 space-y-3 p-4" data-testid={`design-tab-${tab}`}>
          {tab === 'encabezado' && <HeaderTab objectName={objectName} />}
          {tab === 'sponsor' && <SponsorTab />}
          {tab === 'diseno' && <DesignTabPanel siteBackground={siteBackground} />}
          {tab === 'responsive' && <ResponsiveTab config={config} onMode={onMode} bp={bp} onBreakpoint={onBreakpoint} />}
        </div>
        {!hideFooter && (
        <div className="sticky bottom-0 space-y-2 border-t border-line-soft bg-white p-3">
          <p className={`text-xs font-medium ${errorCount ? 'text-danger-ink' : dirty ? 'text-warning-ink' : 'text-success-ink'}`} role="status" data-testid="design-status">
            {errorCount ? `${errorCount} ${errorCount === 1 ? 'dato para revisar' : 'datos para revisar'} antes de guardar` : dirty ? 'Cambios sin guardar en el diseño de este bloque' : 'Diseño del bloque sin cambios'}
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={!dirty}
              data-testid="design-discard"
              onClick={async () => {
                const ok = await confirm({ title: 'Descartar cambios de diseño', message: 'El encabezado, el sponsor y el diseño de este bloque vuelven a lo último guardado. Las noticias y su distribución no cambian.', confirmLabel: 'Descartar' })
                if (ok) onDiscard()
              }}
            >
              <Undo2 className="size-3.5" aria-hidden /> Descartar
            </Button>
            {onSave && (
              <Button size="sm" variant="primary" disabled={!dirty} onClick={onSave} data-testid="design-save" title="Revisar y guardar los cambios de Portada">
                <Save className="size-3.5" aria-hidden /> Guardar
              </Button>
            )}
          </div>
        </div>
        )}
      </div>
    </DesignCtx.Provider>
  )
}
