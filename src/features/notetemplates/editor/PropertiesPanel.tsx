// Panel derecho del editor de plantillas: propiedades de la página, de la región o del elemento
// seleccionado. Cada cambio pasa por `apply` (una operación pura de model.ts) para tener deshacer.
import { useState } from 'react'
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react'
import { IconButton } from '../../../components/ui/Button'
import { useConfirm } from '../../../components/ui/confirmContext'
import { Checkbox, Field, Select, TextArea, TextInput } from '../../../components/ui/Field'
import type { BannerPosition } from '../../banners/types'
import { embedResult } from '../../contenidos/embeds'
import { useSelectionOptions } from '../../taxonomy/useSelectionOptions'
import { SelectionEditor } from '../../contenidos/SelectionEditor'
import type { Note } from '../../contenidos/types'
import { SYSTEM_FONTS } from '../../general/defaults'
import type { SiteSettings } from '../../general/types'
import { ELEMENT_TYPES, NEWS_PRESETS, type StyleKey } from '../catalog'
import {
  createRegion,
  duplicateElement,
  duplicateRegion,
  findElement,
  freeRegionCell,
  insertRegion,
  moveElement,
  moveRegion,
  RANGES,
  regionContainers,
  regionsInReadingOrder,
  removeElement,
  removeRegion,
  setRegionCell,
  updateElement,
  updateRegion,
} from '../model'
import { contrastIssues, resolvePage, resolveRegionColors, type ResolvedPage, type StyleSource } from '../styles'
import type { Align, Breakpoint, ElementInstance, ElementStyle, ImageRatio, ImageWidth, NewsPreset, NoteTemplate, PageStyles, RegionStyle, TemplateRegion } from '../types'
import { InheritColor, InheritNumber, InheritSelect, PanelGroup } from './StyleFields'
import { useModules } from '../../reutilizables/modulesStoreContext'
import { PlacementFields, type PlacementValue } from '../../reutilizables/PlacementFields'
import { BlockDesignPanel, type DesignTab } from '../../portada/BlockDesignPanel'
import { validateBlockDesign } from '../../portada/blockDesign'
import { GRID_COLUMNS } from '../../portada/catalog'
import { REGION_MAX_ROWS } from '../../portada/regionLayout'
import { usePortada } from '../../portada/portadaStoreContext'

export type Selection = { kind: 'page' } | { kind: 'region'; id: string } | { kind: 'element'; id: string }

interface Ctx {
  template: NoteTemplate
  apply: (fn: (t: NoteTemplate) => NoteTemplate, key?: string) => void
  select: (s: Selection) => void
  settings: SiteSettings
  positions: BannerPosition[]
  notes: Note[]
  sample: Note | null
  makeId: (prefix: string) => string
  isDefault: boolean
  openGridEditor?: (regionId: string) => void
}

const ALIGN_OPTIONS: Array<{ value: Align; label: string }> = [
  { value: 'left', label: 'Izquierda' },
  { value: 'center', label: 'Centro' },
  { value: 'right', label: 'Derecha' },
]
const BP_LABEL: Record<Breakpoint, string> = { desktop: 'Escritorio', tablet: 'Tablet', mobile: 'Móvil' }

function fontOptions(settings: SiteSettings) {
  return [
    ...Object.entries(SYSTEM_FONTS).map(([value, f]) => ({ value, label: f.label })),
    ...settings.typography.externalFonts.map((f) => ({ value: `ext:${f.id}`, label: `${f.family} (externa${f.enabled ? '' : ', desactivada'})` })),
  ]
}

function Visibility({ prefix, hidden, onChange }: { prefix: string; hidden: Breakpoint[]; onChange: (h: Breakpoint[]) => void }) {
  return (
    <fieldset>
      <legend className="mb-1 text-xs font-semibold text-ink-2">Se muestra en</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {(['desktop', 'tablet', 'mobile'] as Breakpoint[]).map((bp) => (
          <Checkbox key={bp} label={BP_LABEL[bp]} checked={!hidden.includes(bp)} onChange={(e) => onChange(e.target.checked ? hidden.filter((h) => h !== bp) : [...hidden, bp])} data-testid={`${prefix}-${bp}`} />
        ))}
      </div>
      {hidden.length === 3 && <p className="mt-1 text-xs text-warning-ink">Oculto en todos los tamaños: no se ve en ninguna pantalla.</p>}
    </fieldset>
  )
}

// ---------------------------------------------------------------------------
// Página
// ---------------------------------------------------------------------------

function PagePanel({ c }: { c: Ctx }) {
  const t = c.template
  const page = resolvePage(t.styles, c.settings)
  const set = <K extends keyof PageStyles>(key: K, v: PageStyles[K]) => c.apply((x) => ({ ...x, styles: { ...x.styles, [key]: v } }), `page-${key}`)
  const color = (key: keyof PageStyles & ('pageBg' | 'containerBg' | 'text' | 'textSecondary' | 'link' | 'border' | 'accent'), label: string) => (
    <InheritColor id={`pf-${key}`} label={label} value={t.styles[key]} inherited={page[key] as { value: string; from: StyleSource }} onChange={(v) => set(key, v)} />
  )
  const num = (key: keyof typeof RANGES.page, label: string, unit = 'px') => (
    <InheritNumber id={`pf-${key}`} label={label} unit={unit} value={t.styles[key] as number | undefined} inherited={page[key] as { value: number; from: StyleSource }} range={RANGES.page[key]} onChange={(v) => set(key, v)} />
  )
  const fonts = fontOptions(c.settings)
  const font = (key: 'headingFont' | 'bodyFont' | 'summaryFont' | 'metaFont', label: string) => (
    <InheritSelect id={`pf-${key}`} label={label} value={t.styles[key]} inherited={page[key]} options={fonts} onChange={(v) => set(key, v)} />
  )
  const issues = contrastIssues(t, c.settings).filter((i) => !i.targetId)
  return (
    <>
      <PanelGroup title="Plantilla">
        <Field label="Nombre" htmlFor="pf-name">
          <TextInput id="pf-name" data-testid="pf-name" value={t.name} maxLength={80} onChange={(e) => c.apply((x) => ({ ...x, name: e.target.value }), 'name')} />
        </Field>
        <Field label="Descripción" htmlFor="pf-description" hint={t.pageType === 'seccion' ? 'Opcional. Ayuda a elegirla desde Categorías.' : 'Opcional. Ayuda a elegirla desde una nota.'}>
          <TextArea id="pf-description" rows={2} value={t.description} maxLength={240} onChange={(e) => c.apply((x) => ({ ...x, description: e.target.value }), 'description')} />
        </Field>
        <p className="text-xs text-ink-secondary">Tipo de página: {t.pageType === 'seccion' ? 'sección (categoría)' : 'artículo (nota)'}.</p>
        <Checkbox label={c.isDefault ? 'Activa (la predeterminada siempre lo está)' : t.pageType === 'seccion' ? 'Activa: se puede elegir en las categorías' : 'Activa: se puede elegir en las notas'} checked={t.active} disabled={c.isDefault} onChange={(e) => c.apply((x) => ({ ...x, active: e.target.checked }))} data-testid="pf-active" />
      </PanelGroup>
      <PanelGroup title="Cabecera y pie del sitio" testId="pg-chrome">
        <p className="text-[11px] text-ink-secondary">La cabecera y el pie (de General) se muestran siempre, salvo que los deshabilites acá.</p>
        <Checkbox label="Mostrar cabecera del sitio" checked={t.showHeader} onChange={(e) => c.apply((x) => ({ ...x, showHeader: e.target.checked }))} data-testid="pf-show-header" />
        <Checkbox label="Mostrar pie del sitio" checked={t.showFooter} onChange={(e) => c.apply((x) => ({ ...x, showFooter: e.target.checked }))} data-testid="pf-show-footer" />
      </PanelGroup>
      <PanelGroup title="Regiones" testId="pg-regions">
        <p className="text-[11px] text-ink-secondary">En el orden en que se leen (fila y después columna). Elegí una para editarla (o hacé clic en su etiqueta en el lienzo).</p>
        <ol className="space-y-1">
          {regionsInReadingOrder(t).map((r, i) => {
            const n = regionContainers(r).reduce((sum, col) => sum + col.elements.length, 0)
            return (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => c.select({ kind: 'region', id: r.id })}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs ring-1 ring-line-soft ring-inset hover:bg-hover"
                  data-testid={`page-region-${i}`}
                >
                  <span className="w-4 text-right text-ink-secondary">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold text-ink">{r.name}</span>
                  <span className="shrink-0 text-ink-secondary">
                    {r.grid?.cells.length ?? 0} celdas · {n} {n === 1 ? 'elemento' : 'elementos'}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </PanelGroup>
      <PanelGroup title="Fondo y colores" testId="pg-colors">
        {color('pageBg', 'Fondo de la página (fuera del contenedor)')}
        {color('containerBg', 'Fondo del contenedor')}
        {color('text', 'Texto principal')}
        {color('textSecondary', 'Texto secundario')}
        {color('link', 'Enlaces')}
        {color('border', 'Bordes y separadores')}
        {color('accent', 'Acento (volanta, sección)')}
        {issues.map((i) => (
          <p key={i.where} className="rounded-md bg-warning-soft px-2.5 py-1.5 text-xs text-warning-ink" data-testid="pf-contrast-warning">
            Contraste {i.ratio.toLocaleString('es')}:1 (se recomienda 4,5:1): {i.where.toLowerCase()}. Podés guardarlo igual.
          </p>
        ))}
      </PanelGroup>
      <PanelGroup title="Tipografía">
        {font('headingFont', 'Fuente de títulos')}
        {font('bodyFont', 'Fuente del cuerpo')}
        {font('summaryFont', 'Fuente de la bajada')}
        {font('metaFont', 'Fuente de metadatos')}
        <div className="grid grid-cols-2 gap-3">
          {num('titleSize', 'Título: tamaño')}
          {num('titleWeight', 'Título: peso', '')}
          {num('titleLineHeight', 'Título: interlineado', '')}
          <InheritSelect id="pf-titleAlign" label="Título: alineación" value={t.styles.titleAlign} inherited={page.titleAlign} options={ALIGN_OPTIONS} onChange={(v) => set('titleAlign', v)} />
          {num('summarySize', 'Bajada: tamaño')}
          {num('summaryLineHeight', 'Bajada: interlineado', '')}
          {num('bodySize', 'Cuerpo: tamaño')}
          {num('bodyLineHeight', 'Cuerpo: interlineado', '')}
          {num('metaSize', 'Metadatos y epígrafes')}
        </div>
        <p className="text-[11px] text-ink-secondary">En tablet y móvil los tamaños de más de 20 px se reducen solos (90 % y 80 %).</p>
      </PanelGroup>
      <PanelGroup title="Layout y espaciado">
        <div className="grid grid-cols-2 gap-3">
          {num('contentMaxWidth', 'Ancho del contenedor')}
          {num('readingWidth', 'Ancho de lectura')}
          {num('columnGap', 'Separación de columnas')}
          {num('outerMargin', 'Margen lateral')}
          {num('regionGap', 'Entre regiones')}
          {num('elementGap', 'Entre elementos')}
        </div>
      </PanelGroup>
      <div className="border-t border-line-soft p-4">
        <button type="button" className="text-xs font-semibold text-primary hover:underline disabled:text-ink-muted disabled:no-underline" disabled={Object.keys(t.styles).length === 0} onClick={() => c.apply((x) => ({ ...x, styles: {} }))} data-testid="pf-reset-all">
          Restaurar todos los estilos de página (volver a heredar de General)
        </button>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Región
// ---------------------------------------------------------------------------

function RegionPanel({ c, region }: { c: Ctx; region: TemplateRegion }) {
  const confirm = useConfirm()
  const { data } = usePortada()
  const page = resolvePage(c.template.styles, c.settings)
  const colors = resolveRegionColors(page, {})
  const [designTab, setDesignTab] = useState<DesignTab>('encabezado')
  const [designBp, setDesignBp] = useState<Breakpoint>('desktop')
  const setStyle = <K extends keyof RegionStyle>(key: K, v: RegionStyle[K]) => c.apply((t) => updateRegion(t, region.id, { style: { ...region.style, [key]: v } }), `region-${region.id}-${key}`)
  const index = c.template.regions.findIndex((r) => r.id === region.id)
  const containers = regionContainers(region)
  const count = containers.reduce((n, col) => n + col.elements.length, 0)
  const issues = contrastIssues(c.template, c.settings).filter((i) => i.targetId === region.id)
  const grid = region.grid
  const isGrid = Boolean(grid)
  const designErrors = grid ? validateBlockDesign(grid.design, data) : {}
  return (
    <>
      <div className="flex items-center gap-1 px-4 py-2">
        <p className="min-w-0 flex-1 truncate text-sm font-bold text-ink">Región</p>
        <IconButton label="Subir región" disabled={index === 0} onClick={() => c.apply((t) => moveRegion(t, region.id, -1))} data-testid="region-up">
          <ArrowUp className="size-4" />
        </IconButton>
        <IconButton label="Bajar región" disabled={index === c.template.regions.length - 1} onClick={() => c.apply((t) => moveRegion(t, region.id, 1))} data-testid="region-down">
          <ArrowDown className="size-4" />
        </IconButton>
        <IconButton label="Duplicar región" onClick={() => c.apply((t) => duplicateRegion(t, region.id, c.makeId))} data-testid="region-duplicate">
          <Copy className="size-4" />
        </IconButton>
        <IconButton
          label="Eliminar región"
          data-testid="region-delete"
          onClick={async () => {
            if (count > 0) {
              const ok = await confirm({ title: 'Eliminar región', message: `La región “${region.name}” tiene ${count} ${count === 1 ? 'elemento' : 'elementos'}. Se eliminan con ella (podés deshacerlo antes de guardar).`, confirmLabel: 'Eliminar' })
              if (!ok) return
            }
            c.apply((t) => removeRegion(t, region.id))
            c.select({ kind: 'page' })
          }}
        >
          <Trash2 className="size-4" />
        </IconButton>
      </div>
      <PanelGroup title="Estructura">
        <Field label="Nombre" htmlFor="rf-name" hint="Solo para identificarla en el editor.">
          <TextInput id="rf-name" data-testid="rf-name" value={region.name} maxLength={60} onChange={(e) => c.apply((t) => updateRegion(t, region.id, { name: e.target.value }), `region-${region.id}-name`)} />
        </Field>
        <div>
          <p className="mb-1 text-xs font-semibold text-ink-2">Ubicación en la página</p>
          <p className="mb-2 text-[11px] text-ink-secondary">Grilla de 12 columnas, igual que Portada. En pantallas angostas las regiones se apilan en orden de lectura.</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ancho (columnas)" htmlFor="rf-w">
              <TextInput id="rf-w" data-testid="rf-w" type="number" min={1} max={GRID_COLUMNS} value={region.span} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && c.apply((t) => setRegionCell(t, region.id, { w: e.target.valueAsNumber }), `region-${region.id}-w`)} />
            </Field>
            <Field label="Alto (filas)" htmlFor="rf-h">
              <TextInput id="rf-h" data-testid="rf-h" type="number" min={1} max={REGION_MAX_ROWS} value={region.h} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && c.apply((t) => setRegionCell(t, region.id, { h: Math.min(REGION_MAX_ROWS, e.target.valueAsNumber) }), `region-${region.id}-h`)} />
            </Field>
            <Field label="Columna" htmlFor="rf-x">
              <TextInput id="rf-x" data-testid="rf-x" type="number" min={1} max={GRID_COLUMNS - region.span + 1} value={region.x + 1} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && c.apply((t) => setRegionCell(t, region.id, { x: e.target.valueAsNumber - 1 }), `region-${region.id}-x`)} />
            </Field>
            <Field label="Fila" htmlFor="rf-y">
              <TextInput id="rf-y" data-testid="rf-y" type="number" min={1} value={region.y + 1} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && c.apply((t) => setRegionCell(t, region.id, { y: e.target.valueAsNumber - 1 }), `region-${region.id}-y`)} />
            </Field>
          </div>
        </div>
        {grid ? (
          <div className="flex justify-start">
            <button
              type="button"
              className="text-xs font-semibold text-primary hover:underline"
              onClick={() => c.openGridEditor?.(region.id)}
              data-testid="rf-grid-open-editor"
            >
              Editar grilla
            </button>
          </div>
        ) : (
          <p className="text-[11px] text-ink-secondary">Esta región todavía no tiene celdas configuradas.</p>
        )}
        <Visibility prefix="rv" hidden={region.hidden} onChange={(h) => c.apply((t) => updateRegion(t, region.id, { hidden: h }))} />
      </PanelGroup>
      <PanelGroup title={isGrid ? 'Fondo y ancho de la región' : 'Estilo de la región'}>
        {c.template.pageType === 'articulo' && (
          <Checkbox
            label="Usar la imagen principal del artículo como fondo"
            checked={region.style.bgImageFrom === 'imagen-principal'}
            onChange={(e) => setStyle('bgImageFrom', e.target.checked ? 'imagen-principal' : undefined)}
            data-testid="rf-bgImageFrom-main"
          />
        )}
        <InheritColor id="rf-bg" label="Fondo" value={region.style.bg} inherited={colors.bg} onChange={(v) => setStyle('bg', v)} />
        <InheritColor id="rf-text" label="Texto" value={region.style.text} inherited={colors.text} onChange={(v) => setStyle('text', v)} />
        <InheritColor id="rf-textSecondary" label="Texto secundario" value={region.style.textSecondary} inherited={colors.textSecondary} onChange={(v) => setStyle('textSecondary', v)} />
        {issues.map((i) => (
          <p key={i.where} className="rounded-md bg-warning-soft px-2.5 py-1.5 text-xs text-warning-ink" data-testid="rf-contrast-warning">
            Contraste {i.ratio.toLocaleString('es')}:1 (se recomienda 4,5:1). Podés guardarlo igual.
          </p>
        ))}
        <div className="grid grid-cols-2 gap-3">
          <InheritNumber id="rf-paddingY" label="Relleno vertical" value={region.style.paddingY} inherited={{ value: 0, from: 'Sistema' }} range={RANGES.region.paddingY} onChange={(v) => setStyle('paddingY', v)} />
          <InheritNumber id="rf-paddingX" label="Relleno lateral" value={region.style.paddingX} inherited={{ value: 0, from: 'Sistema' }} range={RANGES.region.paddingX} onChange={(v) => setStyle('paddingX', v)} />
          <InheritNumber id="rf-elementGap" label="Entre elementos" value={region.style.elementGap} inherited={page.elementGap} range={RANGES.region.elementGap} onChange={(v) => setStyle('elementGap', v)} />
        </div>
        {isGrid && <p className="text-[11px] text-ink-secondary">La grilla interna del bloque se ajusta en las pestañas de Diseño. Acá definís el fondo exterior, la tipografía heredada y cómo ocupa el ancho.</p>}
        {c.template.pageType === 'articulo' && region.style.bgImageFrom === 'imagen-principal' && <p className="text-[11px] text-ink-secondary">Si la nota no tiene imagen principal, la región usa solo el color de fondo.</p>}
        <Checkbox label="Fondo a todo el ancho de la página" checked={region.style.fullBleed ?? false} onChange={(e) => setStyle('fullBleed', e.target.checked || undefined)} data-testid="rf-fullBleed" />
        <Field label="Ancho del contenido" htmlFor="rf-contentWidth">
          <Select id="rf-contentWidth" data-testid="rf-contentWidth" value={region.style.contentWidth ?? 'contenedor'} onChange={(e) => setStyle('contentWidth', e.target.value === 'completo' ? 'completo' : undefined)}>
            <option value="contenedor">El del contenedor</option>
            <option value="completo">Todo el ancho (borde a borde)</option>
          </Select>
        </Field>
      </PanelGroup>
      {isGrid ? (
        <>
          <div className="flex flex-wrap gap-1 border-t border-line-soft px-4 pt-3">
            {([
              ['encabezado', 'Encabezado'],
              ['sponsor', 'Sponsor'],
              ['diseno', 'Diseño'],
              ['responsive', 'Responsive'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`rounded px-2 py-1 text-xs font-semibold ${designTab === id ? 'bg-primary-soft text-primary' : 'text-ink-secondary hover:bg-hover hover:text-ink'}`}
                onClick={() => setDesignTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <BlockDesignPanel
            tab={designTab}
            design={grid!.design}
            errors={designErrors}
            onChange={(next) => c.apply((t) => updateRegion(t, region.id, { grid: { ...grid!, design: next } }), `region-${region.id}-design`)}
            doc={data}
            objectName={region.name}
            siteBackground={c.settings.theme.light.background}
            dirty={false}
            onDiscard={() => undefined}
            config={grid!.config}
            onMode={(bp, mode) => c.apply((t) => updateRegion(t, region.id, { grid: { ...grid!, config: { ...grid!.config, [bp]: mode } } }), `region-${region.id}-responsive-${bp}`)}
            bp={designBp}
            onBreakpoint={setDesignBp}
            hideFooter
          />
        </>
      ) : null}
      <div className="border-t border-line-soft p-4">
        <button
          type="button"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          data-testid="region-add-below"
          onClick={() => {
            const cell = freeRegionCell(c.template, 12)
            const r = createRegion('Región nueva', [12], c.makeId, { x: cell.x, y: cell.y, span: cell.w, h: cell.h })
            c.apply((t) => insertRegion(t, t.regions.length, r))
            c.select({ kind: 'region', id: r.id })
          }}
        >
          <Plus className="size-3.5" aria-hidden /> Agregar una región debajo
        </button>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// Elemento
// ---------------------------------------------------------------------------

function ElementConfigFields({ c, el }: { c: Ctx; el: ElementInstance }) {
  const { options } = useSelectionOptions()
  const cfg = el.config
  const set = (patch: Partial<typeof cfg>, key?: string) => c.apply((t) => updateElement(t, el.id, { config: { ...cfg, ...patch } }), key)
  const check = (k: 'showSection' | 'showAuthor' | 'showAuthorName' | 'showAuthorPhoto' | 'showDate' | 'showUpdated' | 'showReading' | 'ruled' | 'showCaption' | 'showCredit' | 'hashPrefix' | 'showDescription' | 'showImage' | 'showSubsections' | 'showPath' | 'includeSubsections' | 'showThumb' | 'showSummary' | 'loadMore' | 'showWhatsapp' | 'showFacebook' | 'showX' | 'showTelegram' | 'showCopy', label: string) => (
    <Checkbox label={label} checked={Boolean(cfg[k])} onChange={(e) => set({ [k]: e.target.checked })} data-testid={`ec-${k}`} />
  )
  switch (el.type) {
    case 'metadatos':
      return (
        <div className="space-y-1.5">
          {check('showAuthor', 'Autor')}
          {check('showAuthorName', 'Nombre del autor')}
          {check('showAuthorPhoto', 'Foto del autor')}
          {check('showDate', 'Fecha de publicación')}
          {check('showUpdated', 'Fecha de actualización')}
          {check('showReading', 'Tiempo de lectura')}
          {check('ruled', 'Con líneas arriba y abajo')}
        </div>
      )
    case 'imagen':
      return (
        <>
          <div className="space-y-1.5">
            {check('showCaption', 'Epígrafe (texto alternativo de la imagen)')}
            {check('showCredit', 'Crédito')}
          </div>
          <Field label="Ancho" htmlFor="ec-imageWidth" hint="Para que ocupe todo el ancho de la página, poné la región en “Todo el ancho”.">
            <Select id="ec-imageWidth" data-testid="ec-imageWidth" value={cfg.imageWidth} onChange={(e) => set({ imageWidth: e.target.value as ImageWidth })}>
              <option value="columna">El de su columna</option>
              <option value="lectura">El ancho de lectura</option>
            </Select>
          </Field>
          <Field label="Proporción" htmlFor="ec-imageRatio">
            <Select id="ec-imageRatio" data-testid="ec-imageRatio" value={cfg.imageRatio} onChange={(e) => set({ imageRatio: e.target.value as ImageRatio })}>
              <option value="16/9">16:9</option>
              <option value="3/2">3:2</option>
              <option value="4/3">4:3</option>
              <option value="1/1">1:1</option>
              <option value="original">Original</option>
            </Select>
          </Field>
        </>
      )
    case 'tags':
      return <p className="text-xs text-ink-secondary">Se muestra como chips de temas relacionados, sin prefijo.</p>
    case 'redes':
      return (
        <div className="space-y-1.5">
          <p className="text-xs text-ink-secondary">Iconos para compartir la nota. La dirección se arma con la nota que se está viendo.</p>
          {check('showWhatsapp', 'WhatsApp')}
          {check('showFacebook', 'Facebook')}
          {check('showX', 'X')}
          {check('showTelegram', 'Telegram')}
          {check('showCopy', 'Botón “Copiar enlace”')}
        </div>
      )
    case 'cabecera-sitio':
      return check('showSection', 'Mostrar la sección debajo del logo')
    case 'seccion-encabezado':
      return (
        <div className="space-y-1.5">
          <p className="text-xs text-ink-secondary">El nombre se muestra siempre (es el título de la página). Los datos salen de la categoría.</p>
          {check('showDescription', 'Descripción')}
          {check('showImage', 'Imagen de la categoría')}
          {check('showSubsections', 'Subsecciones (enlaces)')}
          {check('showPath', 'Ubicación (secciones superiores)')}
        </div>
      )
    case 'seccion-listado':
      return (
        <>
          <Field label="Título del bloque" htmlFor="ec-title" hint="Vacío: sin título.">
            <TextInput id="ec-title" data-testid="ec-title" value={cfg.title ?? ''} maxLength={80} onChange={(e) => set({ title: e.target.value }, `el-${el.id}-title`)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Presentación" htmlFor="ec-listStyle">
              <Select id="ec-listStyle" data-testid="ec-listStyle" value={cfg.listStyle ?? 'lista'} onChange={(e) => set({ listStyle: e.target.value as 'lista' | 'tarjetas' })}>
                <option value="lista">Lista</option>
                <option value="tarjetas">Tarjetas</option>
              </Select>
            </Field>
            {cfg.listStyle === 'tarjetas' && (
              <Field label="Tarjetas por fila" htmlFor="ec-cardColumns" hint="En columnas angostas, tablet y móvil se usan menos.">
                <Select id="ec-cardColumns" data-testid="ec-cardColumns" value={cfg.cardColumns ?? 3} onChange={(e) => set({ cardColumns: Number(e.target.value) as 2 | 3 | 4 })}>
                  {[2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Noticias por tanda" htmlFor="ec-pageSize" hint="Las primeras y las que suma “Ver más”.">
              <TextInput id="ec-pageSize" data-testid="ec-pageSize" type="number" min={RANGES.pageSize[0]} max={RANGES.pageSize[1]} value={cfg.pageSize ?? 10} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && set({ pageSize: Math.max(RANGES.pageSize[0], Math.min(RANGES.pageSize[1], e.target.valueAsNumber)) }, `el-${el.id}-pageSize`)} />
            </Field>
            <Field label="Saltear las primeras" htmlFor="ec-skip" hint="P. ej. si otra pieza ya muestra la más reciente.">
              <TextInput id="ec-skip" data-testid="ec-skip" type="number" min={RANGES.skip[0]} max={RANGES.skip[1]} value={cfg.skip ?? 0} onChange={(e) => Number.isInteger(e.target.valueAsNumber) && set({ skip: Math.max(RANGES.skip[0], Math.min(RANGES.skip[1], e.target.valueAsNumber)) }, `el-${el.id}-skip`)} />
            </Field>
          </div>
          <div className="space-y-1.5">
            {check('includeSubsections', 'Incluir las notas de las subsecciones')}
            {check('showThumb', 'Imagen')}
            {check('showSummary', 'Bajada')}
            {check('showDate', 'Fecha')}
            {check('showAuthor', 'Autor')}
            {check('loadMore', 'Botón “Ver más”')}
          </div>
          <p className="text-xs text-ink-secondary">Solo noticias publicadas, de la más reciente a la más antigua (motor de selección).</p>
        </>
      )
    case 'espacio':
      return (
        <Field label="Alto" htmlFor="ec-height">
          <TextInput id="ec-height" data-testid="ec-height" type="number" min={RANGES.height[0]} max={RANGES.height[1]} step={RANGES.height[2]} value={cfg.height ?? 24} onChange={(e) => Number.isFinite(e.target.valueAsNumber) && set({ height: e.target.valueAsNumber }, `el-${el.id}-height`)} />
        </Field>
      )
    case 'banner':
      return (
        <Field label="Posición publicitaria" htmlFor="ec-position" hint="Las posiciones se crean en Banners. El código no se ejecuta en el panel.">
          <Select id="ec-position" data-testid="ec-position" value={cfg.positionId ?? ''} onChange={(e) => set({ positionId: e.target.value })}>
            <option value="">Elegí una posición…</option>
            {c.positions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.enabled ? '' : ' · desactivada'}
              </option>
            ))}
          </Select>
        </Field>
      )
    case 'modulo':
      return <ElementModuleFields c={c} el={el} />
    case 'noticias': {
      const result = c.sample && cfg.selection ? embedResult({ id: el.id, type: cfg.preset ?? 'relacionadas', title: '', placement: 'parrafo', afterParagraph: 0, selection: cfg.selection, pinned: [], positionId: '' }, c.sample, c.notes) : null
      return (
        <>
          <Field label="Título del bloque" htmlFor="ec-title" hint="Vacío: sin título.">
            <TextInput id="ec-title" data-testid="ec-title" value={cfg.title ?? ''} maxLength={80} onChange={(e) => set({ title: e.target.value }, `el-${el.id}-title`)} />
          </Field>
          <Field label="Punto de partida" htmlFor="ec-preset" hint="Cambiarlo reemplaza los filtros por los de esa opción.">
            <Select id="ec-preset" data-testid="ec-preset" value={cfg.preset} onChange={(e) => {
              const preset = e.target.value as NewsPreset
              set({ preset, title: NEWS_PRESETS[preset].title, selection: NEWS_PRESETS[preset].selection() })
            }}>
              {(Object.keys(NEWS_PRESETS) as NewsPreset[]).map((p) => (
                <option key={p} value={p}>
                  {NEWS_PRESETS[p].label}
                </option>
              ))}
            </Select>
          </Field>
          {cfg.selection && (
            <SelectionEditor
              idPrefix="ec-sel"
              value={cfg.selection}
              onChange={(selection) => set({ selection }, `el-${el.id}-selection`)}
              options={options}
              context={{ section: 'La sección de la nota', author: 'El autor de la nota', tags: 'Los tags de la nota' }}
              modes={['automatico']}
              limitLabel="Cantidad de noticias"
            />
          )}
          {result && (
            <p className="rounded-md bg-canvas p-2 text-xs text-ink-secondary" data-testid="ec-result">
              Con la nota de ejemplo: {result.items.length} de {cfg.selection?.limit} {cfg.selection?.limit === 1 ? 'noticia' : 'noticias'}.
            </p>
          )}
        </>
      )
    }
    default:
      return <p className="text-xs text-ink-secondary">{ELEMENT_TYPES[el.type].description} No tiene opciones propias.</p>
  }
}

function ElementStyleFields({ c, el, page }: { c: Ctx; el: ElementInstance; page: ResolvedPage }) {
  const loc = findElement(c.template, el.id)
  const regionColors = resolveRegionColors(page, loc?.region.style ?? {})
  const allowed = new Set<StyleKey>(ELEMENT_TYPES[el.type].styles)
  const set = <K extends keyof ElementStyle>(key: K, v: ElementStyle[K]) => c.apply((t) => updateElement(t, el.id, { style: { ...el.style, [key]: v } }), `el-${el.id}-${key}`)
  const sys = (value: number) => ({ value, from: 'Sistema' as StyleSource })
  // Lo que hereda cada tamaño de letra depende del tipo (título, bajada, cuerpo…).
  const inheritedSize = el.type === 'titulo' ? page.titleSize : el.type === 'bajada' ? page.summarySize : el.type === 'cuerpo' ? page.bodySize : el.type === 'metadatos' ? page.metaSize : sys(16)
  const inheritedLh = el.type === 'titulo' ? page.titleLineHeight : el.type === 'bajada' ? page.summaryLineHeight : el.type === 'cuerpo' ? page.bodyLineHeight : sys(1.5)
  const inheritedWeight = el.type === 'titulo' ? page.titleWeight : sys(400)
  const inheritedAlign = el.type === 'titulo' ? page.titleAlign : { value: 'left' as Align, from: 'Sistema' as StyleSource }
  const n = (key: 'fontSize' | 'fontWeight' | 'lineHeight' | 'marginTop' | 'marginBottom' | 'padding' | 'borderWidth' | 'radius', label: string, inherited: { value: number; from: StyleSource }, unit = 'px') =>
    allowed.has(key) && <InheritNumber key={key} id={`ef-${key}`} label={label} unit={unit} value={el.style[key]} inherited={inherited} range={RANGES.element[key]} onChange={(v) => set(key, v)} />
  const issues = contrastIssues(c.template, c.settings).filter((i) => i.targetId === el.id)
  if (allowed.size === 0) return <p className="text-xs text-ink-secondary">Este elemento no tiene estilos propios.</p>
  return (
    <>
      {allowed.has('bg') && <InheritColor id="ef-bg" label="Fondo" value={el.style.bg} inherited={regionColors.bg} onChange={(v) => set('bg', v)} />}
      {allowed.has('text') && <InheritColor id="ef-text" label="Texto" value={el.style.text} inherited={regionColors.text} onChange={(v) => set('text', v)} />}
      {issues.map((i) => (
        <p key={i.where} className="rounded-md bg-warning-soft px-2.5 py-1.5 text-xs text-warning-ink" data-testid="ef-contrast-warning">
          Contraste {i.ratio.toLocaleString('es')}:1 (se recomienda 4,5:1). Podés guardarlo igual.
        </p>
      ))}
      {allowed.has('align') && (
        <InheritSelect id="ef-align" label={el.type === 'cuerpo' ? 'Ubicación de la columna de lectura' : 'Alineación'} value={el.style.align} inherited={inheritedAlign} options={ALIGN_OPTIONS} onChange={(v) => set('align', v)} />
      )}
      <div className="grid grid-cols-2 gap-3">
        {n('fontSize', 'Tamaño de letra', inheritedSize)}
        {n('fontWeight', 'Peso', inheritedWeight, '')}
        {n('lineHeight', 'Interlineado', inheritedLh, '')}
        {n('marginTop', 'Margen arriba', sys(0))}
        {n('marginBottom', 'Margen abajo', sys(0))}
        {n('padding', 'Relleno', sys(0))}
        {n('borderWidth', el.type === 'separador' ? 'Grosor de la línea' : 'Borde', sys(el.type === 'separador' ? 1 : 0))}
        {n('radius', 'Esquinas', sys(el.type === 'imagen' ? 4 : 0))}
      </div>
      {allowed.has('borderColor') && <InheritColor id="ef-borderColor" label={el.type === 'separador' ? 'Color de la línea' : 'Color del borde'} value={el.style.borderColor} inherited={page.border} onChange={(v) => set('borderColor', v)} />}
      {Object.keys(el.style).length > 0 && (
        <button type="button" className="text-xs font-semibold text-primary hover:underline" onClick={() => c.apply((t) => updateElement(t, el.id, { style: {} }))} data-testid="ef-reset-all">
          Volver a heredar todos los estilos de este elemento
        </button>
      )}
    </>
  )
}

function ElementPanel({ c, el }: { c: Ctx; el: ElementInstance }) {
  const page = resolvePage(c.template.styles, c.settings)
  const loc = findElement(c.template, el.id)
  if (!loc) return null
  const columns = c.template.regions.flatMap((r) => regionContainers(r).map((col, k) => ({ id: col.id, label: `${r.name} · celda ${k + 1}` })))
  return (
    <>
      <div className="flex items-center gap-1 px-4 py-2">
        <p className="min-w-0 flex-1 truncate text-sm font-bold text-ink" data-testid="el-panel-title">
          {ELEMENT_TYPES[el.type].label}
        </p>
        <IconButton label="Subir elemento" disabled={loc.index === 0} onClick={() => c.apply((t) => moveElement(t, el.id, loc.column.id, loc.index - 1))} data-testid="el-up">
          <ArrowUp className="size-4" />
        </IconButton>
        <IconButton label="Bajar elemento" disabled={loc.index === loc.column.elements.length - 1} onClick={() => c.apply((t) => moveElement(t, el.id, loc.column.id, loc.index + 2))} data-testid="el-down">
          <ArrowDown className="size-4" />
        </IconButton>
        <IconButton
          label="Duplicar elemento"
          data-testid="el-duplicate"
          onClick={() => {
            const id = c.makeId('el')
            c.apply((t) => duplicateElement(t, el.id, id))
            c.select({ kind: 'element', id })
          }}
        >
          <Copy className="size-4" />
        </IconButton>
        <IconButton
          label="Quitar elemento"
          data-testid="el-delete"
          onClick={() => {
            c.apply((t) => removeElement(t, el.id))
            c.select({ kind: 'region', id: loc.region.id })
          }}
        >
          <Trash2 className="size-4" />
        </IconButton>
      </div>
      <p className="px-4 pb-2 text-xs text-ink-secondary">En “{loc.region.name}”. Arrastralo en el lienzo para moverlo, o usá las flechas.</p>
      <PanelGroup title="Contenido">
        <ElementConfigFields c={c} el={el} />
      </PanelGroup>
      <PanelGroup title="Ubicación y visibilidad">
        <Field label="Mover a" htmlFor="el-move-to">
          <Select id="el-move-to" data-testid="el-move-to" value={loc.column.id} onChange={(e) => c.apply((t) => moveElement(t, el.id, e.target.value, Number.MAX_SAFE_INTEGER))}>
            {columns.map((col) => (
              <option key={col.id} value={col.id}>
                {col.label}
              </option>
            ))}
          </Select>
        </Field>
        <Visibility prefix="ev" hidden={el.hidden} onChange={(h) => c.apply((t) => updateElement(t, el.id, { hidden: h }))} />
      </PanelGroup>
      <PanelGroup title="Estilo del elemento">
        <ElementStyleFields c={c} el={el} page={page} />
      </PanelGroup>
    </>
  )
}

export function PropertiesPanel({ c, selection }: { c: Ctx; selection: Selection }) {
  const region = selection.kind === 'region' ? c.template.regions.find((r) => r.id === selection.id) : undefined
  const el = selection.kind === 'element' ? findElement(c.template, selection.id)?.element : undefined
  const crumbs: Array<{ label: string; s: Selection }> = [{ label: 'Página', s: { kind: 'page' } }]
  if (el) {
    const loc = findElement(c.template, el.id)!
    crumbs.push({ label: loc.region.name, s: { kind: 'region', id: loc.region.id } }, { label: ELEMENT_TYPES[el.type].label, s: selection })
  } else if (region) crumbs.push({ label: region.name, s: selection })
  return (
    <div data-testid="nt-properties">
      <nav aria-label="Selección" className="flex flex-wrap items-center gap-1 border-b border-line-soft px-4 py-2.5 text-xs">
        {crumbs.map((cr, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden className="text-ink-muted">›</span>}
            {i < crumbs.length - 1 ? (
              <button type="button" className="font-medium text-primary hover:underline" onClick={() => c.select(cr.s)} data-testid={`crumb-${i}`}>
                {cr.label}
              </button>
            ) : (
              <span className="font-semibold text-ink">{cr.label}</span>
            )}
          </span>
        ))}
      </nav>
      {el ? <ElementPanel key={el.id} c={c} el={el} /> : region ? <RegionPanel key={region.id} c={c} region={region} /> : <PagePanel c={c} />}
    </div>
  )
}

export type { Ctx as PropertiesContext }

/** Módulo reutilizable (ADR 0019): qué módulo y los ajustes de este lugar (se guardan al instante). */
function ElementModuleFields({ c, el }: { c: Ctx; el: ElementInstance }) {
  const { placementById, setOverrides } = useModules()
  const placement = placementById.get(el.id)
  const value: PlacementValue = { moduleId: placement?.moduleId ?? el.config.moduleId ?? '', overrides: placement?.overrides ?? {} }
  return (
    <>
      <PlacementFields
        idPrefix="ec-mod"
        value={value}
        scope="esta plantilla"
        onChange={(v) => {
          if (v.moduleId) void setOverrides(el.id, v.overrides, v.moduleId)
          if (v.moduleId !== (el.config.moduleId ?? '')) c.apply((t) => updateElement(t, el.id, { config: { ...el.config, moduleId: v.moduleId } }))
        }}
      />
      <p className="text-xs text-ink-secondary">Los ajustes de este lugar se guardan al instante; el elemento, al guardar la plantilla.</p>
    </>
  )
}
