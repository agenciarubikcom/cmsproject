import { ArrowLeft, Monitor, Play, Plus, Save, ShieldAlert, Smartphone, Square, Star, Tablet, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useBlocker, useNavigate, useParams } from 'react-router-dom'
import { Button, IconButton } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { Checkbox, Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { ImageInput } from '../../components/ui/ImageInput'
import { Notice } from '../../components/ui/Notice'
import { useToast } from '../../components/ui/toastContext'
import { uid } from '../../lib/ids'
import type { ImageRules } from '../../lib/imageSafety'
import { useSettings } from '../general/settingsStoreContext'
import { usePortada } from '../portada/portadaStoreContext'
import { safeExternalUrl } from '../portada/blockDesign'
import { BannerBoundary } from './BannerBoundary'
import { BannerSlot } from './BannerSlot'
import { useBanners } from './bannersStoreContext'
import { analyzeSnippet, CONTENT_LABEL, createPosition, DEVICE_LABEL, DEVICES, LIMITS, positionWarnings, SIZE_PRESETS, sizeLabel, uniqueKey, validatePosition } from './model'
import { positionUsage, usagePageNames } from './placement'
import { useAccess } from '../usuarios/usuariosStoreContext'
import { bannerRenderState } from './render'
import { SandboxFrame } from './runtime/SandboxFrame'
import type { BannerDevice, BannerPosition, BannerSize, BannerVariant } from './types'

const CREATIVE_RULES: ImageRules = { formats: ['png', 'jpeg', 'webp', 'gif', 'svg'], maxBytes: 500_000 }
const DEVICE_ICON = { desktop: Monitor, tablet: Tablet, mobile: Smartphone }
/** Ancho de la “pantalla” simulada en la vista previa del editor. */
const SCREEN_WIDTH: Record<BannerDevice, number> = { desktop: 1000, tablet: 768, mobile: 375 }

function Card({ title, children, testId, aside }: { title: string; children: ReactNode; testId?: string; aside?: ReactNode }) {
  return (
    <section className="space-y-4 rounded-lg border border-line-soft bg-white p-4 shadow-sm" data-testid={testId}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ink">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

function Segmented<T extends string>({ label, value, options, onChange, disabled, testId }: { label: string; value: T; options: Array<{ value: T; label: string; disabled?: boolean }>; onChange: (v: T) => void; disabled?: boolean; testId: string }) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1.5 text-[13px] font-semibold text-ink">{label}</legend>
      <div className="flex flex-wrap gap-1 rounded-md bg-hover p-0.5" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            data-testid={`${testId}-${o.value}`}
            className={`h-8 flex-1 rounded px-2.5 text-xs font-semibold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 ${value === o.value ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function SizeInputs({ value, onChange, idPrefix, allowZeroWidth = false, disabled }: { value: BannerSize; onChange: (s: BannerSize) => void; idPrefix: string; allowZeroWidth?: boolean; disabled?: boolean }) {
  const num = (raw: number, min: number) => (Number.isFinite(raw) ? Math.round(Math.min(LIMITS.size[1], Math.max(min, raw))) : min)
  return (
    <div className="flex items-center gap-2">
      <label className="sr-only" htmlFor={`${idPrefix}-w`}>
        Ancho
      </label>
      <TextInput id={`${idPrefix}-w`} type="number" min={allowZeroWidth ? 0 : 1} max={LIMITS.size[1]} value={value.width} disabled={disabled} onChange={(e) => onChange({ ...value, width: num(e.target.valueAsNumber, allowZeroWidth ? 0 : 1) })} className="w-24" data-testid={`${idPrefix}-w`} />
      <span className="text-ink-secondary" aria-hidden>
        ×
      </span>
      <label className="sr-only" htmlFor={`${idPrefix}-h`}>
        Alto
      </label>
      <TextInput id={`${idPrefix}-h`} type="number" min={1} max={LIMITS.size[1]} value={value.height} disabled={disabled} onChange={(e) => onChange({ ...value, height: num(e.target.valueAsNumber, 1) })} className="w-24" data-testid={`${idPrefix}-h`} />
      <span className="text-xs text-ink-secondary">px</span>
    </div>
  )
}

/** /banners/nueva y /banners/:bannerId · Editor de una posición publicitaria. */
export function BannerEditorPage() {
  const { bannerId } = useParams()
  const { positions } = useBanners()
  const isNew = bannerId === 'nueva'
  const original = isNew ? null : positions.find((p) => p.id === bannerId)
  // Una posición nueva se arma una sola vez (id estable mientras se edita).
  const [fresh] = useState(() => (isNew ? createPosition(uid('bnr'), uniqueKey('nueva-posicion', positions.map((p) => p.key)), 'Nueva posición', new Date().toISOString()) : null))
  if (!isNew && !original) return <Navigate to="/banners" replace />
  const start = original ?? fresh!
  return <Editor key={start.id} initial={start} isNew={isNew} />
}

function Editor({ initial, isNew }: { initial: BannerPosition; isNew: boolean }) {
  const { positions, savePosition } = useBanners()
  const { data } = usePortada()
  const { saved: settings } = useSettings()
  const { can } = useAccess()
  const canCode = can('banners.codigo')
  const confirm = useConfirm()
  const toast = useToast()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<BannerPosition>(initial)
  const [base, setBase] = useState<BannerPosition>(initial)
  const [device, setDevice] = useState<BannerDevice>('desktop')
  const [showErrors, setShowErrors] = useState(false)
  const [customSize, setCustomSize] = useState<BannerSize>({ width: 300, height: 600 })
  const [testAck, setTestAck] = useState(false)
  const [testRunning, setTestRunning] = useState(false)

  const dirty = isNew || JSON.stringify(draft) !== JSON.stringify(base)
  const errors = useMemo(() => validatePosition(draft, positions), [draft, positions])
  const warnings = positionWarnings(draft, settings.layout.breakpoints)
  const usage = usagePageNames(positionUsage(data, draft.id))
  const shownErrors = showErrors ? errors : {}
  const v = draft.variants[device]
  const vPath = `variants.${device}`
  const codeLocked = !canCode
  const originalHadCode = DEVICES.some((d) => initial.variants[d].contentType === 'codigo')

  // Salir con cambios sin guardar pide confirmación (salvo al navegar después de guardar o descartar).
  const savingRef = useRef(false)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !savingRef.current && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    void confirm({ title: 'Salir sin guardar', message: 'La posición tiene cambios sin guardar. Si salís, se pierden.', confirmLabel: 'Salir sin guardar' }).then((ok) => (ok ? blocker.proceed() : blocker.reset()))
  }, [blocker, confirm])

  const set = (patch: Partial<BannerPosition>) => setDraft((d) => ({ ...d, ...patch }))
  const setVariant = (patch: Partial<BannerVariant>) => {
    // Nunca se ejecuta código mientras se edita: cambiar el snippet detiene la prueba aislada.
    if (patch.code || patch.contentType) setTestRunning(false)
    setDraft((d) => ({ ...d, variants: { ...d.variants, [device]: { ...d.variants[device], ...patch } } }))
  }
  const setSizes = (sizes: BannerSize[]) => {
    // Si el espacio reservado era el del tamaño principal, lo acompaña.
    const followsMain = !v.sizes[0] || (v.reserve.width === v.sizes[0].width && v.reserve.height === v.sizes[0].height)
    setVariant({ sizes, ...(followsMain && sizes[0] ? { reserve: { ...sizes[0] } } : {}) })
  }
  const hasSize = (s: BannerSize) => v.sizes.some((x) => x.width === s.width && x.height === s.height)

  const save = async () => {
    setShowErrors(true)
    if (Object.keys(errors).length > 0) {
      toast.error('Revisá los campos marcados antes de guardar.')
      const bad = DEVICES.find((d) => Object.keys(errors).some((k) => k.startsWith(`variants.${d}.`)))
      if (bad) setDevice(bad)
      return
    }
    // Sin permiso de código: no se puede crear ni modificar código ejecutable (control simulado; el real va en el servidor).
    if (!canCode && DEVICES.some((d) => JSON.stringify(draft.variants[d].code) !== JSON.stringify(base.variants[d].code) || (draft.variants[d].contentType === 'codigo' && base.variants[d].contentType !== 'codigo'))) {
      toast.error('Tu perfil no puede crear ni modificar código publicitario.')
      return
    }
    savingRef.current = true
    const ok = await savePosition({ ...draft, name: draft.name.trim() })
    savingRef.current = false
    if (!ok) return
    toast.success(`Se guardó “${draft.name.trim()}”.`)
    setBase(draft)
    if (isNew) {
      savingRef.current = true
      navigate(`/banners/${draft.id}`, { replace: true })
    }
  }

  const discard = async () => {
    if (!dirty) return
    const ok = await confirm({ title: 'Descartar cambios', message: isNew ? 'La posición nueva no se guarda.' : 'Se vuelve a lo último guardado.', confirmLabel: 'Descartar' })
    if (!ok) return
    if (isNew) {
      savingRef.current = true
      navigate('/banners')
      return
    }
    setDraft(base)
    setShowErrors(false)
    setTestRunning(false)
  }

  const state = bannerRenderState(draft, null, device)
  const snippet = v.contentType === 'codigo' && v.code.provider === 'html' ? analyzeSnippet(v.code.code) : null
  const imageHref = v.image.url.trim() ? safeExternalUrl(v.image.url) : null
  const err = (path: string) => shownErrors[path]
  const deviceErrors = (d: BannerDevice) => Object.keys(shownErrors).filter((k) => k.startsWith(`variants.${d}.`)).length

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[1400px] space-y-4 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <Link to="/banners" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              <ArrowLeft className="size-4" aria-hidden /> Volver a Banners
            </Link>
            <h1 className="mt-1 truncate text-lg font-bold text-ink" data-testid="banner-editor-title">
              {isNew ? 'Nueva posición publicitaria' : draft.name || 'Sin nombre'}
            </h1>
            <p className="text-xs text-ink-secondary">
              Id interno <span className="font-mono">{draft.id}</span>
              {usage.length > 0 ? ` · se muestra en ${usage.join(', ')}` : ' · sin uso en páginas'}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <span role="status" className={`pb-2.5 text-xs font-medium ${dirty ? 'text-warning-ink' : 'text-success-ink'}`} data-testid="banner-status">
              {dirty ? (isNew ? 'Sin guardar' : 'Cambios sin guardar') : 'Guardado'}
            </span>
            <Button onClick={() => void discard()} disabled={!dirty} data-testid="banner-discard">
              <Undo2 className="size-4" aria-hidden /> Cancelar
            </Button>
            <Button variant="primary" onClick={() => void save()} disabled={!dirty} data-testid="banner-save">
              <Save className="size-4" aria-hidden /> Guardar
            </Button>
          </div>
        </div>

        {!canCode && (originalHadCode || v.contentType === 'codigo') && (
          <Notice tone="warning">
            Tu perfil no puede crear ni modificar código publicitario: los campos de código son de solo lectura. Podés cambiar el nombre, el estado, las imágenes y la ubicación.
          </Notice>
        )}

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,560px)]">
          <div className="min-w-0 space-y-4">
            <Card title="Datos generales">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nombre" htmlFor="bn-name" error={err('name')}>
                  <TextInput id="bn-name" value={draft.name} maxLength={LIMITS.name} onChange={(e) => set({ name: e.target.value })} aria-invalid={Boolean(err('name'))} data-testid="bn-name" />
                </Field>
                <Field label="Identificador" htmlFor="bn-key" error={err('key')} hint="Único y estable. Se usa en los id del sitio (p. ej. ad-home-superior).">
                  <TextInput id="bn-key" value={draft.key} maxLength={LIMITS.key} spellCheck={false} onChange={(e) => set({ key: e.target.value.toLowerCase() })} aria-invalid={Boolean(err('key'))} className="font-mono" data-testid="bn-key" />
                </Field>
                <Field label="Campaña o anunciante" htmlFor="bn-campaign" hint="Opcional, para identificarla internamente.">
                  <TextInput id="bn-campaign" value={draft.campaign} maxLength={LIMITS.campaign} onChange={(e) => set({ campaign: e.target.value })} />
                </Field>
                <Field label="Alineación predeterminada" htmlFor="bn-align" hint="Cada módulo Banner puede cambiarla.">
                  <Select id="bn-align" value={draft.align} onChange={(e) => set({ align: e.target.value as BannerPosition['align'] })} data-testid="bn-align">
                    <option value="izquierda">Izquierda</option>
                    <option value="centro">Centro</option>
                    <option value="derecha">Derecha</option>
                  </Select>
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Notas internas" htmlFor="bn-notes">
                    <TextArea id="bn-notes" rows={2} value={draft.notes} maxLength={LIMITS.notes} onChange={(e) => set({ notes: e.target.value })} />
                  </Field>
                </div>
                <Checkbox label="Posición activa (desactivada no se muestra en ninguna página, pero conserva su configuración)" checked={draft.enabled} onChange={(e) => set({ enabled: e.target.checked })} data-testid="bn-enabled" />
              </div>
            </Card>

            <Card title="Variantes por dispositivo" testId="variants-card" aside={<span className="text-[11px] text-ink-secondary">Breakpoints del sitio: tablet desde {settings.layout.breakpoints.tablet} px, escritorio desde {settings.layout.breakpoints.desktop} px</span>}>
              <div role="tablist" aria-label="Dispositivo" className="flex flex-wrap gap-1 rounded-md bg-hover p-0.5">
                {DEVICES.map((d) => {
                  const Icon = DEVICE_ICON[d]
                  const mode = draft.variants[d].mode
                  return (
                    <button
                      key={d}
                      type="button"
                      role="tab"
                      aria-selected={device === d}
                      onClick={() => setDevice(d)}
                      data-testid={`bn-device-${d}`}
                      className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded px-3 text-sm font-semibold ${device === d ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
                    >
                      <Icon className="size-4" aria-hidden /> {DEVICE_LABEL[d]}
                      <span className="text-[11px] font-normal text-ink-secondary">{mode === 'heredar' ? 'hereda' : mode === 'oculta' ? 'oculta' : 'propia'}</span>
                      {deviceErrors(d) > 0 && <span className="rounded-full bg-danger-soft px-1.5 text-[11px] text-danger-ink">{deviceErrors(d)}</span>}
                    </button>
                  )
                })}
              </div>

              {device !== 'desktop' && (
                <Segmented
                  label={`Qué se muestra en ${DEVICE_LABEL[device].toLowerCase()}`}
                  value={v.mode}
                  testId="bn-mode"
                  onChange={(mode) => setVariant(mode === 'propia' && v.mode !== 'propia' ? { ...structuredClone(draft.variants.desktop), mode } : { mode })}
                  disabled={codeLocked && (v.contentType === 'codigo' || draft.variants.desktop.contentType === 'codigo')}
                  options={[
                    { value: 'heredar', label: 'Igual que escritorio' },
                    { value: 'propia', label: 'Variante propia' },
                    { value: 'oculta', label: 'No mostrar' },
                  ]}
                />
              )}
              {warnings[device] && (
                <Notice tone="warning">
                  <span data-testid="bn-warning">{warnings[device]}</span>
                </Notice>
              )}

              {v.mode === 'propia' ? (
                <div className="space-y-4" data-testid={`variant-${device}`}>
                  <Segmented
                    label="Tipo de contenido"
                    value={v.contentType}
                    testId="bn-type"
                    onChange={(contentType) => setVariant({ contentType })}
                    options={[
                      { value: 'imagen', label: CONTENT_LABEL.imagen, disabled: codeLocked && v.contentType === 'codigo' },
                      { value: 'codigo', label: CONTENT_LABEL.codigo, disabled: codeLocked },
                    ]}
                  />

                  <fieldset className="space-y-2" disabled={codeLocked && v.contentType === 'codigo'}>
                    <legend className="mb-1 text-[13px] font-semibold text-ink">Tamaños admitidos</legend>
                    <div className="flex flex-wrap gap-1.5" aria-label="Presets de tamaño">
                      {SIZE_PRESETS.map((p) => {
                        const on = hasSize(p)
                        return (
                          <button
                            key={p.id}
                            type="button"
                            aria-pressed={on}
                            onClick={() => setSizes(on ? v.sizes.filter((s) => !(s.width === p.width && s.height === p.height)) : [...v.sizes, { width: p.width, height: p.height }].slice(0, LIMITS.sizesPerVariant))}
                            data-testid={`bn-preset-${p.id}`}
                            className={`rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset disabled:opacity-50 ${on ? 'bg-primary-soft text-primary ring-primary' : 'text-ink-2 ring-line-soft hover:bg-canvas'}`}
                          >
                            {p.label} <span className="tabular-nums">{p.width}×{p.height}</span>
                          </button>
                        )
                      })}
                    </div>
                    <ul className="space-y-1" data-testid="bn-sizes">
                      {v.sizes.map((s, i) => (
                        <li key={`${s.width}x${s.height}`} className="flex items-center gap-2 rounded-md bg-canvas px-2 py-1 text-sm">
                          <span className="flex-1 tabular-nums">{sizeLabel(s)}</span>
                          {i === 0 ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                              <Star className="size-3" aria-hidden /> Principal
                            </span>
                          ) : (
                            <Button size="sm" variant="ghost" onClick={() => setSizes([s, ...v.sizes.filter((_, j) => j !== i)])}>
                              Hacer principal
                            </Button>
                          )}
                          <IconButton label={`Quitar ${sizeLabel(s)}`} onClick={() => setSizes(v.sizes.filter((_, j) => j !== i))}>
                            <Trash2 className="size-4" />
                          </IconButton>
                        </li>
                      ))}
                    </ul>
                    {err(`${vPath}.sizes`) && <p className="text-xs text-danger-ink">{err(`${vPath}.sizes`)}</p>}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-ink-2">Tamaño personalizado</span>
                      <SizeInputs value={customSize} onChange={setCustomSize} idPrefix="bn-custom" />
                      <Button size="sm" onClick={() => !hasSize(customSize) && setSizes([...v.sizes, customSize].slice(0, LIMITS.sizesPerVariant))} disabled={hasSize(customSize) || v.sizes.length >= LIMITS.sizesPerVariant} data-testid="bn-custom-add">
                        <Plus className="size-3.5" aria-hidden /> Agregar
                      </Button>
                    </div>
                    <Checkbox label="Tamaño flexible (el proveedor adapta la creatividad al ancho disponible)" checked={v.fluid} onChange={(e) => setVariant({ fluid: e.target.checked })} data-testid="bn-fluid" />
                  </fieldset>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="mb-1.5 text-[13px] font-semibold text-ink">Espacio reservado</p>
                      <SizeInputs value={v.reserve} onChange={(reserve) => setVariant({ reserve })} idPrefix="bn-reserve" allowZeroWidth={v.fluid} disabled={codeLocked && v.contentType === 'codigo'} />
                      <p className={`mt-1 text-xs ${err(`${vPath}.reserve`) ? 'text-danger-ink' : 'text-ink-secondary'}`}>
                        {err(`${vPath}.reserve`) ?? 'Se reserva antes de cargar el anuncio para que la página no salte.'}
                        {v.sizes[0] && (v.reserve.width !== v.sizes[0].width || v.reserve.height !== v.sizes[0].height) && (
                          <button type="button" className="ml-1 font-medium text-primary underline" onClick={() => setVariant({ reserve: { ...v.sizes[0] } })}>
                            Usar el tamaño principal
                          </button>
                        )}
                      </p>
                    </div>
                    <Field label="Ancho máximo del espacio" htmlFor="bn-maxw" error={err(`${vPath}.maxWidth`)} hint="0 = sin límite. El contenedor puede ser más ancho: la creatividad conserva su tamaño y se alinea.">
                      <div className="flex items-center gap-2">
                        <TextInput id="bn-maxw" type="number" min={0} max={LIMITS.maxWidth[1]} value={v.maxWidth} onChange={(e) => setVariant({ maxWidth: Number.isFinite(e.target.valueAsNumber) ? Math.max(0, Math.round(e.target.valueAsNumber)) : 0 })} className="w-28" disabled={codeLocked && v.contentType === 'codigo'} />
                        <span className="text-xs text-ink-secondary">px</span>
                      </div>
                    </Field>
                  </div>

                  {v.contentType === 'imagen' ? (
                    <div className="space-y-4 border-t border-line-soft pt-4" data-testid="bn-image">
                      <ImageInput id={`bn-${device}-image`} label="Creatividad" value={v.image.src} onChange={(src) => setVariant({ image: { ...v.image, src } })} rules={CREATIVE_RULES} error={err(`${vPath}.image.src`)} hint="PNG, JPG, WebP, GIF o SVG (sin scripts), hasta 500 KB. Se muestra sin deformarse dentro del espacio reservado." />
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Texto alternativo" htmlFor="bn-alt" error={err(`${vPath}.image.alt`)}>
                          <TextInput id="bn-alt" value={v.image.alt} maxLength={LIMITS.alt} onChange={(e) => setVariant({ image: { ...v.image, alt: e.target.value } })} aria-invalid={Boolean(err(`${vPath}.image.alt`))} data-testid="bn-alt" />
                        </Field>
                        <Field label="URL de destino" htmlFor="bn-url" error={err(`${vPath}.image.url`)} hint={imageHref ? `Destino: ${imageHref}` : 'Opcional. Sin destino, la imagen no lleva enlace.'}>
                          <TextInput id="bn-url" value={v.image.url} placeholder="https://…" spellCheck={false} onChange={(e) => setVariant({ image: { ...v.image, url: e.target.value } })} aria-invalid={Boolean(err(`${vPath}.image.url`))} data-testid="bn-url" />
                        </Field>
                      </div>
                      <Checkbox label="Abrir en una pestaña nueva (rel=“sponsored noopener noreferrer”)" checked={v.image.newTab} onChange={(e) => setVariant({ image: { ...v.image, newTab: e.target.checked } })} />
                    </div>
                  ) : (
                    <div className="space-y-4 border-t border-line-soft pt-4" data-testid="bn-code">
                      <Field label="Proveedor" htmlFor="bn-provider" hint={v.code.provider === 'gpt' ? 'El adaptador carga gpt.js una sola vez, define el espacio con estos tamaños y lo muestra. No hace falta pegar código.' : 'HTML/JavaScript del proveedor o de publicidad directa.'}>
                        <Select id="bn-provider" value={v.code.provider} onChange={(e) => setVariant({ code: { ...v.code, provider: e.target.value as 'html' | 'gpt' } })} disabled={codeLocked} data-testid="bn-provider">
                          <option value="html">Código HTML/JavaScript</option>
                          <option value="gpt">Google Ad Manager (GPT)</option>
                        </Select>
                      </Field>
                      {v.code.provider === 'gpt' ? (
                        <Field label="Ruta de la unidad publicitaria" htmlFor="bn-adunit" error={err(`${vPath}.code.adUnitPath`)} hint="Formato /código-de-red/unidad. Los tamaños admitidos de arriba se registran en el espacio.">
                          <TextInput id="bn-adunit" value={v.code.adUnitPath} placeholder="/1234567/home_superior" spellCheck={false} readOnly={codeLocked} onChange={(e) => setVariant({ code: { ...v.code, adUnitPath: e.target.value } })} aria-invalid={Boolean(err(`${vPath}.code.adUnitPath`))} className="font-mono" data-testid="bn-adunit" />
                        </Field>
                      ) : (
                        <Field
                          label="Código del proveedor"
                          htmlFor="bn-snippet"
                          error={err(`${vPath}.code.code`)}
                          aside={<span className="text-[11px] text-ink-secondary tabular-nums">{v.code.code.length}/{LIMITS.code}</span>}
                        >
                          <TextArea
                            id="bn-snippet"
                            rows={9}
                            value={v.code.code}
                            maxLength={LIMITS.code}
                            spellCheck={false}
                            readOnly={codeLocked}
                            onChange={(e) => setVariant({ code: { ...v.code, code: e.target.value } })}
                            aria-invalid={Boolean(err(`${vPath}.code.code`))}
                            className="font-mono text-xs"
                            data-testid="bn-snippet"
                          />
                        </Field>
                      )}
                      <div className="space-y-1.5 rounded-md bg-canvas p-3 text-xs text-ink-2" data-testid="bn-execution">
                        <p className="flex items-center gap-1.5 font-semibold text-ink">
                          <ShieldAlert className="size-4" aria-hidden /> Qué se guarda y qué se ejecuta
                        </p>
                        <p>
                          <strong>Se guarda:</strong> {v.code.provider === 'gpt' ? 'la ruta de la unidad y los tamaños.' : 'el código exactamente como lo pegaste (sin cambios).'}
                        </p>
                        <p>
                          <strong>En el panel:</strong> nunca se ejecuta. La vista previa muestra un marcador con el espacio reservado.
                        </p>
                        <p>
                          <strong>En el sitio público:</strong>{' '}
                          {v.code.provider === 'gpt'
                            ? 'el adaptador de Ad Manager carga la librería una sola vez y gestiona el espacio. Corre en el contexto de la página: es un proveedor confiable por decisión explícita.'
                            : 'dentro de un iframe aislado (sandbox, sin acceso a la página, a las cookies del sitio ni al CMS), con el tamaño reservado y solo con consentimiento de cookies.'}
                        </p>
                        {snippet && v.code.code.trim() && (
                          <ul className="list-disc space-y-0.5 pl-5" data-testid="bn-snippet-summary">
                            <li>{snippet.externalScripts.length > 0 ? `Scripts externos: ${snippet.externalScripts.map((s) => { try { return new URL(s, 'https://x.invalid').host } catch { return s } }).join(', ')}` : 'Sin scripts externos'}</li>
                            <li>Scripts en línea: {snippet.inlineScripts}</li>
                            {snippet.iframes > 0 && <li>Iframes propios: {snippet.iframes}</li>}
                            {snippet.mentionsGpt && <li className="text-warning-ink">Parece código de Google Ad Manager: conviene elegir el proveedor “Google Ad Manager (GPT)”, que no necesita el snippet.</li>}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="rounded-md bg-canvas p-3 text-sm text-ink-secondary" data-testid={`variant-${device}`}>
                  {v.mode === 'heredar' ? `En ${DEVICE_LABEL[device].toLowerCase()} se muestra la variante de escritorio.` : `En ${DEVICE_LABEL[device].toLowerCase()} esta posición no muestra nada (no reserva espacio).`}
                </p>
              )}
            </Card>
          </div>

          <div className="min-w-0 space-y-4 xl:sticky xl:top-0">
            <Card title="Vista previa" testId="bn-preview" aside={<span className="text-[11px] text-ink-secondary">No ejecuta código</span>}>
              <div className="flex gap-1" role="group" aria-label="Dispositivo de la vista previa">
                {DEVICES.map((d) => {
                  const Icon = DEVICE_ICON[d]
                  return (
                    <Button key={d} size="sm" variant={device === d ? 'primary' : 'secondary'} onClick={() => setDevice(d)} aria-pressed={device === d}>
                      <Icon className="size-3.5" aria-hidden /> {DEVICE_LABEL[d]}
                    </Button>
                  )
                })}
              </div>
              <div className="overflow-hidden rounded-md bg-canvas p-3 ring-1 ring-line-soft">
                <div className="mx-auto rounded bg-site-bg p-2" style={{ width: `min(100%, ${SCREEN_WIDTH[device]}px)` }} data-testid="bn-screen">
                  <p className="mb-1 text-[10px] text-ink-secondary">
                    {DEVICE_LABEL[device]} · {SCREEN_WIDTH[device]} px (escalado)
                  </p>
                  {state.kind === 'visible' ? (
                    <BannerBoundary positionId={draft.id} provider={v.code.provider}>
                      <BannerSlot state={state} device={device} testId="bn-preview-slot" />
                    </BannerBoundary>
                  ) : (
                    <p className="rounded bg-hover px-3 py-6 text-center text-xs text-ink-secondary" data-testid="bn-preview-hidden">
                      {state.reason}
                    </p>
                  )}
                </div>
              </div>
              {state.kind === 'visible' && (
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs" data-testid="bn-preview-info">
                  <dt className="text-ink-secondary">Posición</dt>
                  <dd className="text-ink">
                    {draft.name} <span className="font-mono text-ink-secondary">({draft.key})</span>
                  </dd>
                  <dt className="text-ink-secondary">Contenido</dt>
                  <dd className="text-ink">
                    {CONTENT_LABEL[state.variant.contentType]}
                    {state.variant.contentType === 'codigo' && (state.variant.code.provider === 'gpt' ? ' · Ad Manager' : ' · HTML')}
                  </dd>
                  <dt className="text-ink-secondary">Espacio</dt>
                  <dd className="text-ink tabular-nums">
                    {state.reserve.width || 'flexible'}×{state.reserve.height} px · admite {state.variant.sizes.map(sizeLabel).join(', ') || 'flexible'}
                  </dd>
                  <dt className="text-ink-secondary">Dispositivo</dt>
                  <dd className="text-ink">
                    {DEVICE_LABEL[device]}
                    {state.inherited && ' (hereda de escritorio)'}
                  </dd>
                  <dt className="text-ink-secondary">Alineación</dt>
                  <dd className="text-ink">{state.align}</dd>
                </dl>
              )}
            </Card>

            {state.kind === 'visible' && state.variant.contentType === 'codigo' && state.variant.code.provider === 'html' && canCode && (
              <Card title="Prueba aislada (opcional)" testId="bn-sandbox">
                <Notice tone="warning">
                  Ejecuta el código de terceros dentro de un iframe aislado (sandbox sin acceso al CMS, a sus datos ni a la navegación). Está apagada por defecto y se detiene si cambiás el código. Los dominios externos pueden no responder desde acá.
                </Notice>
                {!testRunning ? (
                  <div className="space-y-2">
                    <Checkbox label="Entiendo que se va a ejecutar código de terceros" checked={testAck} onChange={(e) => setTestAck(e.target.checked)} data-testid="bn-sandbox-ack" />
                    <Button onClick={() => setTestRunning(true)} disabled={!testAck || !state.variant.code.code.trim() || Boolean(errors[`variants.${device}.code.code`])} data-testid="bn-sandbox-run">
                      <Play className="size-4" aria-hidden /> Ejecutar prueba aislada
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <SandboxFrame code={state.variant.code.code} width={state.reserve.width} height={state.reserve.height} title={`Prueba aislada: ${draft.name}`} />
                    <Button onClick={() => setTestRunning(false)} data-testid="bn-sandbox-stop">
                      <Square className="size-4" aria-hidden /> Detener prueba
                    </Button>
                  </div>
                )}
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
