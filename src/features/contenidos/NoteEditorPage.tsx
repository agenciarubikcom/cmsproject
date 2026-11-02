import { AlertTriangle, ArrowLeft, CalendarClock, CheckCircle2, ChevronDown, CircleDot, ExternalLink, Eye, GalleryHorizontal, ImageIcon, LayoutTemplate, Lock, Monitor, PencilLine, Save, Search, Smartphone, Tablet, Tags, X } from 'lucide-react'
import { createContext, useCallback, useContext, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useBlocker, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Button, IconButton } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { Badge, Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { Notice } from '../../components/ui/Notice'
import { ResizableSplit } from '../../components/ui/ResizableSplit'
import { useToast } from '../../components/ui/toastContext'
import { STORAGE_MODE } from '../../lib/api'
import { SitePreviewLink } from './SitePreviewLink'
import { uid } from '../../lib/ids'
import { uniqueSlug } from '../../lib/slug'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { scrollIntoContainer } from '../../lib/scrollIntoContainer'
import { useNow } from '../../lib/useNow'
import { BREAKPOINTS } from '../notetemplates/catalog'
import type { Breakpoint } from '../notetemplates/types'
import { ArticlePreview } from './ArticlePreview'
import { NoteTemplateCard } from './NoteTemplateCard'
import { CharCounter } from './CharCounter'
import { LIMITS, NOTE_STATUS, NOTE_STATUS_ORDER } from './catalog'
import { CategorySelect } from '../taxonomy/CategorySelect'
import { categoryTree } from '../taxonomy/model'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import { withTaxonomyNames } from './taxonomyLinks'
import { useContenidos } from './contenidosStoreContext'
import { AccessPanel } from './AccessPanel'
import { createEmbed, EMBED_TYPES, liveblogEmbedId, MAX_EMBEDS, normalizeEmbeds, removeAnchors } from './embeds'
import { ImageField } from './ImageField'
import { LiveblogPanel } from './LiveblogPanel'
import { normalizeLiveblog } from './liveblog'
import { NoteEmbedsPanel } from './NoteEmbedsPanel'
import { normalizeNoteAccess } from './paywall'
import { RichTextEditor, type EmbedInsertOptions, type RichTextApi } from './RichTextEditor'
import { normalizePromo } from './promo'
import { PromoPanel } from './PromoPanel'
import { SeoPanel } from './SeoPanel'
import {
  createBlankNote,
  effectiveStatus,
  FIELD_LABELS,
  FIELD_ORDER,
  formatDateTime,
  fromLocalInput,
  noteSlug,
  plainText,
  readingMinutes,
  toLocalInput,
  validateNote,
  wordCount,
  type NoteErrors,
  type NoteField,
} from './selectors'
import { TagInput } from './TagInput'
import type { Note, NoteContentType, NoteEmbedType, NoteStatus } from './types'
import { editNoteProblem, inScope } from '../usuarios/access'
import { NoAccess } from '../usuarios/RequireAccess'
import { ROLES } from '../usuarios/model'
import { useAccess, useUsuarios } from '../usuarios/usuariosStoreContext'

const SAVE_LABEL: Record<NoteStatus, string> = {
  borrador: 'Guardar borrador',
  revision: 'Enviar a revisión',
  programada: 'Programar',
  publicada: 'Publicar',
}

/** Elemento que recibe el foco para cada campo (errores y recomendaciones SEO). */
function focusField(field: NoteField) {
  const el = document.getElementById(`field-${field}`)
  if (!el) return
  // Se desplaza solo el panel del editor: scrollIntoView movería también el layout (overflow oculto).
  const scroller = el.closest<HTMLElement>('[data-editor-scroll]')
  if (scroller) {
    const offset = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top
    scroller.scrollTo({ top: scroller.scrollTop + offset - scroller.clientHeight / 3, behavior: 'smooth' })
  }
  el.focus({ preventScroll: true })
}

type PanelId = 'publicacion' | 'acceso' | 'clasificacion' | 'diseno' | 'imagen' | 'promo' | 'seo'

/** Panel donde está cada campo (para abrirlo al señalar un error o una recomendación). */
const PANEL_OF: Partial<Record<NoteField, PanelId>> = {
  date: 'publicacion',
  section: 'clasificacion',
  author: 'clasificacion',
  tags: 'clasificacion',
  image: 'imagen',
  imageAlt: 'imagen',
  imageCredit: 'imagen',
  slug: 'seo',
  seoTitle: 'seo',
  seoDescription: 'seo',
  promoVolanta: 'promo',
  promoTitle: 'promo',
  promoCopete: 'promo',
  promoImageAlt: 'promo',
}

const DEVICE_ICON: Record<Breakpoint, typeof Monitor> = { desktop: Monitor, tablet: Tablet, mobile: Smartphone }

// Dispositivo de la vista previa: se recuerda al pasar de una noticia a otra (mientras la pestaña esté
// abierta; no se guarda). Los paneles no: cada noticia abre con todos cerrados (acordeón, uno por vez).
const remembered: { device: Breakpoint } = { device: 'desktop' }

/** /contenidos/nueva y /contenidos/:noteId */
export function NoteEditorPage() {
  const { noteId } = useParams()
  const { notes } = useContenidos()
  const location = useLocation()
  const state = location.state as { from?: string; savedAt?: string; returnTo?: string } | null
  const from = state?.from ?? ''
  // Si se llegó desde Portada (clic en una nota), “Volver” regresa a la misma página y modo.
  const returnTo = typeof state?.returnTo === 'string' && state.returnTo.startsWith('/portada/') ? state.returnTo : null
  const { can } = useAccess()
  if (!noteId && !can('contenidos.crear')) return <NoAccess />
  if (!noteId) return <NoteEditor key="nueva" initial={null} backTo={`/contenidos${from}`} />
  const note = notes.find((n) => n.id === noteId)
  if (!note) {
    return (
      <div className="p-10 text-sm text-ink-secondary">
        No existe la noticia “{noteId}” (puede haberse eliminado).{' '}
        <Link to="/contenidos" className="font-medium text-primary underline">
          Volver al listado
        </Link>
      </div>
    )
  }
  return <NoteEditor key={note.id} initial={note} backTo={returnTo ?? `/contenidos${from}`} backLabel={returnTo ? 'Portada' : 'Contenidos'} justSavedAt={state?.savedAt} />
}

function NoteEditor({ initial, backTo, backLabel = 'Contenidos', justSavedAt }: { initial: Note | null; backTo: string; backLabel?: string; justSavedAt?: string }) {
  const { notes, saveNote } = useContenidos()
  const toast = useToast()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const now = useNow()
  const isNew = initial === null
  // Permisos simulados (ADR 0017). Sin permiso para editarla, la nota se abre en solo lectura.
  const access = useAccess()
  const { users, usersById } = useUsuarios()
  const canEditOthers = access.can('contenidos.editar')
  const canPublish = access.can('contenidos.publicar')

  // Categorías y tags (ADR 0012): la nota guarda ids; los nombres para mostrar salen de la taxonomía.
  const { categories, index } = useTaxonomy()
  const categoryIds = useMemo(() => new Set(categories.map((c) => c.id)), [categories])
  // Los bloques insertados se normalizan al abrir (ids únicos, valores completos): reabrir no duplica.
  const [baseline, setBaseline] = useState<Note>(() => {
    // Una nota nueva arranca con la primera sección activa (en orden editorial) de las asignadas,
    // firmada por la sesión.
    const firstActive = categoryTree(categories).find(({ category }) => category.active && (!access.scope || access.scope.has(category.id)))?.category.id ?? ''
    const n = initial ?? createBlankNote(uid('nota'), new Date().toISOString(), { categoryId: firstActive, authorId: access.user.id, author: access.user.name })
    return { ...n, embeds: normalizeEmbeds(n.embeds), access: normalizeNoteAccess(n.access) }
  })
  // Se decide con lo guardado (no con lo que se está editando).
  const readOnlyReason = isNew ? null : editNoteProblem(access, baseline)
  const readOnly = readOnlyReason !== null
  // Reglas de la sesión al guardar: una de sus secciones y, sin permiso de editar a otros, firma propia.
  const withAccessErrors = useCallback(
    (e: NoteErrors, n: Note): NoteErrors => {
      const out = { ...e }
      if (!out.section && n.categoryId && !inScope(access, n.categoryId)) out.section = 'Elegí una de las secciones que tenés asignadas.'
      if (!out.author && !canEditOthers && n.authorId !== access.user.id) out.author = 'Tu perfil solo permite firmar como vos.'
      return out
    },
    [access, canEditOthers],
  )
  const [form, setForm] = useState<Note>(baseline)
  // En una noticia nueva el slug sigue al título hasta que se edita a mano.
  const [slugLocked, setSlugLocked] = useState(!isNew)
  const [showErrors, setShowErrors] = useState(false)
  const [tab, setTab] = useState<'editar' | 'vista-previa'>('editar')
  // Desde 1024 px el formulario y la vista previa van lado a lado; más angosto, en pestañas.
  const wide = useMediaQuery('(min-width: 1024px)')
  // Panel abierto (fijado). En escritorio los paneles van en una barra de íconos a la derecha y se
  // abren al pasar el mouse (`hoverPanel`) o al tocarlos (quedan fijos hasta cerrarlos).
  const [openPanels, setOpenPanels] = useState<PanelId[]>([])
  const [hoverPanel, setHoverPanel] = useState<PanelId | null>(null)
  const [device, setDevice] = useState<Breakpoint>(remembered.device)
  useEffect(() => {
    remembered.device = device
  }, [device])
  // Lleva al campo: abre su panel si está cerrado y le da el foco.
  const focus = useCallback((field: NoteField) => {
    const panel = PANEL_OF[field]
    // Un panel abierto por vez: al ir a un campo se abre su panel y se cierran los demás.
    if (panel) setOpenPanels((prev) => (prev.length === 1 && prev[0] === panel ? prev : [panel]))
    setTab('editar')
    window.setTimeout(() => focusField(field), 60)
  }, [])
  const [saving, setSaving] = useState(false)
  // Al crear una noticia, la ruta cambia de /nueva a /:id y el editor se vuelve a montar.
  const [savedAt, setSavedAt] = useState<string | null>(justSavedAt ?? null)
  const [persisted, setPersisted] = useState(!isNew)
  const leaving = useRef(false)

  // Nombres de categoría y tags al día con lo elegido (para la vista previa y el SEO).
  const authorName = useCallback((id: string) => usersById.get(id)?.name ?? '', [usersById])
  const formView = useMemo(() => withTaxonomyNames(form, index, authorName), [form, index, authorName])
  // El acceso del formulario, ya normalizado al cargar; el respaldo es por si faltara en una nota vieja.
  const noteAccess = form.access ?? normalizeNoteAccess(undefined)
  // La vista previa se actualiza sin frenar la escritura.
  const previewNote = useDeferredValue(formView)
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(baseline), [form, baseline])
  const others = useMemo(() => notes.filter((n) => n.id !== form.id), [notes, form.id])
  const errors = useMemo(() => withAccessErrors(validateNote(formView, others, now, categoryIds), formView), [formView, others, now, categoryIds, withAccessErrors])
  const shown = showErrors ? errors : {}
  const errorFields = FIELD_ORDER.filter((f) => errors[f])
  // Quién puede firmar: todos los usuarios no bloqueados (y el que ya firma la nota, aunque lo esté).
  const authorOptions = useMemo(() => users.filter((u) => u.status !== 'bloqueado' || u.id === form.authorId).sort((a, b) => a.name.localeCompare(b.name, 'es')), [users, form.authorId])
  const words = wordCount(plainText(form.body))

  // Bloques insertados: la página coordina el panel y las marcas del texto (insertar en el cursor).
  const bodyApi = useRef<RichTextApi | null>(null)
  const [openEmbed, setOpenEmbed] = useState<string | null>(null)
  const embedList = useMemo(() => normalizeEmbeds(form.embeds), [form.embeds])
  const liveblogBlockId = liveblogEmbedId(form)
  const openEmbedCard = (id: string) => {
    setOpenEmbed(id)
    requestAnimationFrame(() => document.getElementById(`embed-card-${id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  }
  const embedInsert: EmbedInsertOptions = {
    types: (Object.keys(EMBED_TYPES) as NoteEmbedType[]).map((t) => ({ value: t, label: EMBED_TYPES[t].label })),
    disabledReason: embedList.length >= MAX_EMBEDS ? `Ya hay ${MAX_EMBEDS} bloques, el máximo por nota.` : undefined,
    labels: new Map(embedList.map((e) => [e.id, { title: e.title || EMBED_TYPES[e.type].label, detail: e.title && e.title !== EMBED_TYPES[e.type].label ? EMBED_TYPES[e.type].label : 'bloque insertado' }])),
    onOpen: openEmbedCard,
    create: (type) => {
      if (embedList.length >= MAX_EMBEDS || !(type in EMBED_TYPES)) return null
      const embed = createEmbed(type as NoteEmbedType, uid('emb'), 1, 'texto')
      set('embeds', [...embedList, embed])
      setOpenEmbed(embed.id)
      return embed.id
    },
  }

  const set = <K extends keyof Note>(key: K, value: Note[K]) => setForm((f) => ({ ...f, [key]: value }))
  const setContentType = (contentType: NoteContentType) =>
    setForm((f) => ({
      ...f,
      contentType,
      liveblog:
        contentType === 'liveblog'
          ? normalizeLiveblog(f.liveblog) ?? { kind: 'general', status: 'live', startsAt: '', endsAt: '', location: '', virtualUrl: '', homeTeam: '', awayTeam: '', palette: { accent: '#dc2626', soft: '#fee2e2', text: '#7f1d1d' }, entries: [] }
          : f.liveblog,
    }))
  const setTitle = (title: string) =>
    setForm((f) => ({ ...f, title, slug: slugLocked ? f.slug : uniqueSlug(others.map((n) => n.slug), noteSlug(title)) }))

  const save = useCallback(
    async (statusOverride?: NoteStatus, liveblogOverride?: Note['liveblog']) => {
      if (readOnly) return false
      const candidate: Note = {
        ...formView,
        status: statusOverride ?? form.status,
        title: form.title.trim(),
        volanta: form.volanta.trim(),
        copete: form.copete.trim(),
        imageAlt: form.imageAlt.trim(),
        imageCredit: form.imageCredit.trim(),
        seo: { title: form.seo.title.trim(), description: form.seo.description.trim() },
        contentType: form.contentType,
        // Acceso al contenido (§8.2): se guarda normalizado (tipo, plan, párrafos y mensaje).
        access: normalizeNoteAccess(form.access),
        liveblog: normalizeLiveblog(liveblogOverride ?? form.liveblog),
        // Promo: sin espacios de más; vacía = sin promo.
        promo: normalizePromo(
          form.promo && {
            ...form.promo,
            volanta: form.promo.volanta?.trim(),
            title: form.promo.title?.trim(),
            copete: form.promo.copete?.trim(),
            imageAlt: form.promo.imageAlt?.trim(),
          },
        ),
      }
      if (!candidate.slug && candidate.title) candidate.slug = uniqueSlug(others.map((n) => n.slug), noteSlug(candidate.title))
      const found = withAccessErrors(validateNote(candidate, others, Date.now(), categoryIds), candidate)
      const fields = FIELD_ORDER.filter((f) => found[f])
      if (fields.length > 0) {
        setForm(candidate)
        setShowErrors(true)
        // Se abre el panel del primer campo con error que esté en un panel (aunque el primero sea el
        // cuerpo); los demás muestran cuántos errores tienen.
        const firstPanel = fields.map((f) => PANEL_OF[f]).find((p): p is PanelId => Boolean(p))
        if (firstPanel) setOpenPanels([firstPanel])
        toast.error(`No se guardó: revisá ${fields.length === 1 ? '1 campo' : `${fields.length} campos`}.`)
        focus(fields[0])
        return false
      }
      setSaving(true)
      const ok = await saveNote(candidate)
      setSaving(false)
      if (!ok) return false
      setForm(candidate)
      setBaseline(candidate)
      setSlugLocked(true)
      setShowErrors(false)
      const stamp = new Date().toISOString()
      setSavedAt(stamp)
      const wasPersisted = persisted
      setPersisted(true)
      const messages: Record<NoteStatus, string> = {
        borrador: 'Borrador guardado.',
        revision: 'Noticia guardada y enviada a revisión.',
        programada: `Noticia programada para el ${formatDateTime(candidate.date)}.`,
        publicada: 'Noticia publicada.',
      }
      toast.success(candidate.status === baseline.status && wasPersisted ? 'Cambios guardados.' : messages[candidate.status])
      if (!wasPersisted) {
        leaving.current = true
        navigate(`/contenidos/${candidate.id}`, { replace: true, state: { from: backTo.replace('/contenidos', ''), savedAt: stamp } })
      }
      return true
    },
    [form, formView, readOnly, others, saveNote, toast, persisted, baseline.status, navigate, backTo, categoryIds, focus, withAccessErrors],
  )

  // En una noticia nueva, el cursor arranca en el título.
  useEffect(() => {
    if (isNew) document.getElementById('field-title')?.focus()
  }, [isNew])

  // Ctrl+S guarda.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!saving && !readOnly) void save()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [save, saving, readOnly])

  // Aviso al salir con cambios: dentro de la aplicación (confirmación) y al recargar o cerrar.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    void confirm({
      title: 'Salir sin guardar',
      message: 'Hay cambios en esta noticia que no se guardaron. Si salís, se pierden.',
      confirmLabel: 'Salir sin guardar',
    }).then((ok) => (ok ? blocker.proceed() : blocker.reset()))
  }, [blocker, confirm])
  useEffect(() => {
    if (!dirty) return
    const handler = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  const liveStatus = effectiveStatus(baseline, now)
  const saveLabel = !persisted || form.status !== baseline.status ? SAVE_LABEL[form.status] : 'Guardar cambios'
  const describe = (field: NoteField) => (shown[field] ? `field-${field}-error` : undefined)
  const panelErrors = (panel: PanelId) => (showErrors ? errorFields.filter((f) => PANEL_OF[f] === panel).length : 0)
  // Acordeón: abrir un panel cierra los otros (al cerrarse uno de arriba, el contenido se corre).
  const togglePanel = (panel: PanelId) => {
    // En la barra lateral, tocar el panel que se ve por pasar el mouse lo deja fijo (no lo cierra).
    const visible = wide ? (hoverPanel ?? openPanels[0]) === panel : openPanels.includes(panel)
    const opening = !visible || (wide && hoverPanel === panel && !openPanels.includes(panel))
    setHoverPanel(null)
    setOpenPanels(opening ? [panel] : [])
    // Acordeón: si el panel abierto no entra completo, se lleva su encabezado arriba para ver el contenido.
    if (opening && !wide) requestAnimationFrame(() => scrollIntoContainer(document.getElementById(`panel-${panel}`)?.closest('section') ?? null))
  }
  const shownPanel = wide ? (hoverPanel ?? openPanels[0] ?? null) : null
  const panelProps = (id: PanelId) => ({ id, open: wide ? shownPanel === id : openPanels.includes(id), onToggle: () => togglePanel(id), errors: panelErrors(id), locked: readOnly })

  const errorSummary = showErrors && errorFields.length > 0 && (
    <div role="alert" className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-sm text-danger-ink" data-testid="error-summary">
      <p className="flex items-center gap-1.5 font-semibold">
        <AlertTriangle className="size-4" aria-hidden />
        {errorFields.length === 1 ? 'Falta corregir 1 campo' : `Faltan corregir ${errorFields.length} campos`} para guardar como “{NOTE_STATUS[form.status].label}”.
      </p>
      <ul className="mt-1.5 list-inside list-disc space-y-0.5 text-xs">
        {errorFields.map((f) => (
          <li key={f}>
            <button type="button" className="underline underline-offset-2" onClick={() => focus(f)}>
              {FIELD_LABELS[f]}
            </button>
            : {errors[f]}
          </li>
        ))}
      </ul>
      {form.status !== 'borrador' && !errors.title && !errors.slug && (
        <p className="mt-2 text-xs">
          ¿Todavía no está lista?{' '}
          <button type="button" className="font-semibold underline underline-offset-2" onClick={() => void save('borrador')} data-testid="save-as-draft">
            Guardar como borrador
          </button>{' '}
          (solo exige el título).
        </p>
      )}
    </div>
  )

  const readOnlyNotice = readOnly && (
    <div data-testid="note-readonly">
      <Notice tone="info">
        <strong>Solo lectura.</strong> {readOnlyReason} (Estás como {access.user.name}, perfil {ROLES[access.user.role].label}.)
      </Notice>
    </div>
  )

  const contentCard = (
    // Sin permiso para editarla, los campos quedan deshabilitados (ADR 0017).
    <fieldset disabled={readOnly} className="min-w-0">
    <section aria-label="Contenido" className="space-y-5 rounded-lg border border-line-soft bg-white p-5 shadow-sm sm:p-6">
      <Field caps label="Volanta" htmlFor="field-volanta" error={shown.volanta} hint="Opcional. Antetítulo breve sobre el tema." aside={<CharCounter value={form.volanta.length} max={LIMITS.volanta.max} />}>
        <TextInput id="field-volanta" value={form.volanta} onChange={(e) => set('volanta', e.target.value)} aria-invalid={Boolean(shown.volanta)} aria-describedby={describe('volanta')} className="font-semibold text-primary!" />
      </Field>
      <Field caps label="Título" htmlFor="field-title" error={shown.title} aside={<CharCounter value={form.title.length} max={LIMITS.title.max} recommended={LIMITS.title.recommended} />}>
        <TextArea
          id="field-title"
          rows={2}
          value={form.title}
          onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))}
          aria-invalid={Boolean(shown.title)}
          aria-describedby={describe('title')}
          placeholder="Título de la noticia"
          className="text-2xl! leading-snug font-bold"
        />
      </Field>
      <Field caps label="Bajada" htmlFor="field-copete" error={shown.copete} hint="Resumen que acompaña al título en la nota y en la portada." aside={<CharCounter value={form.copete.length} max={LIMITS.copete.max} recommended={LIMITS.copete.recommended} />}>
        <TextArea id="field-copete" value={form.copete} onChange={(e) => set('copete', e.target.value)} aria-invalid={Boolean(shown.copete)} aria-describedby={describe('copete')} className="text-[15px]! leading-relaxed" />
      </Field>
      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <span className="text-[11px] font-semibold tracking-wide text-ink-secondary uppercase">Cuerpo</span>
          <span className="text-[11px] text-ink-secondary tabular-nums" data-testid="word-count">
            {words} {words === 1 ? 'palabra' : 'palabras'}
            {words > 0 && ` · ${readingMinutes(words)} min de lectura`}
          </span>
        </div>
        <RichTextEditor id="field-body" value={form.body} onChange={(doc) => set('body', doc)} invalid={Boolean(shown.body)} describedBy={describe('body')} embeds={embedInsert} apiRef={bodyApi} readOnly={readOnly} />
        {shown.body && (
          <p className="mt-1 text-xs text-danger-ink" id="field-body-error">
            {shown.body}
          </p>
        )}
      </div>
    </section>
    </fieldset>
  )

  const embedsPanel = (
    <fieldset disabled={readOnly} className="min-w-0">
    <NoteEmbedsPanel
      note={form}
      notes={notes}
      onChange={(embeds) => set('embeds', embeds)}
      open={openEmbed}
      onOpen={setOpenEmbed}
      onPlaceAtCursor={(id) => bodyApi.current?.placeAnchor(id)}
      onRemoveAnchor={(id) => setForm((f) => ({ ...f, body: removeAnchors(f.body, id) }))}
    />
    </fieldset>
  )

  const liveblogPanel =
    form.contentType === 'liveblog' ? (
      <fieldset disabled={readOnly} className="min-w-0">
        <LiveblogPanel note={form} onChange={(liveblog) => set('liveblog', liveblog)} onPublishEntry={(liveblog) => save('publicada', liveblog)} hasEmbed={Boolean(liveblogBlockId)} />
      </fieldset>
    ) : null

  const panelList = (
    <>
      <Panel {...panelProps('publicacion')} title="Publicación" icon={CalendarClock}>
        <Field label="Tipo de contenido" htmlFor="field-contentType" hint="Artículo normal o cobertura en vivo.">
          <Select id="field-contentType" value={form.contentType} onChange={(e) => setContentType(e.target.value as NoteContentType)}>
            <option value="articulo">Artículo</option>
            <option value="liveblog">Cobertura en vivo (Liveblog)</option>
          </Select>
        </Field>
        <Field label="Estado" htmlFor="field-status" hint={canPublish ? NOTE_STATUS[form.status].help : `${NOTE_STATUS[form.status].help} Tu perfil no permite publicar ni programar: enviala a revisión.`}>
          <Select id="field-status" value={form.status} onChange={(e) => set('status', e.target.value as NoteStatus)}>
            {NOTE_STATUS_ORDER.map((s) => (
              <option key={s} value={s} disabled={!canPublish && (s === 'publicada' || s === 'programada')}>
                {NOTE_STATUS[s].label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Fecha de publicación" htmlFor="field-date" error={shown.date} hint={form.status === 'borrador' || form.status === 'revision' ? 'Fecha prevista.' : undefined}>
          <div className="flex gap-2">
            <TextInput id="field-date" type="datetime-local" value={toLocalInput(form.date)} onChange={(e) => set('date', fromLocalInput(e.target.value))} aria-invalid={Boolean(shown.date)} aria-describedby={describe('date')} />
            <Button onClick={() => set('date', new Date().toISOString())}>Ahora</Button>
          </div>
        </Field>
        {persisted && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs text-ink-secondary">
            <dt>Creada</dt>
            <dd className="text-ink-2">{formatDateTime(baseline.createdAt)}</dd>
            <dt>Actualizada</dt>
            <dd className="text-ink-2">{formatDateTime(baseline.updatedAt)}</dd>
          </dl>
        )}
      </Panel>

      <Panel {...panelProps('acceso')} title="Acceso al contenido" icon={Lock} testId="access-card" badge={noteAccess.type === 'subscription' ? 'suscriptores' : noteAccess.type === 'registered' ? 'registrados' : undefined}>
        <AccessPanel access={noteAccess} onChange={(a) => set('access', a)} />
      </Panel>

      <Panel {...panelProps('clasificacion')} title="Clasificación" icon={Tags}>
        <PanelColumns>
          <Field label="Sección (categoría)" htmlFor="field-section" error={shown.section}>
            <CategorySelect id="field-section" value={form.categoryId} onChange={(id) => set('categoryId', id)} only={access.scope} emptyLabel={form.categoryId ? undefined : 'Elegí una sección…'} aria-invalid={Boolean(shown.section)} />
          </Field>
          <Field label="Autor" htmlFor="field-author" error={shown.author} hint={canEditOthers ? 'Los autores son los usuarios (Administración › Usuarios).' : 'Tu perfil solo permite firmar como vos.'}>
            <Select id="field-author" value={form.authorId} onChange={(e) => set('authorId', e.target.value)} disabled={!canEditOthers} aria-invalid={Boolean(shown.author)} aria-describedby={describe('author')}>
              {!form.authorId && <option value="">Elegí quién firma…</option>}
              {form.authorId && !usersById.has(form.authorId) && <option value={form.authorId}>(usuario eliminado)</option>}
              {authorOptions.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                  {u.email ? '' : ' (solo firma)'}
                  {u.status === 'bloqueado' ? ' (bloqueado)' : ''}
                </option>
              ))}
            </Select>
          </Field>
        </PanelColumns>
        <Field label="Etiquetas" htmlFor="field-tags" error={shown.tags} hint="Enter o coma para agregar." aside={<CharCounter value={form.tagIds.length} max={LIMITS.tags.max} />}>
          <TagInput id="field-tags" value={form.tagIds} onChange={(t) => set('tagIds', t)} invalid={Boolean(shown.tags)} describedBy={describe('tags')} />
        </Field>
      </Panel>

      <Panel {...panelProps('diseno')} title="Diseño de la nota" icon={LayoutTemplate}>
        <NoteTemplateCard bare value={form.templateId} overrides={form.designOverrides} onChange={(templateId, designOverrides) => setForm((f) => ({ ...f, templateId, designOverrides }))} />
      </Panel>

      <Panel {...panelProps('imagen')} title="Imagen principal" icon={ImageIcon}>
        <ImageField
          value={form.image}
          alt={form.imageAlt}
          onChange={(src) => set('image', src)}
          // De la biblioteca: si la nota no tiene texto alternativo o crédito, se proponen los del archivo.
          onAsset={(a) => setForm((f) => ({ ...f, imageAlt: f.imageAlt || a.alt, imageCredit: f.imageCredit || a.credit }))}
        />
        {form.image && (
          <PanelColumns>
            <Field label="Texto alternativo" htmlFor="field-imageAlt" error={shown.imageAlt} hint="Qué muestra la imagen (accesibilidad y buscadores)." aside={<CharCounter value={form.imageAlt.length} max={LIMITS.imageAlt.max} />}>
              <TextInput id="field-imageAlt" value={form.imageAlt} onChange={(e) => set('imageAlt', e.target.value)} aria-invalid={Boolean(shown.imageAlt)} aria-describedby={describe('imageAlt')} />
            </Field>
            <Field label="Crédito" htmlFor="field-imageCredit" error={shown.imageCredit} aside={<CharCounter value={form.imageCredit.length} max={LIMITS.imageCredit.max} />}>
              <TextInput id="field-imageCredit" value={form.imageCredit} onChange={(e) => set('imageCredit', e.target.value)} placeholder="Fotógrafo / agencia" aria-invalid={Boolean(shown.imageCredit)} />
            </Field>
          </PanelColumns>
        )}
      </Panel>

      <Panel {...panelProps('promo')} title="Promo (agrupada)" icon={GalleryHorizontal} testId="promo-card" badge={form.promo ? (form.promo.video || form.promo.clip ? 'con video' : 'propia') : undefined}>
        <PromoPanel note={formView} errors={shown} onChange={(promo) => set('promo', promo)} />
      </Panel>

      <Panel {...panelProps('seo')} title="SEO" icon={Search} testId="seo-panel">
        <SeoPanel
          note={formView}
          errors={shown}
          onSlugChange={(slug) => {
            setSlugLocked(true)
            set('slug', slug.toLowerCase().replace(/\s+/g, '-'))
          }}
          onRegenerateSlug={() => set('slug', uniqueSlug(others.map((n) => n.slug), noteSlug(form.title)))}
          onSeoChange={(seo) => set('seo', seo)}
          onFocusField={focus}
        />
      </Panel>

    </>
  )

  const panels = wide ? (
    <PanelRail shown={shownPanel} pinned={openPanels[0] ?? null} onHover={setHoverPanel} onPin={(id) => setOpenPanels(id ? [id] : [])}>
      {panelList}
    </PanelRail>
  ) : (
    <PanelModeContext.Provider value="accordion">
      <div data-testid="note-panels">{panelList}</div>
    </PanelModeContext.Provider>
  )

  const previewPane = (
    <div className="flex min-h-0 flex-1 flex-col" aria-label="Vista previa" role="region">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line-soft bg-white px-3 py-2">
        <div className="flex rounded-md bg-hover p-0.5" role="radiogroup" aria-label="Tamaño de pantalla de la vista previa">
          {BREAKPOINTS.map((b) => {
            const Icon = DEVICE_ICON[b.id]
            return (
              <button
                key={b.id}
                type="button"
                role="radio"
                aria-checked={device === b.id}
                title={`${b.label} (${b.width} px)`}
                onClick={() => setDevice(b.id)}
                data-testid={`preview-device-${b.id}`}
                className={`inline-flex h-7 items-center gap-1.5 rounded px-2 text-xs font-semibold ${device === b.id ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
              >
                <Icon className="size-3.5" aria-hidden />
                {b.label}
              </button>
            )
          })}
        </div>
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden truncate text-[11px] font-semibold tracking-wide text-ink-secondary uppercase xl:inline">Vista previa en vivo</span>
          {persisted && (
            <Link to={`/contenidos/${form.id}/vista-previa`} target="_blank" rel="noopener" className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline" title="Abre en otra pestaña la versión guardada (sin los cambios pendientes)" data-testid="preview-open-saved">
              Guardada <ExternalLink className="size-3" aria-hidden />
            </Link>
          )}
          {persisted && STORAGE_MODE === 'api' && <SitePreviewLink noteId={form.id} dirty={dirty} />}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto bg-line-soft p-3" data-testid="live-preview">
        <ArticlePreview note={previewNote} now={now} device={device} compact />
      </div>
    </div>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line-soft bg-white px-4 py-2.5 sm:px-5" data-keep-panel>
        <div className="flex min-w-0 items-center gap-3">
          <Link to={backTo} className="inline-flex items-center gap-1 text-sm font-medium text-ink-secondary hover:text-ink" aria-label={backLabel === 'Portada' ? 'Volver a Portada' : 'Volver al listado de contenidos'} data-testid="note-back">
            <ArrowLeft className="size-4" aria-hidden /> <span className="hidden sm:inline">{backLabel}</span>
          </Link>
          <span className="h-5 w-px bg-line-soft" aria-hidden />
          <h1 className="truncate text-base font-bold text-ink sm:text-lg">{isNew && !persisted ? 'Nueva noticia' : 'Editar noticia'}</h1>
          {form.contentType === 'liveblog' && <Badge className="bg-danger-soft text-danger-ink ring-danger/20">Liveblog</Badge>}
          {persisted && <Badge className={NOTE_STATUS[liveStatus].className}>{NOTE_STATUS[liveStatus].label}</Badge>}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span
            role="status"
            data-testid="editor-status"
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${dirty ? 'border-warning/40 bg-warning-soft text-warning-ink' : 'border-success/30 bg-success-soft text-success-ink'}`}
          >
            {dirty ? <CircleDot className="size-3.5" aria-hidden /> : <CheckCircle2 className="size-3.5" aria-hidden />}
            {dirty ? 'Cambios sin guardar' : savedAt ? `Guardado ${new Date(savedAt).toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit' })}` : persisted ? 'Sin cambios' : 'Sin guardar'}
          </span>
          {!wide && (
            <div role="tablist" aria-label="Modo del editor" className="flex rounded-md bg-hover p-0.5">
              {(
                [
                  ['editar', 'Editar', PencilLine],
                  ['vista-previa', 'Vista previa', Eye],
                ] as const
              ).map(([value, label, Icon]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={tab === value}
                  onClick={() => setTab(value)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded px-3 text-sm font-semibold ${tab === value ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
                >
                  <Icon className="size-4" aria-hidden /> {label}
                </button>
              ))}
            </div>
          )}
          {readOnly ? (
            <span className="inline-flex h-9 items-center gap-1.5 rounded-md bg-hover px-3 text-sm font-semibold text-ink-2" title={readOnlyReason ?? undefined} data-testid="note-readonly-badge">
              <Lock className="size-4" aria-hidden /> Solo lectura
            </span>
          ) : (
            <Button variant="primary" onClick={() => void save()} disabled={saving} title="Guardar (Ctrl+S)" data-testid="note-save">
              <Save className="size-4" aria-hidden /> {saving ? 'Guardando…' : saveLabel}
            </Button>
          )}
        </div>
      </div>

      {wide ? (
        // Escritorio: el formulario a la izquierda, la vista previa a la derecha (ancho ajustable con el
        // separador, se recuerda) y, en el borde derecho, la barra de íconos de las propiedades: cada
        // panel se abre encima de la vista previa al pasar el mouse o al tocarlo.
        <div className="flex min-h-0 min-w-0 flex-1">
        <ResizableSplit
          testId="editor-split"
          prefName="editor-noticias-vista-previa"
          label="Ancho de la vista previa"
          sideLabel="Vista previa y propiedades de la noticia"
          sideClassName="bg-white"
          minSide={320}
          minMain={420}
          main={
            <div className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-canvas" data-editor-scroll>
              <div className="mx-auto max-w-3xl space-y-4 p-5">
                {readOnlyNotice}
                {errorSummary}
                {contentCard}
                {liveblogPanel}
                {embedsPanel}
              </div>
            </div>
          }
          side={previewPane}
        />
        {panels}
        </div>
      ) : tab === 'vista-previa' ? (
        previewPane
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto bg-canvas" data-editor-scroll>
          <div className="mx-auto max-w-3xl space-y-4 p-4 sm:p-5">
            {readOnlyNotice}
            {errorSummary}
            {contentCard}
            {liveblogPanel}
            {embedsPanel}
            <div className="overflow-hidden rounded-lg border border-line-soft shadow-sm" role="region" aria-label="Propiedades de la noticia">
              {panels}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** Dos columnas dentro de un panel cuando el panel mide 36rem o más (`@container` en el contenido del panel). */
function PanelColumns({ children }: { children: ReactNode }) {
  return <div className="grid items-start gap-4 @[36rem]:grid-cols-2">{children}</div>
}

type PanelMode = 'accordion' | 'rail'
const PanelModeContext = createContext<PanelMode>('accordion')

/**
 * Barra de propiedades en escritorio (como el menú izquierdo contraído): una columna de íconos en el
 * borde derecho. Al pasar el mouse por un ícono, su panel se abre encima de la vista previa y se cierra
 * al salir; al tocarlo (o al escribir dentro) queda fijo hasta cerrarlo (X, Esc, el mismo ícono o un
 * clic afuera). Un error al guardar abre y fija su panel.
 */
function PanelRail({ shown, pinned, onHover, onPin, children }: { shown: PanelId | null; pinned: PanelId | null; onHover: (id: PanelId | null) => void; onPin: (id: PanelId | null) => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const later = (fn: () => void, ms: number) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(fn, ms)
  }
  // Clic afuera cierra el panel fijo, salvo en diálogos, menús y avisos (se abren desde el panel) y en la
  // barra superior del editor (Guardar no cierra el panel: si hay errores, siguen a la vista).
  useEffect(() => {
    if (!pinned) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null
      if (!t || ref.current?.contains(t) || t.closest('[role=dialog], [role=menu], [role=alertdialog], [data-testid=toasts], [data-keep-panel]')) return
      onPin(null)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [pinned, onPin])

  const value = useMemo(
    () => ({
      shown,
      hover: (id: PanelId) => later(() => onHover(id), 120),
      // Un clic decide: se descarta la apertura por mouse que estuviera pendiente.
      cancelHover: () => window.clearTimeout(timer.current),
      close: () => onPin(null),
    }),
    [shown, onHover, onPin],
  )
  return (
    <PanelModeContext.Provider value="rail">
      <RailContext.Provider value={value}>
        <div
          ref={ref}
          role="region"
          aria-label="Propiedades de la noticia"
          className="relative z-20 flex w-14 shrink-0 flex-col items-stretch gap-1 border-l border-line bg-surface py-2"
          data-testid="note-panels"
          data-mode="rail"
          onMouseLeave={() => later(() => onHover(null), 300)}
          onMouseEnter={() => window.clearTimeout(timer.current)}
          // Escribir o elegir algo dentro de un panel abierto por el mouse lo deja fijo.
          onFocus={(e) => {
            const id = (e.target as Element).closest('[id^="panel-"]')?.id.replace('panel-', '') as PanelId | undefined
            if (id && id === shown && pinned !== id && ref.current?.contains(e.target as Node)) onPin(id)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && shown && ref.current?.contains(e.target as Node)) {
              onHover(null)
              onPin(null)
              ref.current?.querySelector<HTMLElement>(`[data-testid=panel-toggle-${shown}]`)?.focus()
            }
          }}
        >
          {children}
        </div>
      </RailContext.Provider>
    </PanelModeContext.Provider>
  )
}

const RailContext = createContext<{ shown: PanelId | null; hover: (id: PanelId) => void; cancelHover: () => void; close: () => void } | null>(null)

/** Panel de propiedades (Publicación, Clasificación…): acordeón en pantallas angostas, ícono + panel flotante en escritorio. Muestra cuántos errores tiene adentro. */
function Panel({ id, title, icon: Icon, open, onToggle, errors, badge, testId, locked = false, children }: { id: PanelId; title: string; icon: typeof Tags; open: boolean; onToggle: () => void; errors: number; badge?: string; testId?: string; locked?: boolean; children: ReactNode }) {
  const mode = useContext(PanelModeContext)
  const rail = useContext(RailContext)
  // Solo lectura: el panel se abre y se cierra, pero sus campos quedan deshabilitados.
  const body = (
    <fieldset disabled={locked} className="min-w-0 space-y-4">
      {children}
    </fieldset>
  )
  if (mode === 'rail' && rail) {
    return (
      <section aria-labelledby={`panel-${id}-title`} data-testid={testId}>
        <h2 id={`panel-${id}-title`} className="px-2">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`panel-${id}`}
            onClick={() => {
              rail.cancelHover()
              onToggle()
            }}
            onMouseEnter={() => rail.hover(id)}
            title={title}
            className={`relative flex size-10 items-center justify-center rounded-md focus-visible:shadow-[var(--focus-ring)] focus-visible:outline-none ${open ? 'bg-primary-soft text-primary-hover' : 'text-ink-secondary hover:bg-hover hover:text-ink'}`}
            data-testid={`panel-toggle-${id}`}
            data-panel-toggle
          >
            <Icon className="size-[18px]" aria-hidden />
            <span className="sr-only">
              {title}
              {errors > 0 && ` (${errors} ${errors === 1 ? 'error' : 'errores'})`}
              {badge && errors === 0 && ` (${badge})`}
            </span>
            {errors > 0 ? (
              <span className="absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-2xs font-bold text-white" aria-hidden>
                {errors}
              </span>
            ) : (
              badge && <span className="absolute top-1 right-1 size-2 rounded-full bg-primary ring-2 ring-surface" aria-hidden />
            )}
          </button>
        </h2>
        {/* Panel flotante a la izquierda de la barra, encima de la vista previa. */}
        <div
          id={`panel-${id}`}
          hidden={!open}
          className="@container absolute top-0 right-full bottom-0 w-[min(40rem,calc(100vw-10rem))] overflow-y-auto border-l border-line bg-surface shadow-xl"
          data-editor-scroll
        >
          <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-line-soft bg-surface px-4 py-3">
            <Icon className="size-4 shrink-0 text-ink-secondary" aria-hidden />
            <p className="flex-1 text-sm font-semibold text-ink">{title}</p>
            {errors > 0 && (
              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger-ink">
                {errors} {errors === 1 ? 'error' : 'errores'}
              </span>
            )}
            {badge && errors === 0 && <span className="rounded-full bg-hover px-2 py-0.5 text-xs font-medium text-ink-2">{badge}</span>}
            <IconButton label={`Cerrar ${title}`} onClick={rail.close} data-testid={`panel-close-${id}`}>
              <X className="size-4" />
            </IconButton>
          </div>
          <div className="px-4 pt-3 pb-5">{body}</div>
        </div>
      </section>
    )
  }
  return (
    <section className="border-b border-line bg-surface last:border-b-0" aria-labelledby={`panel-${id}-title`} data-testid={testId}>
      <h2 id={`panel-${id}-title`}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`panel-${id}`}
          onClick={onToggle}
          className={`flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-semibold hover:bg-hover focus-visible:shadow-[var(--focus-ring)] focus-visible:outline-none ${open ? 'text-ink' : 'text-ink-2'}`}
          data-testid={`panel-toggle-${id}`}
          data-panel-toggle
        >
          <Icon className="size-4 shrink-0 text-ink-secondary" aria-hidden />
          <span className="flex-1">{title}</span>
          {errors > 0 && (
            <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger-ink">
              {errors} {errors === 1 ? 'error' : 'errores'}
            </span>
          )}
          {badge && errors === 0 && <span className="rounded-full bg-hover px-2 py-0.5 text-xs font-medium text-ink-2">{badge}</span>}
          <ChevronDown className={`size-4 shrink-0 text-ink-secondary transition-transform duration-150 ${open ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      </h2>
      <div id={`panel-${id}`} hidden={!open} className="@container px-4 pt-1 pb-4">
        {body}
      </div>
    </section>
  )
}
