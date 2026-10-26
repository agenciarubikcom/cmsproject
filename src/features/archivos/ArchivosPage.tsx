// /archivos · Biblioteca de archivos (ADR 0016): subir, buscar, describir y ver dónde se usa cada imagen
// o clip de video. Un archivo en uso no se puede eliminar (primero hay que quitarlo de donde está).
import { Search, Trash2, Upload } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { control, Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { MediaImg } from '../../components/ui/MediaImg'
import { Notice } from '../../components/ui/Notice'
import { PageHeader } from '../../components/ui/PageHeader'
import { useToast } from '../../components/ui/toastContext'
import { filterLabelClass, surfaceClass } from '../../components/ui/uiStyles'
import { storageEstimate } from '../../lib/mediaDb'
import { mediaRef } from '../../lib/mediaRef'
import { useMediaUrl } from '../../lib/mediaUrl'
import { useArchivos } from './archivosStoreContext'
import { MediaThumb } from './MediaThumb'
import { filterAssets, FORMAT_LABEL, formatBytes, formatDuration, MEDIA_LIMITS, UPLOAD_ACCEPT, validateAssetMeta, type MediaKindFilter, type MediaSort } from './model'
import type { MediaAsset } from './types'
import { reportUpload } from './uploadFeedback'
import { useMediaUsage } from './useMediaUsage'
import { useAccess } from '../usuarios/usuariosStoreContext'
import type { MediaUse } from './usage'

export function ArchivosPage() {
  const { assets, missing, unavailable, upload, browserPending, copyFromBrowser } = useArchivos()
  // Permisos simulados (ADR 0017): subir y editar o eliminar van por separado.
  const { can } = useAccess()
  const canUpload = can('archivos.subir')
  const usage = useMediaUsage()
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<MediaKindFilter>('todos')
  const [sort, setSort] = useState<MediaSort>('recientes')
  const [selected, setSelected] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [estimate, setEstimate] = useState<{ usage: number; quota: number } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const shown = useMemo(() => filterAssets(assets, { query, kind, sort }), [assets, query, kind, sort])
  const total = useMemo(() => assets.reduce((s, a) => s + a.bytes, 0), [assets])
  const current = assets.find((a) => a.id === selected) ?? null

  useEffect(() => {
    let alive = true
    void storageEstimate().then((e) => alive && setEstimate(e))
    return () => {
      alive = false
    }
  }, [assets.length])

  const doUpload = async (files: File[]) => {
    if (!files.length || !canUpload) return
    setBusy(true)
    const out = await upload(files)
    setBusy(false)
    reportUpload(out, toast)
    if (out.assets.length) setSelected(out.assets[0].id)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    void doUpload([...e.dataTransfer.files])
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        title="Archivos"
        description="Imágenes y clips de video del medio. Se suben una vez y se usan en notas, promos, portadas, banners y General: cada lugar guarda solo la referencia."
        actions={
          <>
            <Button variant="primary" onClick={() => fileRef.current?.click()} disabled={busy || Boolean(unavailable) || !canUpload} title={canUpload ? undefined : 'Tu perfil no permite subir archivos.'} data-testid="archivos-upload-button">
              <Upload className="size-4" aria-hidden /> {busy ? 'Subiendo…' : 'Subir archivos'}
            </Button>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept={UPLOAD_ACCEPT}
              className="sr-only"
              tabIndex={-1}
              aria-label="Subir archivos a la biblioteca"
              onChange={(e) => {
                const files = [...(e.target.files ?? [])]
                e.target.value = ''
                void doUpload(files)
              }}
              data-testid="archivos-upload"
            />
          </>
        }
      />

      <div className="space-y-4 p-5 sm:p-6">
        {unavailable && <Notice tone="warning">{unavailable} Se pueden ver los datos, pero no subir ni mostrar archivos.</Notice>}
        {browserPending.length > 0 && (
          <section className={`flex flex-wrap items-center gap-3 p-3 ${surfaceClass}`} aria-label="Archivos que quedaron en este navegador" data-testid="archivos-browser-pending">
            <p className="min-w-0 flex-1 text-sm text-ink-2">
              Hay {browserPending.length} {browserPending.length === 1 ? 'archivo subido antes que quedó' : 'archivos subidos antes que quedaron'} solo en este navegador. Copialos a la base para que se vean en cualquier navegador; conservan su identificador, así las notas y portadas que los usan siguen andando.
            </p>
            <Button
              onClick={async () => {
                setBusy(true)
                const r = await copyFromBrowser()
                setBusy(false)
                if (r.copied) toast.success(r.copied === 1 ? 'Se copió 1 archivo a la base.' : `Se copiaron ${r.copied} archivos a la base.`)
                if (r.errors.length) toast.error(`No se copiaron ${r.errors.length}: ${r.errors.map((e) => `${e.name} (${e.error})`).join('; ')}`)
              }}
              disabled={busy || !canUpload}
              title={canUpload ? undefined : 'Tu perfil no permite subir archivos.'}
              data-testid="archivos-copy-browser"
            >
              <Upload className="size-4" aria-hidden /> Copiar a la base
            </Button>
          </section>
        )}

        <section aria-label="Búsqueda y filtros" className={`flex flex-wrap items-end gap-3 p-3 ${surfaceClass}`}>
          <label className="relative min-w-56 flex-[2_1_14rem]">
            <span className={filterLabelClass}>Buscar</span>
            <Search className="pointer-events-none absolute bottom-2.5 left-3 size-4 text-ink-muted" aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nombre, texto alternativo, crédito o etiqueta" className={`${control} h-9 pl-9`} data-testid="archivos-search" />
          </label>
          <label className="min-w-36 flex-1">
            <span className={filterLabelClass}>Tipo</span>
            <Select value={kind} onChange={(e) => setKind(e.target.value as MediaKindFilter)} data-testid="archivos-kind">
              <option value="todos">Todos</option>
              <option value="image">Imágenes</option>
              <option value="video">Videos</option>
            </Select>
          </label>
          <label className="min-w-36 flex-1">
            <span className={filterLabelClass}>Orden</span>
            <Select value={sort} onChange={(e) => setSort(e.target.value as MediaSort)} data-testid="archivos-sort">
              <option value="recientes">Más recientes</option>
              <option value="nombre">Nombre</option>
              <option value="peso">Más pesados</option>
            </Select>
          </label>
          <p className="ml-auto pb-2 text-xs text-ink-secondary" data-testid="archivos-count">
            {assets.length} {assets.length === 1 ? 'archivo' : 'archivos'} · {formatBytes(total)}
            {estimate && estimate.quota > 0 && <> · el navegador permite hasta {formatBytes(estimate.quota)}</>}
          </p>
        </section>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <section
            aria-label="Biblioteca"
            className={`relative min-h-64 flex-1 rounded-lg ${dragging ? 'ring-2 ring-primary ring-offset-2' : ''}`}
            onDragOver={(e) => {
              if (![...e.dataTransfer.types].includes('Files')) return
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false)
            }}
            onDrop={onDrop}
            data-testid="archivos-dropzone"
          >
            {shown.length === 0 ? (
              <div className={`flex flex-col items-center justify-center gap-2 px-6 py-16 text-center ${surfaceClass} border-dashed`}>
                <Upload className="size-6 text-ink-muted" aria-hidden />
                <p className="text-sm font-semibold text-ink">{assets.length ? 'Ningún archivo coincide con la búsqueda.' : 'La biblioteca está vacía.'}</p>
                <p className="max-w-md text-label text-ink-secondary">Arrastrá imágenes o videos acá, o usá “Subir archivos”. Imágenes de hasta {formatBytes(MEDIA_LIMITS.imageBytes)}; videos MP4 o WebM de hasta {formatBytes(MEDIA_LIMITS.videoBytes)} y {MEDIA_LIMITS.videoSeconds} s.</p>
              </div>
            ) : (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-3" data-testid="archivos-grid">
                {shown.map((a) => {
                  const uses = usage.get(a.id)?.length ?? 0
                  const active = a.id === selected
                  return (
                    <li key={a.id}>
                      <button
                        type="button"
                        onClick={() => setSelected(active ? null : a.id)}
                        aria-pressed={active}
                        className={`group block w-full overflow-hidden rounded-lg border bg-surface text-left transition-colors hover:border-ink-muted focus-visible:shadow-[var(--focus-ring)] focus-visible:outline-none ${active ? 'border-primary ring-2 ring-primary' : 'border-line'}`}
                        data-testid={`media-card-${a.id}`}
                      >
                        <MediaThumb asset={a} missing={missing.has(a.id)} className="aspect-[4/3] w-full border-b border-line-soft" />
                        <span className="block space-y-0.5 p-2.5">
                          <span className="block truncate text-label font-semibold text-ink">{a.name}</span>
                          <span className="block truncate text-xs text-ink-secondary">
                            {FORMAT_LABEL[a.format]} · {formatBytes(a.bytes)}
                          </span>
                          <span className={`block text-xs ${uses ? 'text-success-ink' : 'text-ink-secondary'}`}>{uses ? `En uso (${uses})` : 'Sin uso'}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {dragging && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg bg-primary-soft/90 text-sm font-semibold text-primary-hover" aria-hidden>
                Soltá los archivos para subirlos a la biblioteca
              </div>
            )}
          </section>

          {current ? (
            <MediaDetail key={current.id} asset={current} missing={missing.has(current.id)} uses={usage.get(current.id) ?? []} onRemoved={() => setSelected(null)} />
          ) : (
            <aside className={`hidden p-5 text-label text-ink-secondary lg:block lg:w-[22rem] ${surfaceClass}`}>Elegí un archivo para ver sus datos, editarlos y saber dónde se usa.</aside>
          )}
        </div>
      </div>
    </div>
  )
}

function MediaDetail({ asset, missing, uses, onRemoved }: { asset: MediaAsset; missing: boolean; uses: MediaUse[]; onRemoved: () => void }) {
  const { update, remove } = useArchivos()
  const canManage = useAccess().can('archivos.gestionar')
  const toast = useToast()
  const confirm = useConfirm()
  const [name, setName] = useState(asset.name)
  const [alt, setAlt] = useState(asset.alt)
  const [credit, setCredit] = useState(asset.credit)
  const [tags, setTags] = useState(asset.tags.join(', '))
  const tagList = tags.split(',').map((t) => t.trim()).filter(Boolean)
  const errors = validateAssetMeta({ name, alt, credit, tags: tagList })
  const dirty = name !== asset.name || alt !== asset.alt || credit !== asset.credit || tagList.join(',') !== asset.tags.join(',')
  const { src } = useMediaUrl(mediaRef(asset.id))

  const save = async () => {
    if (Object.keys(errors).length) return
    if (await update(asset.id, { name, alt, credit, tags: tagList })) toast.success('Se guardaron los datos del archivo.')
  }

  const del = async () => {
    const ok = await confirm({ title: 'Eliminar archivo', message: `Se elimina “${asset.name}” de la biblioteca. No se puede deshacer.`, confirmLabel: 'Eliminar' })
    if (ok && (await remove(asset.id))) {
      toast.success(`Se eliminó “${asset.name}”.`)
      onRemoved()
    }
  }

  return (
    <aside className={`w-full shrink-0 overflow-hidden lg:sticky lg:top-4 lg:w-[22rem] ${surfaceClass}`} aria-label={`Datos de ${asset.name}`} data-testid="media-detail">
      <div className="flex aspect-[4/3] items-center justify-center border-b border-line-soft bg-[repeating-conic-gradient(var(--color-hover)_0_25%,var(--color-surface)_0_50%)] bg-[length:16px_16px]">
        {missing ? (
          <p className="p-4 text-center text-label text-danger-ink">Falta el archivo: sus datos están, pero el contenido no se encuentra en este navegador.</p>
        ) : asset.kind === 'video' ? (
          src && <video src={src} controls muted playsInline loop className="max-h-full max-w-full" data-testid="media-detail-video" />
        ) : (
          <MediaImg src={mediaRef(asset.id)} alt={asset.alt} className="max-h-full max-w-full object-contain" data-testid="media-detail-image" />
        )}
      </div>
      <fieldset disabled={!canManage} className="min-w-0 space-y-4 p-4">
        {!canManage && <Notice tone="info">Tu perfil no permite editar ni eliminar archivos.</Notice>}
        <Field label="Nombre" htmlFor="media-name" error={errors.name}>
          <TextInput id="media-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={MEDIA_LIMITS.name} aria-invalid={Boolean(errors.name)} data-testid="media-name" />
        </Field>
        {asset.kind === 'image' && (
          <Field label="Texto alternativo" htmlFor="media-alt" error={errors.alt} hint="Qué muestra la imagen. Se propone al usarla; cada lugar puede ajustarlo.">
            <TextArea id="media-alt" rows={2} value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={MEDIA_LIMITS.alt} data-testid="media-alt" />
          </Field>
        )}
        <Field label="Crédito" htmlFor="media-credit" error={errors.credit}>
          <TextInput id="media-credit" value={credit} onChange={(e) => setCredit(e.target.value)} placeholder="Fotógrafo / agencia" maxLength={MEDIA_LIMITS.credit} data-testid="media-credit" />
        </Field>
        <Field label="Etiquetas" htmlFor="media-tags" error={errors.tags} hint="Separadas por coma. Sirven para buscar.">
          <TextInput id="media-tags" value={tags} onChange={(e) => setTags(e.target.value)} data-testid="media-tags" />
        </Field>
        <Button variant="primary" className="w-full" disabled={!dirty || Object.keys(errors).length > 0} onClick={() => void save()} data-testid="media-save">
          Guardar datos
        </Button>

        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-line-soft pt-3 text-xs">
          <dt className="text-ink-secondary">Tipo</dt>
          <dd className="text-ink-2">
            {asset.kind === 'video' ? 'Video' : 'Imagen'} {FORMAT_LABEL[asset.format]}
          </dd>
          {asset.width > 0 && (
            <>
              <dt className="text-ink-secondary">Tamaño</dt>
              <dd className="text-ink-2">
                {asset.width} × {asset.height} px
              </dd>
            </>
          )}
          {asset.kind === 'video' && (
            <>
              <dt className="text-ink-secondary">Duración</dt>
              <dd className="text-ink-2">{formatDuration(asset.duration ?? 0)}</dd>
            </>
          )}
          <dt className="text-ink-secondary">Peso</dt>
          <dd className="text-ink-2">{formatBytes(asset.bytes)}</dd>
          <dt className="text-ink-secondary">Subido</dt>
          <dd className="text-ink-2">{new Date(asset.createdAt).toLocaleString('es-UY', { dateStyle: 'medium', timeStyle: 'short' })}</dd>
        </dl>

        <div className="border-t border-line-soft pt-3" data-testid="media-usage">
          <p className="mb-1.5 text-label font-semibold text-ink">Dónde se usa</p>
          {uses.length === 0 ? (
            <p className="text-xs text-ink-secondary">En ningún lugar guardado.</p>
          ) : (
            <ul className="space-y-1">
              {uses.map((u, i) => (
                <li key={`${u.to}-${i}`} className="text-xs">
                  <span className="text-ink-secondary">{u.module} › </span>
                  <Link to={u.to} className="font-semibold text-primary hover:underline">
                    {u.label}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-line-soft pt-3">
          <Button variant="ghost" className="w-full text-danger-ink hover:text-danger-ink" disabled={uses.length > 0} onClick={() => void del()} data-testid="media-delete">
            <Trash2 className="size-4" aria-hidden /> Eliminar de la biblioteca
          </Button>
          {uses.length > 0 && <p className="mt-1.5 text-xs text-ink-secondary">Está en uso: para eliminarlo, primero quitalo de esos lugares.</p>}
        </div>
      </fieldset>
    </aside>
  )
}
