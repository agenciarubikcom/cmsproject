// Selector de Google Fonts (ADR 0013). El catálogo son solo nombres: no se descarga ninguna fuente
// para listarlas. La muestra descarga únicamente la familia elegida en la lista, en los pesos
// marcados y solo con las letras del texto de muestra. Al agregarla, General la carga solo si está
// activa y asignada a algún uso.
import { Check, Search, WifiOff } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../../components/ui/Button'
import { Checkbox, Select, TextInput } from '../../../components/ui/Field'
import { Modal } from '../../../components/ui/Modal'
import { Notice } from '../../../components/ui/Notice'
import { FONT_ROLES } from '../defaults'
import type { FontRole } from '../types'
import { defaultWeights, GOOGLE_CATEGORIES, googlePreviewUrl, SAMPLE_TEXT, searchFamilies, type GoogleCategory, type GoogleFamily } from './model'
import { useGoogleCatalog, useSampleReady } from './useGoogleCatalog'

const PAGE = 60
const CATEGORY_LABEL = Object.fromEntries(GOOGLE_CATEGORIES.map((c) => [c.value, c.label])) as Record<GoogleCategory, string>

export interface GoogleFontChoice {
  family: GoogleFamily
  weights: number[]
  italic: boolean
  role: FontRole | ''
}

export function GoogleFontsPicker({ onClose, onAdd, added, headingWeight }: { onClose: () => void; onAdd: (choice: GoogleFontChoice) => void; added: string[]; headingWeight: number }) {
  const state = useGoogleCatalog()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<GoogleCategory | ''>('')
  const [limit, setLimit] = useState(PAGE)
  const [picked, setPicked] = useState<GoogleFamily | null>(null)
  const [weights, setWeights] = useState<number[]>([])
  const [italic, setItalic] = useState(false)
  const [role, setRole] = useState<FontRole | ''>('')
  const addedSet = new Set(added.map((f) => f.toLowerCase()))

  const results = useMemo(() => (state.status === 'listo' ? searchFamilies(state.catalog.families, query, category ? [category] : []) : []), [state, query, category])
  const shown = results.slice(0, limit)

  const pick = (f: GoogleFamily) => {
    setPicked(f)
    // Normal y negrita (o los más cercanos), más el peso de los titulares si la familia lo tiene.
    const base = defaultWeights(f.weights)
    setWeights(f.weights.includes(headingWeight) && !base.includes(headingWeight) ? [...base, headingWeight].sort((a, b) => a - b) : base)
    setItalic(false)
  }

  // Muestra: una sola hoja (la familia elegida), solo con las letras del texto de muestra.
  const previewUrl = picked ? googlePreviewUrl(picked.family, weights.length ? weights : [picked.weights[0]]) : null
  const [sheet, setSheet] = useState<{ url: string; status: 'ok' | 'error' } | null>(null)
  const sheetStatus = previewUrl && sheet?.url === previewUrl ? sheet.status : 'cargando'
  useEffect(() => {
    if (!previewUrl) return
    const t = window.setTimeout(() => setSheet((s) => (s?.url === previewUrl ? s : { url: previewUrl, status: 'error' })), 8000)
    return () => window.clearTimeout(t)
  }, [previewUrl])
  const previewWeights = weights.length ? weights : picked ? [picked.weights[0]] : []
  const sample = useSampleReady(picked?.family ?? null, previewWeights, SAMPLE_TEXT, sheetStatus)

  const already = picked ? addedSet.has(picked.family.toLowerCase()) : false

  return (
    <Modal
      open
      width="xl"
      title="Agregar desde Google Fonts"
      subtitle={state.status === 'listo' ? `${state.catalog.families.length} familias con alfabeto latino` : undefined}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" disabled={!picked || weights.length === 0 || already} onClick={() => picked && onAdd({ family: picked, weights, italic, role })} data-testid="gf-add">
            {already ? 'Ya está agregada' : picked ? `Agregar ${picked.family}` : 'Elegí una familia'}
          </Button>
        </>
      }
    >
      {previewUrl &&
        createPortal(
          <link
            key={previewUrl}
            rel="stylesheet"
            href={previewUrl}
            crossOrigin="anonymous"
            referrerPolicy="no-referrer"
            data-font-source="muestra"
            onLoad={() => setSheet({ url: previewUrl, status: 'ok' })}
            onError={() => setSheet({ url: previewUrl, status: 'error' })}
          />,
          document.head,
        )}
      <div className="grid min-h-[420px] gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]" data-testid="gf-picker">
        {/* Lista */}
        <div className="flex min-h-0 flex-col gap-2">
          <div className="flex gap-2">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Buscar familia</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-secondary" aria-hidden />
              <TextInput
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setLimit(PAGE)
                }}
                placeholder="Buscar: Merriweather, Roboto…"
                className="pl-9"
                data-testid="gf-search"
                autoFocus
              />
            </label>
            <Select
              aria-label="Categoría"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as GoogleCategory | '')
                setLimit(PAGE)
              }}
              className="w-40! shrink-0"
              data-testid="gf-category"
            >
              <option value="">Todas</option>
              {GOOGLE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </div>
          {state.status === 'cargando' && (
            <p className="py-6 text-center text-sm text-ink-secondary" role="status">
              Cargando el catálogo…
            </p>
          )}
          {state.status === 'error' && <Notice tone="warning">No se pudo cargar el catálogo de fuentes. Probá de nuevo.</Notice>}
          {state.status === 'listo' && (
            <>
              <p className="text-xs text-ink-secondary" aria-live="polite" data-testid="gf-count">
                {results.length === 0 ? 'Ninguna familia coincide.' : `${results.length} ${results.length === 1 ? 'familia' : 'familias'}`}
              </p>
              <ul className="max-h-[360px] min-h-0 flex-1 divide-y divide-line-soft overflow-y-auto rounded-md ring-1 ring-line-soft" aria-label="Familias" data-testid="gf-list">
                {shown.map((f) => {
                  const isAdded = addedSet.has(f.family.toLowerCase())
                  const active = picked?.family === f.family
                  return (
                    <li key={f.family}>
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => pick(f)}
                        className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm ${active ? 'bg-primary-soft font-semibold text-primary' : 'text-ink hover:bg-hover'}`}
                        data-testid="gf-option"
                        data-family={f.family}
                      >
                        <span className="truncate">{f.family}</span>
                        <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-normal text-ink-secondary">
                          {isAdded && (
                            <span className="inline-flex items-center gap-0.5 text-success-ink">
                              <Check className="size-3" aria-hidden /> agregada
                            </span>
                          )}
                          {CATEGORY_LABEL[f.category]} · {f.weights.length} {f.weights.length === 1 ? 'peso' : 'pesos'}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              {results.length > shown.length && (
                <Button size="sm" variant="ghost" onClick={() => setLimit((l) => l + PAGE)} data-testid="gf-more">
                  Mostrar {Math.min(PAGE, results.length - shown.length)} más ({results.length - shown.length} restantes)
                </Button>
              )}
            </>
          )}
        </div>

        {/* Muestra y opciones */}
        <div className="flex min-w-0 flex-col gap-3 rounded-lg bg-canvas p-4" aria-live="polite">
          {!picked ? (
            <p className="m-auto max-w-xs text-center text-sm text-ink-secondary">
              Elegí una familia para ver la muestra. Para listarlas no se descarga ninguna fuente.
            </p>
          ) : (
            <>
              <div>
                <p className="text-base font-bold text-ink">{picked.family}</p>
                <p className="text-xs text-ink-secondary">
                  {CATEGORY_LABEL[picked.category]} · pesos {picked.weights.join(', ')}
                  {picked.italic ? ' · con itálicas' : ''}
                </p>
              </div>
              <div className="space-y-2 rounded-md bg-white p-3 ring-1 ring-line-soft" data-testid="gf-sample" data-state={sample}>
                {sample === 'sin-conexion' && (
                  <p className="flex items-center gap-1.5 text-xs text-warning-ink">
                    <WifiOff className="size-3.5" aria-hidden /> No se pudo descargar la muestra (¿sin conexión?). Se ve con la fuente de respaldo.
                  </p>
                )}
                {sample === 'cargando' && <p className="text-xs text-ink-secondary">Descargando la muestra…</p>}
                {previewWeights.map((w) => (
                  <p key={w} style={{ fontFamily: `"${picked.family}", system-ui, sans-serif`, fontWeight: w }} className="text-lg leading-snug text-ink" data-weight={w}>
                    <span className="mr-2 align-middle font-sans text-[10px] font-semibold text-ink-secondary">{w}</span>
                    {SAMPLE_TEXT}
                  </p>
                ))}
              </div>
              <fieldset>
                <legend className="mb-1 text-[13px] font-semibold text-ink">Pesos que se descargan</legend>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {picked.weights.map((w) => (
                    <Checkbox
                      key={w}
                      label={String(w)}
                      checked={weights.includes(w)}
                      onChange={(e) => setWeights((prev) => (e.target.checked ? [...prev, w].sort((a, b) => a - b) : prev.filter((x) => x !== w)))}
                      data-testid={`gf-weight-${w}`}
                    />
                  ))}
                </div>
                <p className="mt-1 text-xs text-ink-secondary">{weights.length === 0 ? 'Elegí al menos un peso.' : 'Menos pesos, menos peso de página.'}</p>
              </fieldset>
              {picked.italic && <Checkbox label="Incluir itálicas" checked={italic} onChange={(e) => setItalic(e.target.checked)} data-testid="gf-italic" />}
              <label className="block">
                <span className="mb-1 block text-[13px] font-semibold text-ink">Usarla para</span>
                <Select value={role} onChange={(e) => setRole(e.target.value as FontRole | '')} data-testid="gf-role">
                  <option value="">Ningún uso todavía (no se descarga)</option>
                  {FONT_ROLES.map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.label}
                    </option>
                  ))}
                </Select>
              </label>
            </>
          )}
          <p className="mt-auto text-[11px] leading-relaxed text-ink-secondary">
            Al ver una muestra o usar una fuente de Google, el navegador se conecta a los servidores de Google (fonts.googleapis.com y fonts.gstatic.com).
            {state.status === 'listo' && ` Catálogo: ${state.catalog.version ? `versión ${state.catalog.version}, ` : ''}${state.catalog.generatedAt}.`}
          </p>
        </div>
      </div>
    </Modal>
  )
}
