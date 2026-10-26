// Selector de la biblioteca (ADR 0016): elegir un archivo existente o subir uno nuevo para usarlo en un
// campo. Muestra todos los archivos; los que no sirven en ese lugar (tipo, formato o peso) aparecen
// deshabilitados con el motivo. Subir desde acá guarda en la biblioteca y, si sirve, lo usa enseguida.
import { Search, Upload } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { control } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/toastContext'
import { useArchivos } from './archivosStoreContext'
import { MediaThumb } from './MediaThumb'
import { acceptProblem, FORMAT_LABEL, filterAssets, formatBytes, MEDIA_MIME } from './model'
import type { MediaAccept, MediaAsset } from './types'
import { reportUpload } from './uploadFeedback'
import { useAccess } from '../usuarios/usuariosStoreContext'

interface Props {
  open: boolean
  onClose: () => void
  onPick: (asset: MediaAsset) => void
  accept: MediaAccept
  title?: string
  /** Archivo elegido ahora (se marca). */
  currentId?: string | null
}

export function MediaPicker({ open, onClose, onPick, accept, title, currentId }: Props) {
  const { assets, missing, upload, unavailable } = useArchivos()
  const canUpload = useAccess().can('archivos.subir')
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const onlyVideo = accept.kinds.length === 1 && accept.kinds[0] === 'video'
  const shown = useMemo(() => {
    const list = filterAssets(assets, { query, kind: accept.kinds.length === 1 ? accept.kinds[0] : 'todos' })
    // Primero los que sirven acá.
    return [...list.filter((a) => !acceptProblem(a, accept)), ...list.filter((a) => acceptProblem(a, accept))]
  }, [assets, query, accept])
  const acceptAttr = (accept.formats ?? (Object.keys(MEDIA_MIME) as (keyof typeof MEDIA_MIME)[]).filter((f) => accept.kinds.includes(f === 'mp4' || f === 'webm' ? 'video' : 'image')))
    .map((f) => MEDIA_MIME[f])
    .join(',')

  const pick = (a: MediaAsset) => {
    onPick(a)
    onClose()
  }

  const onFiles = async (files: File[]) => {
    if (!files.length) return
    setBusy(true)
    const out = await upload(files)
    setBusy(false)
    reportUpload(out, toast)
    const first = out.assets[0]
    if (first) {
      const problem = acceptProblem(first, accept)
      if (problem) toast.error(`Quedó en la biblioteca, pero no sirve acá: ${problem}`)
      else pick(first)
    }
  }

  const rules = [accept.formats ? accept.formats.map((f) => FORMAT_LABEL[f]).join(', ') : onlyVideo ? 'MP4 o WebM' : null, accept.maxBytes ? `hasta ${formatBytes(accept.maxBytes)}` : null].filter(Boolean).join(', ')

  return (
    <Modal open={open} onClose={onClose} title={title ?? (onlyVideo ? 'Elegir un video' : 'Elegir una imagen')} subtitle={`Biblioteca de archivos${rules ? ` · acá sirven: ${rules}` : ''}`} width="xl">
      <div className="space-y-3" data-testid="media-picker">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-56 flex-1">
            <span className="sr-only">Buscar en la biblioteca</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nombre, texto alternativo o etiqueta" className={`${control} h-9 pl-9`} data-testid="media-picker-search" />
          </label>
          <Button onClick={() => fileRef.current?.click()} disabled={busy || Boolean(unavailable) || !canUpload} title={canUpload ? undefined : 'Tu perfil no permite subir archivos: elegí uno de la biblioteca.'}>
            <Upload className="size-4" aria-hidden /> {busy ? 'Subiendo…' : onlyVideo ? 'Subir video' : 'Subir imagen'}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept={acceptAttr}
            className="sr-only"
            tabIndex={-1}
            aria-label="Subir a la biblioteca"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])]
              e.target.value = ''
              void onFiles(files)
            }}
            data-testid="media-picker-upload"
          />
        </div>
        {shown.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line px-4 py-10 text-center text-label text-ink-secondary">{assets.length ? 'Ningún archivo coincide con la búsqueda.' : 'La biblioteca está vacía: subí el primer archivo.'}</p>
        ) : (
          <ul className="grid max-h-[60vh] grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3 overflow-y-auto p-0.5">
            {shown.map((a) => {
              const problem = missing.has(a.id) ? 'Falta el archivo.' : acceptProblem(a, accept)
              const current = a.id === currentId
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    disabled={Boolean(problem)}
                    onClick={() => pick(a)}
                    aria-label={`Usar ${a.name}`}
                    aria-pressed={current}
                    title={problem ?? a.name}
                    className={`block w-full overflow-hidden rounded-lg border text-left focus-visible:shadow-[var(--focus-ring)] focus-visible:outline-none disabled:cursor-not-allowed ${current ? 'border-primary ring-2 ring-primary' : 'border-line hover:border-ink-muted'} ${problem ? 'opacity-55' : ''}`}
                    data-testid={`pick-${a.id}`}
                  >
                    <MediaThumb asset={a} missing={missing.has(a.id)} className="aspect-[4/3] w-full border-b border-line-soft" />
                    <span className="block p-2">
                      <span className="block truncate text-xs font-semibold text-ink">{a.name}</span>
                      <span className="block truncate text-xs text-ink-secondary">{problem ?? `${FORMAT_LABEL[a.format]} · ${formatBytes(a.bytes)}`}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Modal>
  )
}
