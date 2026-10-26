import { ImagePlus, Images, Link2, Trash2, Upload } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useArchivos } from '../../features/archivos/archivosStoreContext'
import { MediaPicker } from '../../features/archivos/MediaPicker'
import { useAccess } from '../../features/usuarios/usuariosStoreContext'
import type { MediaAccept } from '../../features/archivos/types'
import { acceptAttr, formatsLabel, isHttpsImageUrl, readImageFile, type ImageRules } from '../../lib/imageSafety'
import { mediaIdOf, mediaRef } from '../../lib/mediaRef'
import { Button } from './Button'
import { TextInput } from './Field'
import { MediaImg } from './MediaImg'
import { useToast } from './toastContext'

interface ImageInputProps {
  /** Id base: los data-testid son `${id}-file`, `${id}-url`, `${id}-preview` y el mensaje `${id}-error`. */
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  rules: ImageRules
  /** Error externo (validación del formulario). */
  error?: string
  hint?: string
  previewClass?: string
  /** Etiquetas de los botones cuando ya hay una imagen. */
  replaceLabel?: string
}

/**
 * Imagen de la biblioteca de archivos (ADR 0016), por archivo local o por URL https, con
 * previsualización. Antes de subir se validan las reglas de este lugar (formato, peso y, en los SVG,
 * que no tengan contenido activo; lib/imageSafety); lo subido queda en la biblioteca y el campo guarda
 * la referencia `media:<id>`. Se muestra siempre con <img>, nunca en línea.
 */
export function ImageInput({ id, label, value, onChange, rules, error, hint, previewClass = 'max-h-16', replaceLabel = 'Reemplazar' }: ImageInputProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const urlId = useId()
  const { upload, unavailable } = useArchivos()
  const canUpload = useAccess().can('archivos.subir')
  const toast = useToast()
  const [pickerOpen, setPickerOpen] = useState(false)
  const accept: MediaAccept = { kinds: ['image'], formats: rules.formats, maxBytes: rules.maxBytes }
  const [url, setUrl] = useState(value.startsWith('https://') ? value : '')
  const [localError, setLocalError] = useState<string | null>(null)
  const [broken, setBroken] = useState<string | null>(null)

  const onFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = ''
    if (!file) return
    setLocalError(null)
    // Primero las reglas de este lugar; después, a la biblioteca.
    const result = await readImageFile(file, rules)
    if (!result.ok) {
      setLocalError(result.error)
      return
    }
    const out = await upload([file])
    if (out.reused) toast.info('Ese archivo ya estaba en la biblioteca: se usa el mismo.')
    const asset = out.assets[0]
    if (!asset) {
      setLocalError(out.errors[0]?.error ?? 'No se pudo guardar en la biblioteca.')
      return
    }
    setBroken(null)
    onChange(mediaRef(asset.id))
  }

  const shown = localError ?? (broken === value && value ? 'No se pudo cargar la imagen. Revisá la URL o subí el archivo.' : null) ?? error
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-semibold text-ink">{label}</p>
      <div className="flex items-start gap-3">
        <div className="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[repeating-conic-gradient(var(--color-hover)_0_25%,var(--color-surface)_0_50%)] bg-[length:16px_16px] ring-1 ring-line-soft">
          {value ? (
            <MediaImg src={value} alt={`Vista previa: ${label}`} className={`w-auto max-w-full object-contain ${previewClass}`} data-testid={`${id}-preview`} onError={() => setBroken(value)} onLoad={() => setBroken(null)} />
          ) : (
            <ImagePlus className="size-6 text-ink-muted" aria-hidden />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setPickerOpen(true)} data-testid={`${id}-library`}>
              <Images className="size-3.5" aria-hidden /> Biblioteca
            </Button>
            <Button size="sm" onClick={() => fileRef.current?.click()} disabled={Boolean(unavailable) || !canUpload} title={canUpload ? undefined : 'Tu perfil no permite subir archivos: elegí uno de la biblioteca.'}>
              <Upload className="size-3.5" aria-hidden /> {value ? replaceLabel : 'Subir archivo'}
            </Button>
            {value && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  onChange('')
                  setUrl('')
                  setLocalError(null)
                }}
              >
                <Trash2 className="size-3.5" aria-hidden /> Quitar
              </Button>
            )}
            <input ref={fileRef} type="file" accept={acceptAttr(rules.formats)} className="sr-only" tabIndex={-1} aria-label={`Subir ${label}`} onChange={(e) => void onFile(e.target.files?.[0])} data-testid={`${id}-file`} />
          </div>
          <div className="flex gap-2">
            <label htmlFor={urlId} className="sr-only">
              URL de {label}
            </label>
            <TextInput id={urlId} value={url} placeholder="https://…" onChange={(e) => setUrl(e.target.value)} className="h-8 min-w-0 text-xs" data-testid={`${id}-url`} spellCheck={false} />
            <Button
              size="sm"
              onClick={() => {
                if (!isHttpsImageUrl(url.trim())) {
                  setLocalError('Ingresá una URL https completa.')
                  return
                }
                setLocalError(null)
                setBroken(null)
                onChange(url.trim())
              }}
            >
              <Link2 className="size-3.5" aria-hidden /> Usar URL
            </Button>
          </div>
          <p className={`text-xs ${shown ? 'text-danger-ink' : 'text-ink-secondary'}`} id={`${id}-error`} role={shown ? 'alert' : undefined}>
            {shown ?? hint ?? `${formatsLabel(rules.formats)}, hasta ${Math.round(rules.maxBytes / 1000)} KB.`}
          </p>
        </div>
      </div>
      <MediaPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={`Elegir: ${label}`}
        accept={accept}
        currentId={mediaIdOf(value)}
        onPick={(a) => {
          setLocalError(null)
          setBroken(null)
          setUrl('')
          onChange(mediaRef(a.id))
        }}
      />
    </div>
  )
}
