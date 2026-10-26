// Secciones de General: cabecera, pie, información, redes, SEO e integraciones.
import { ArrowDown, ArrowUp, LockKeyhole, Plus, Trash2 } from 'lucide-react'
import { Button, IconButton } from '../../components/ui/Button'
import { Checkbox, Field, TextInput } from '../../components/ui/Field'
import { Notice } from '../../components/ui/Notice'
import { uid } from '../../lib/ids'
import { useContenidos } from '../contenidos/contenidosStoreContext'
import { isLive } from '../contenidos/selectors'
import { LANGUAGES, SOCIAL_NETWORKS } from './defaults'
import { ColorField, FormCard, ImageSourceField, LinkListEditor, NumberField, SelectField, TextAreaField, TextField, ToggleField } from './fields'
import { PreviewFrame } from './PreviewFrame'
import { SectionLayout } from './SectionsSite'
import { useSettings } from './settingsStoreContext'
import { SiteFooter, SocialBadges } from './site/SiteChrome'
import { Link } from 'react-router-dom'
import { buttonClass } from '../../components/ui/uiStyles'
import { SiteMenuHeader } from '../menus/SiteMenuHeader'
import { applyTitleTemplate, visibleSocial } from './theme'
import type { IntegrationId, LinkGroup, SocialLink } from './types'
import { MediaImg } from '../../components/ui/MediaImg'

// ---------------------------------------------------------------------------
// Cabecera y navegación
// ---------------------------------------------------------------------------

export function HeaderSection() {
  const { draft } = useSettings()
  return (
    <SectionLayout
      form={
        <>
          <FormCard title="Cabecera">
            <div className="grid gap-2 sm:grid-cols-3">
              <ToggleField path="header.showLogo" label="Mostrar el logotipo" />
              <ToggleField path="header.showNav" label="Mostrar la navegación" />
              <ToggleField path="header.sticky" label="Cabecera fija al desplazar" />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <NumberField path="header.height" label="Altura de la cabecera" min={40} max={160} unit="px" />
              <NumberField path="header.logoHeight" label="Alto del logotipo" min={16} max={160} unit="px" />
              <NumberField path="header.logoMaxWidth" label="Ancho máximo del logotipo" min={40} max={1200} unit="px" />
            </div>
            <SelectField
              path="header.logoAlign"
              label="Ubicación del logotipo"
              options={[
                { value: 'centro', label: 'Centrado' },
                { value: 'izquierda', label: 'A la izquierda' },
              ]}
            />
            <div className="grid gap-4 sm:grid-cols-3">
              <ColorField path="header.background" label="Fondo de la cabecera" />
              <ColorField path="header.navBackground" label="Fondo de la navegación" />
              <ColorField path="header.navText" label="Texto de la navegación" />
            </div>
          </FormCard>
          <FormCard title="Menú" description="Los menús se arman en Diseño › Menús: con categorías, páginas de Portada y enlaces internos o externos, y uno por tipo de página.">
            <p className="text-label text-ink-secondary">La vista previa muestra el menú de la Home.</p>
            <Link to="/menus" className={buttonClass('secondary', 'sm', 'self-start')} data-testid="general-go-menus">
              Ir a Menús
            </Link>
          </FormCard>
        </>
      }
      preview={
        <PreviewFrame settings={draft} label={`Cabecera ${draft.header.sticky ? 'fija (queda arriba al desplazar)' : 'estática'}`}>
          <div className="relative h-72 overflow-y-auto" data-testid="header-preview-scroll">
            <SiteMenuHeader pageType="home" settings={draft} />
            <div className="space-y-2 p-4">
              {Array.from({ length: 8 }, (_, i) => (
                <div key={i} className="h-10 rounded bg-site-card ring-1 ring-site-border" />
              ))}
            </div>
          </div>
        </PreviewFrame>
      }
    />
  )
}

// ---------------------------------------------------------------------------
// Pie de página
// ---------------------------------------------------------------------------

export function FooterSection() {
  const { draft, update, errors } = useSettings()
  const groups = draft.footer.groups
  const setGroups = (next: LinkGroup[]) => update((d) => ({ ...d, footer: { ...d.footer, groups: next } }))
  return (
    <SectionLayout
      form={
        <>
          <FormCard title="Textos">
            <TextField path="footer.copyright" label="Copyright" hint="{año} y {medio} se reemplazan automáticamente." maxLength={200} />
            <TextAreaField path="footer.institutional" label="Información institucional" maxLength={500} />
            <ToggleField path="footer.showSocial" label="Mostrar las redes sociales" />
          </FormCard>
          <FormCard title="Columnas de enlaces" description="Hasta 4 grupos.">
            {groups.map((g, i) => (
              <div key={g.id} className="space-y-3 rounded-md border border-line-soft p-3">
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Field label={`Título del grupo ${i + 1}`} htmlFor={`grupo-${g.id}`} error={errors[`footer.groups.${i}.title`]}>
                      <TextInput id={`grupo-${g.id}`} value={g.title} onChange={(e) => setGroups(groups.map((x) => (x.id === g.id ? { ...x, title: e.target.value } : x)))} />
                    </Field>
                  </div>
                  <IconButton label={`Quitar el grupo ${g.title || i + 1}`} onClick={() => setGroups(groups.filter((x) => x.id !== g.id))} className="mb-1">
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
                <LinkListEditor path={`footer.groups.${i}.links`} label="Enlaces del grupo" />
              </div>
            ))}
            <Button size="sm" variant="ghost" disabled={groups.length >= 4} onClick={() => setGroups([...groups, { id: uid('grupo'), title: 'Nuevo grupo', links: [] }])}>
              <Plus className="size-3.5" aria-hidden /> Agregar grupo
            </Button>
          </FormCard>
          <FormCard title="Enlaces legales y de contacto">
            <LinkListEditor path="footer.legalLinks" label="Enlaces legales" />
            <LinkListEditor path="footer.contactLinks" label="Enlaces de contacto" />
          </FormCard>
        </>
      }
      preview={
        <PreviewFrame settings={draft} label="Pie de página">
          <SiteFooter settings={draft} />
        </PreviewFrame>
      }
    />
  )
}

// ---------------------------------------------------------------------------
// Información general
// ---------------------------------------------------------------------------

export function InfoSection() {
  const { draft } = useSettings()
  const i = draft.info
  const rows: Array<[string, string]> = [
    ['Razón social', i.legalName],
    ['Dirección', i.address],
    ['Correo', i.email],
    ['Teléfono', i.phone],
    ['Sitio', i.siteUrl],
    ['Privacidad', i.privacyUrl],
    ['Términos', i.termsUrl],
  ]
  return (
    <SectionLayout
      form={
        <>
          <FormCard title="Organización" description="Solo el nombre público es obligatorio.">
            <TextField path="info.legalName" label="Nombre legal (opcional)" />
            <TextField path="info.publicName" label="Nombre público del medio" />
            <TextAreaField path="info.description" label="Descripción institucional (opcional)" maxLength={500} />
            <TextField path="info.address" label="Dirección (opcional)" />
          </FormCard>
          <FormCard title="Contacto y enlaces (opcionales)">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField path="info.email" label="Correo de contacto" type="email" placeholder="redaccion@medio.example" />
              <TextField path="info.phone" label="Teléfono" type="tel" placeholder="+598 2000 0000" />
            </div>
            <TextField path="info.siteUrl" label="URL principal del sitio" placeholder="https://…" spellCheck={false} />
            <TextField path="info.privacyUrl" label="URL de la política de privacidad" placeholder="https://…" spellCheck={false} />
            <TextField path="info.termsUrl" label="URL de los términos de uso" placeholder="https://…" spellCheck={false} />
          </FormCard>
        </>
      }
      preview={
        <PreviewFrame settings={draft} label="Ficha institucional (página “Quiénes somos”)">
          <div className="space-y-3 p-5">
            <h3 className="font-site-heading text-2xl font-bold">{i.publicName || 'Sin nombre público'}</h3>
            {i.description && <p className="font-site-summary text-sm text-site-text-secondary">{i.description}</p>}
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-site-meta text-sm" data-testid="info-preview">
              {rows
                .filter(([, v]) => v.trim())
                .map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-site-text-secondary">{k}</dt>
                    <dd className="break-all text-site-text">{v}</dd>
                  </div>
                ))}
            </dl>
          </div>
        </PreviewFrame>
      }
    />
  )
}

// ---------------------------------------------------------------------------
// Redes sociales
// ---------------------------------------------------------------------------

export function SocialSection() {
  const { draft, update, errors } = useSettings()
  const list = draft.social
  const set = (next: SocialLink[]) => update((d) => ({ ...d, social: next }))
  const patch = (id: string, p: Partial<SocialLink>) => set(list.map((r) => (r.id === id ? { ...r, ...p } : r)))
  const move = (i: number, delta: -1 | 1) => {
    const next = [...list]
    const [it] = next.splice(i, 1)
    next.splice(i + delta, 0, it)
    set(next)
  }
  const shown = visibleSocial(draft)
  return (
    <SectionLayout
      form={
        <FormCard title="Perfiles" description="URL https completa. El orden de la lista es el orden en el sitio. Las redes sin URL no se muestran.">
          <ul className="space-y-3" data-testid="social-list">
            {list.map((r, i) => (
              <li key={r.id} className="grid grid-cols-[7rem_minmax(0,1fr)_auto] items-start gap-2" data-testid={`social-${r.network}-${i}`}>
                {r.network === 'otra' ? (
                  <div>
                    <TextInput value={r.label} placeholder="Nombre" aria-label={`Nombre de la red ${i + 1}`} onChange={(e) => patch(r.id, { label: e.target.value })} aria-invalid={Boolean(errors[`social.${i}.label`])} className="h-9" />
                    {errors[`social.${i}.label`] && <p className="mt-0.5 text-xs text-danger-ink">{errors[`social.${i}.label`]}</p>}
                  </div>
                ) : (
                  <p className="pt-2 text-sm font-semibold text-ink">{SOCIAL_NETWORKS[r.network].label}</p>
                )}
                <div>
                  <TextInput
                    value={r.url}
                    placeholder={SOCIAL_NETWORKS[r.network].placeholder}
                    aria-label={`URL de ${r.network === 'otra' ? r.label || 'la red' : SOCIAL_NETWORKS[r.network].label}`}
                    onChange={(e) => patch(r.id, { url: e.target.value.trim() })}
                    aria-invalid={Boolean(errors[`social.${i}.url`])}
                    className="h-9 text-xs"
                    spellCheck={false}
                  />
                  {errors[`social.${i}.url`] && <p className="mt-0.5 text-xs text-danger-ink">{errors[`social.${i}.url`]}</p>}
                </div>
                <div className="flex items-center">
                  <Checkbox label="Visible" checked={r.visible} onChange={(e) => patch(r.id, { visible: e.target.checked })} />
                  <IconButton label={`Subir ${r.label}`} disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp className="size-4" />
                  </IconButton>
                  <IconButton label={`Bajar ${r.label}`} disabled={i === list.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown className="size-4" />
                  </IconButton>
                  {r.network === 'otra' && (
                    <IconButton label={`Quitar ${r.label || 'red'}`} onClick={() => set(list.filter((x) => x.id !== r.id))}>
                      <Trash2 className="size-4" />
                    </IconButton>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <Button size="sm" variant="ghost" onClick={() => set([...list, { id: uid('red'), network: 'otra', label: '', url: '', visible: true }])} disabled={list.length >= 15} data-testid="social-add">
            <Plus className="size-3.5" aria-hidden /> Agregar otra red
          </Button>
        </FormCard>
      }
      preview={
        <PreviewFrame settings={draft} label="Redes en el sitio">
          <div className="space-y-3 p-5">
            {shown.length === 0 ? (
              <p className="text-sm text-site-text-secondary" data-testid="social-empty">
                No hay redes visibles con URL.
              </p>
            ) : (
              <>
                <SocialBadges settings={draft} />
                <ul className="space-y-1 font-site-meta text-sm" data-testid="social-preview-list">
                  {shown.map((r) => (
                    <li key={r.id}>
                      <span className="font-semibold">{r.network === 'otra' ? r.label : SOCIAL_NETWORKS[r.network].label}</span> · <span className="break-all text-site-link">{r.url}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </PreviewFrame>
      }
    />
  )
}

// ---------------------------------------------------------------------------
// SEO y compartición
// ---------------------------------------------------------------------------

export function SeoSection() {
  const { draft } = useSettings()
  const { notes } = useContenidos()
  const s = draft.seo
  const host = (() => {
    try {
      return new URL(s.canonicalBase).host
    } catch {
      return s.canonicalBase
    }
  })()
  // Ejemplo real: una nota publicada. Sus metadatos propios prevalecen sobre los globales.
  const note = notes.find((n) => isLive(n) && n.seo.title.trim()) ?? notes.find((n) => isLive(n))
  const noteTitle = note ? note.seo.title.trim() || note.title : ''
  const noteDescription = note ? note.seo.description.trim() || note.copete || s.defaultDescription : ''
  return (
    <SectionLayout
      form={
        <>
          <Notice tone="info">
            Valores globales por defecto. Cada nota (Contenidos → SEO) y cada página pueden definir sus propios metadatos, y esos prevalecen. Este módulo no genera un sitemap ni cambia la indexación.
          </Notice>
          <FormCard title="Metadatos predeterminados">
            <TextField path="seo.defaultTitle" label="Nombre predeterminado del sitio" maxLength={70} />
            <TextAreaField path="seo.defaultDescription" label="Descripción general predeterminada" maxLength={200} />
            <TextField path="seo.titleTemplate" label="Plantilla de título" hint="%s = título de la nota o página · %sitio = nombre para compartir." />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField path="seo.shareSiteName" label="Nombre del sitio para compartir" />
              <SelectField path="seo.language" label="Idioma" options={Object.entries(LANGUAGES).map(([value, label]) => ({ value, label }))} />
            </div>
            <TextField path="seo.canonicalBase" label="URL canónica base" placeholder="https://…" spellCheck={false} />
          </FormCard>
          <FormCard title="Imagen para redes (Open Graph)">
            <ImageSourceField path="seo.ogImage" label="Imagen predeterminada" kind="social" previewClass="max-h-16" hint="Se usa cuando la nota no tiene imagen principal. Recomendado 1200 × 630 px." />
          </FormCard>
        </>
      }
      preview={
        <>
          <PreviewFrame settings={draft} label="Portada del sitio en buscadores (valores globales)">
            <div className="bg-white p-4 font-sans text-ink" data-testid="seo-home-snippet">
              <p className="text-xs text-ink-secondary">{host}</p>
              <p className="text-base font-semibold text-primary-hover">{s.defaultTitle || '—'}</p>
              <p className="text-xs text-ink-2">{s.defaultDescription || 'Sin descripción.'}</p>
            </div>
          </PreviewFrame>
          {note && (
            <PreviewFrame settings={draft} label="Ejemplo con una nota (sus metadatos propios prevalecen)">
              <div className="space-y-3 bg-white p-4 font-sans text-ink">
                <div data-testid="seo-note-snippet">
                  <p className="text-xs text-ink-secondary">
                    {host} › {note.section.toLowerCase()} › {note.slug}
                  </p>
                  <p className="text-base font-semibold text-primary-hover">{applyTitleTemplate(draft, noteTitle)}</p>
                  <p className="text-xs text-ink-2">{noteDescription}</p>
                </div>
                <div className="overflow-hidden rounded-md ring-1 ring-line" data-testid="og-card">
                  {note.image || s.ogImage ? <MediaImg src={note.image || s.ogImage} alt="" className="aspect-[1200/630] w-full object-cover" /> : <div className="flex aspect-[1200/630] items-center justify-center bg-hover text-xs text-ink-secondary">Sin imagen</div>}
                  <div className="bg-canvas p-2">
                    <p className="text-xs text-ink-secondary uppercase">{host}</p>
                    <p className="text-sm font-semibold">{noteTitle}</p>
                    <p className="text-xs text-ink-secondary">{s.shareSiteName}</p>
                  </div>
                </div>
                <ul className="space-y-0.5 text-xs text-ink-secondary">
                  <li>Título: {note.seo.title.trim() ? 'propio de la nota (meta título)' : 'título de la nota + plantilla del sitio'}</li>
                  <li>Descripción: {note.seo.description.trim() ? 'propia de la nota' : note.copete ? 'bajada de la nota' : 'descripción predeterminada del sitio'}</li>
                  <li>Imagen: {note.image ? 'imagen principal de la nota' : s.ogImage ? 'imagen predeterminada del sitio' : 'ninguna'}</li>
                </ul>
              </div>
            </PreviewFrame>
          )}
        </>
      }
    />
  )
}

// ---------------------------------------------------------------------------
// Integraciones
// ---------------------------------------------------------------------------

function IdListEditor({ list, label, placeholder }: { list: 'analytics' | 'external'; label: string; placeholder: string }) {
  const { draft, update, errors } = useSettings()
  const items = draft.integrations[list]
  const set = (next: IntegrationId[]) => update((d) => ({ ...d, integrations: { ...d.integrations, [list]: next } }))
  return (
    <fieldset className="space-y-2" data-testid={`ids-${list}`}>
      <legend className="mb-1 text-label font-semibold text-ink">{label}</legend>
      {items.length === 0 && <p className="text-xs text-ink-secondary">Ninguno.</p>}
      {items.map((it, i) => (
        <div key={it.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-2">
          <div>
            <TextInput value={it.name} placeholder="Servicio" aria-label={`Servicio ${i + 1}`} onChange={(e) => set(items.map((x) => (x.id === it.id ? { ...x, name: e.target.value } : x)))} aria-invalid={Boolean(errors[`integrations.${list}.${i}.name`])} className="h-9" />
            {errors[`integrations.${list}.${i}.name`] && <p className="mt-0.5 text-xs text-danger-ink">{errors[`integrations.${list}.${i}.name`]}</p>}
          </div>
          <div>
            <TextInput
              value={it.value}
              placeholder={placeholder}
              aria-label={`Identificador ${i + 1}`}
              onChange={(e) => set(items.map((x) => (x.id === it.id ? { ...x, value: e.target.value.trim() } : x)))}
              aria-invalid={Boolean(errors[`integrations.${list}.${i}.value`])}
              className="h-9 font-mono text-xs"
              spellCheck={false}
              autoComplete="off"
            />
            {errors[`integrations.${list}.${i}.value`] && <p className="mt-0.5 text-xs text-danger-ink">{errors[`integrations.${list}.${i}.value`]}</p>}
          </div>
          <IconButton label={`Quitar ${it.name || 'identificador'}`} onClick={() => set(items.filter((x) => x.id !== it.id))}>
            <Trash2 className="size-4" />
          </IconButton>
        </div>
      ))}
      <Button size="sm" variant="ghost" onClick={() => set([...items, { id: uid('int'), name: '', value: '' }])} disabled={items.length >= 10}>
        <Plus className="size-3.5" aria-hidden /> Agregar identificador
      </Button>
    </fieldset>
  )
}

export function IntegrationsSection() {
  return (
    <SectionLayout
      form={
        <>
          <Notice tone="warning">
            Solo identificadores públicos (los que igual aparecen en el código de una página). No se guardan claves privadas, tokens ni contraseñas: si un valor lo parece, se rechaza. Estos datos no
            agregan scripts al panel ni a las vistas previas.
          </Notice>
          <FormCard title="Analítica">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField path="integrations.googleAnalyticsId" label="Google Analytics 4" placeholder="G-XXXXXXXXXX" spellCheck={false} />
              <TextField path="integrations.tagManagerId" label="Google Tag Manager" placeholder="GTM-XXXXXXX" spellCheck={false} />
            </div>
            <IdListEditor list="analytics" label="Otros servicios analíticos" placeholder="ID público" />
          </FormCard>
          <FormCard title="Integraciones externas">
            <IdListEditor list="external" label="Identificadores" placeholder="ID de cuenta o de sitio" />
          </FormCard>
        </>
      }
      preview={
        <FormCard title="Pendiente de backend seguro">
          <p className="flex items-start gap-2 text-sm text-ink-2">
            <LockKeyhole className="mt-0.5 size-4 shrink-0 text-ink-secondary" aria-hidden />
            Las integraciones que necesitan credenciales privadas (APIs de redes sociales, envío de newsletters, servicios de pago, almacenamiento en la nube) se configurarán cuando exista un backend que guarde los secretos cifrados del lado del servidor. Nunca en el navegador.
          </p>
        </FormCard>
      }
    />
  )
}
