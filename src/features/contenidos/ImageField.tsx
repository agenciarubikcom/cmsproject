import { ImagePlus, Images, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { MediaImg } from '../../components/ui/MediaImg'
import { useToast } from '../../components/ui/toastContext'
import { mediaIdOf, mediaRef } from '../../lib/mediaRef'
import { useArchivos } from '../archivos/archivosStoreContext'
import { MediaPicker } from '../archivos/MediaPicker'
import type { MediaAccept, MediaAsset } from '../archivos/types'
import { reportUpload } from '../archivos/uploadFeedback'
import { useAccess } from '../usuarios/usuariosStoreContext'

/** Imágenes de la nota y de su promo: cualquier imagen de la biblioteca. */
const ACCEPT: MediaAccept = { kinds: ['image'], formats: ['jpeg', 'png', 'webp', 'gif', 'svg'] }

interface ImageFieldProps {
  value: string
  onChange: (src: string) => void
  /** Al elegir o subir un archivo de la biblioteca (para proponer su texto alternativo y su crédito). */
  onAsset?: (asset: MediaAsset) => void
  /** Texto alternativo actual (para el atributo alt de la miniatura). */
  alt: string
  /** Para usar más de un campo en la misma pantalla (ids y data-testid). Por defecto, 'image'. */
  idPrefix?: string
  /** Texto cuando no hay imagen. */
  emptyLabel?: string
}

/**
 * Imagen de una nota desde la biblioteca de archivos (ADR 0016): se elige de la biblioteca o se sube
 * (y queda en la biblioteca para reutilizarla). La nota guarda solo la referencia `media:<id>`.
 */
export function ImageField({ value, onChange, onAsset, alt, idPrefix = 'image', emptyLabel = 'Sin imagen principal' }: ImageFieldProps) {
  const { upload, unavailable } = useArchivos()
  const canUpload = useAccess().can('archivos.subir')
  const toast = useToast()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const choose = (asset: MediaAsset) => {
    onChange(mediaRef(asset.id))
    onAsset?.(asset)
  }

  const onFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = ''
    if (!file) return
    setBusy(true)
    const out = await upload([file])
    setBusy(false)
    reportUpload(out, toast)
    const asset = out.assets[0]
    if (asset && asset.kind !== 'image') toast.error('Acá va una imagen: el video quedó en la biblioteca.')
    else if (asset) choose(asset)
  }

  return (
    <div className="space-y-2" id={`field-${idPrefix}`} tabIndex={-1}>
      {value ? (
        <MediaImg src={value} alt={alt || 'Imagen sin texto alternativo'} className="aspect-video w-full rounded-md object-cover ring-1 ring-line-soft" data-testid={`${idPrefix}-preview`} />
      ) : (
        <div className="flex aspect-video w-full flex-col items-center justify-center gap-1 rounded-md border border-dashed border-line bg-canvas text-xs text-ink-secondary">
          <ImagePlus className="size-6 text-ink-muted" aria-hidden />
          {emptyLabel}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => setPickerOpen(true)} data-testid={`${idPrefix}-library`}>
          <Images className="size-3.5" aria-hidden /> Biblioteca
        </Button>
        <Button size="sm" onClick={() => fileRef.current?.click()} disabled={busy || Boolean(unavailable) || !canUpload} title={canUpload ? undefined : 'Tu perfil no permite subir archivos: elegí uno de la biblioteca.'}>
          <Upload className="size-3.5" aria-hidden /> {busy ? 'Subiendo…' : 'Subir'}
        </Button>
        {value && (
          <Button size="sm" variant="ghost" onClick={() => onChange('')}>
            <Trash2 className="size-3.5" aria-hidden /> Quitar
          </Button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
          className="sr-only"
          tabIndex={-1}
          aria-label={idPrefix === 'image' ? 'Subir imagen principal' : 'Subir imagen'}
          onChange={(e) => void onFile(e.target.files?.[0])}
          data-testid={`${idPrefix}-upload`}
        />
      </div>
      <p className="text-xs text-ink-secondary">Lo que subas queda en la biblioteca (Archivos) para reutilizarlo.</p>
      <MediaPicker open={pickerOpen} onClose={() => setPickerOpen(false)} onPick={choose} accept={ACCEPT} currentId={mediaIdOf(value)} />
    </div>
  )
}
