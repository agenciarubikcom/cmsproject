// Panel “Promo” del editor de noticias (ADR 0014): cómo se ve la nota cuando aparece agrupada.
// Lo que queda vacío se toma de la nota; la vista previa muestra el resultado.
import { Film, RotateCcw, Trash2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { useToast } from '../../components/ui/toastContext'
import { mediaIdOf, mediaRef } from '../../lib/mediaRef'
import { useArchivos } from '../archivos/archivosStoreContext'
import { MediaPicker } from '../archivos/MediaPicker'
import { MediaThumb } from '../archivos/MediaThumb'
import { FORMAT_LABEL, formatBytes, formatDuration } from '../archivos/model'
import { CharCounter } from './CharCounter'
import { ImageField } from './ImageField'
import { PromoMedia } from './PromoMedia'
import { SegmentTimeline } from './SegmentTimeline'
import { parseVideoUrl, parseYouTube, PROMO_LIMITS, PROMO_TITLE_SIZES, PROMO_VIDEO, promoTitleStyle, promoView, type NotePromo, type PromoTitleSize } from './promo'
import type { NoteErrors, NoteField } from './selectors'
import type { Note } from './types'

interface Props {
  note: Note
  errors: NoteErrors
  onChange: (promo: NotePromo | undefined) => void
}

/** Saca los campos vacíos; sin nada, la nota no tiene promo (undefined). */
function clean(p: NotePromo): NotePromo | undefined {
  const out: NotePromo = {}
  if (p.volanta) out.volanta = p.volanta
  if (p.title) out.title = p.title
  if (p.copete) out.copete = p.copete
  if (p.image) {
    out.image = p.image
    if (p.imageAlt) out.imageAlt = p.imageAlt
  }
  if (p.video) out.video = p.video
  if (p.clip) out.clip = p.clip
  if (p.titleSize) out.titleSize = p.titleSize
  return Object.keys(out).length ? out : undefined
}

export function PromoPanel({ note, errors, onChange }: Props) {
  const promo = note.promo ?? {}
  const set = (patch: Partial<NotePromo>) => onChange(clean({ ...promo, ...patch }))
  const view = promoView(note)
  const toast = useToast()
  const { byId, missing } = useArchivos()
  const [clipPicker, setClipPicker] = useState(false)
  const clipId = mediaIdOf(promo.clip)
  const clipAsset = clipId ? byId(clipId) : undefined
  // Clip propio desde una URL directa (no de la biblioteca): se muestra en el campo de video para poder editarlo.
  const clipUrl = promo.clip && !clipId ? promo.clip : ''
  const [videoText, setVideoText] = useState(() => (promo.video ? `https://youtu.be/${promo.video.id}${promo.video.start ? `?t=${promo.video.start}` : ''}` : clipUrl))

  const trimmed = videoText.trim()
  const parsed = trimmed ? parseYouTube(videoText) : null
  const videoError = trimmed && !parsed && !parseVideoUrl(videoText) ? 'Pegá un enlace de YouTube (https://youtu.be/… o youtube.com/watch?v=…) o una dirección directa a un video .mp4 o .webm.' : undefined
  const describe = (f: NoteField) => (errors[f] ? `field-${f}-error` : undefined)
  // Duración que avisa el reproductor de la vista de la promo (por video).
  const [duration, setDuration] = useState<{ id: string; seconds: number }>()
  const videoId = promo.video?.id
  const onInfo = useCallback(
    (i: { duration?: number }) => {
      if (videoId && i.duration) setDuration((d) => (d?.id === videoId && d.seconds === i.duration ? d : { id: videoId, seconds: i.duration! }))
    },
    [videoId],
  )
  const knownDuration = duration && duration.id === videoId ? duration.seconds : undefined
  const videoUrl = (id: string, start?: number) => `https://youtu.be/${id}${start ? `?t=${start}` : ''}`

  return (
    <div className="space-y-4" data-testid="promo-panel">
      <p className="text-xs text-ink-secondary">
        Cómo se ve esta nota cuando aparece <strong className="text-ink-2">agrupada</strong> (portadas, listados, grillas y bloques dentro de otras notas). Lo que dejes vacío se toma de la nota. En cada portada, el Título y Copete Portada de un bloque siguen teniendo prioridad.
      </p>
      {/* Dos columnas cuando la columna derecha del editor es ancha: textos e imagen | video, tramo y vista. */}
      <div className="grid items-start gap-x-6 gap-y-4 @[36rem]:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <Field label="Volanta de la promo" htmlFor="field-promoVolanta" error={errors.promoVolanta} aside={<CharCounter value={(promo.volanta ?? '').length} max={PROMO_LIMITS.volanta} />}>
            <TextInput id="field-promoVolanta" value={promo.volanta ?? ''} placeholder={note.volanta || 'Usa la sección'} onChange={(e) => set({ volanta: e.target.value })} aria-invalid={Boolean(errors.promoVolanta)} aria-describedby={describe('promoVolanta')} />
          </Field>
          <Field label="Título de la promo" htmlFor="field-promoTitle" error={errors.promoTitle} hint="Más llamador o más corto que el de la nota, por ejemplo." aside={<CharCounter value={(promo.title ?? '').length} max={PROMO_LIMITS.title} />}>
            <TextArea id="field-promoTitle" rows={2} value={promo.title ?? ''} placeholder={note.title || 'Usa el título de la nota'} onChange={(e) => set({ title: e.target.value.replace(/\n/g, ' ') })} aria-invalid={Boolean(errors.promoTitle)} aria-describedby={describe('promoTitle')} />
          </Field>
          <Field label="Tamaño del título" htmlFor="field-promoTitleSize" hint="En portadas, módulos y listados. Los tamaños son los de la escala de títulos de General.">
            <Select id="field-promoTitleSize" value={promo.titleSize ?? ''} onChange={(e) => set({ titleSize: (e.target.value || undefined) as PromoTitleSize | undefined })} data-testid="promo-title-size">
              <option value="">El de cada bloque</option>
              {(Object.keys(PROMO_TITLE_SIZES) as PromoTitleSize[]).map((s) => (
                <option key={s} value={s}>
                  {PROMO_TITLE_SIZES[s].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Bajada de la promo" htmlFor="field-promoCopete" error={errors.promoCopete} aside={<CharCounter value={(promo.copete ?? '').length} max={PROMO_LIMITS.copete} />}>
            <TextArea id="field-promoCopete" rows={2} value={promo.copete ?? ''} placeholder={note.copete || 'Usa la bajada de la nota'} onChange={(e) => set({ copete: e.target.value })} aria-invalid={Boolean(errors.promoCopete)} aria-describedby={describe('promoCopete')} />
          </Field>

          <div>
            <p className="mb-1.5 text-[13px] font-semibold text-ink">Imagen de la promo</p>
            <ImageField idPrefix="promoImage" value={promo.image ?? ''} alt={promo.imageAlt ?? ''} emptyLabel="Usa la imagen principal" onChange={(src) => set({ image: src })} onAsset={(a) => set({ image: `media:${a.id}`, imageAlt: promo.imageAlt || a.alt })} />
            {promo.image && (
              <div className="mt-3">
                <Field label="Texto alternativo" htmlFor="field-promoImageAlt" error={errors.promoImageAlt} aside={<CharCounter value={(promo.imageAlt ?? '').length} max={PROMO_LIMITS.imageAlt} />}>
                  <TextInput id="field-promoImageAlt" value={promo.imageAlt ?? ''} onChange={(e) => set({ imageAlt: e.target.value })} aria-invalid={Boolean(errors.promoImageAlt)} aria-describedby={describe('promoImageAlt')} />
                </Field>
              </div>
            )}
          </div>
        </div>
        <div className="min-w-0 space-y-4">
          <Field
            label="Video de la promo (YouTube o un .mp4/.webm, en loop y sin sonido)"
            htmlFor="field-promoVideo"
            error={videoError}
            hint={
              promo.video
                ? `Video de YouTube ${promo.video.id}${promo.video.start ? ` · empieza en el segundo ${promo.video.start}` : ''}. Hasta que la promo está en pantalla y el video arranca se muestra la imagen${promo.image ? ' de la promo' : ' del video'}.`
                : clipUrl
                  ? 'Clip por URL directa. Se reproduce en loop, sin sonido, cuando la promo está en pantalla.'
                  : 'Opcional: un enlace de YouTube o una dirección directa a un video .mp4 o .webm. Reemplaza a la imagen en las promos.'
            }
          >
            <div className="flex gap-2">
              <TextInput
                id="field-promoVideo"
                value={videoText}
                placeholder="https://youtu.be/… o https://…/video.mp4"
                spellCheck={false}
                onChange={(e) => {
                  const text = e.target.value
                  setVideoText(text)
                  const trimmedText = text.trim()
                  // YouTube: se guarda solo un id válido (nunca la URL ni código para incrustar). Si ya
                  // había un video, se conserva el tramo elegido; si no, el tramo por defecto (30 s).
                  const yt = trimmedText ? parseYouTube(text) : null
                  const length = promo.video?.length
                  if (yt) {
                    set({ video: { provider: 'youtube', ...yt, ...(length !== undefined ? { length } : {}) }, ...(promo.clip ? { clip: undefined } : {}) })
                    if (promo.clip) toast.info('Se quitó el clip propio: la promo usa el video de YouTube.')
                    return
                  }
                  // URL directa a un archivo (.mp4/.webm): se guarda como clip propio, sin YouTube.
                  const urlClip = trimmedText ? parseVideoUrl(text) : null
                  if (urlClip) {
                    set({ clip: urlClip, video: undefined })
                    if (promo.video) toast.info('Se quitó el video de YouTube: la promo usa el clip propio.')
                    return
                  }
                  // Sin video válido (vacío o a medio escribir): ni YouTube ni clip.
                  set({ video: undefined, clip: undefined })
                }}
                aria-invalid={Boolean(videoError)}
                data-testid="promo-video-input"
              />
              {(promo.video || clipUrl) && (
                <Button
                  onClick={() => {
                    setVideoText('')
                    set({ video: undefined, clip: undefined })
                  }}
                  aria-label="Quitar el video"
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              )}
            </div>
          </Field>
          {promo.video && (
            <div className="space-y-3 rounded-lg p-3 ring-1 ring-line-soft">
              <Field label="Duración del tramo" htmlFor="field-promoVideoLength" hint="Se reproduce solo ese tramo y vuelve a empezar: el resto del video no se reproduce ni se descarga (YouTube solo carga un poco por delante de lo que se ve).">
                <Select
                  id="field-promoVideoLength"
                  value={promo.video.length ?? PROMO_VIDEO.defaultLength}
                  onChange={(e) => {
                    const v = promo.video!
                    set({ video: { provider: 'youtube', id: v.id, ...(v.start ? { start: v.start } : {}), length: Number(e.target.value) } })
                  }}
                  data-testid="promo-video-length"
                >
                  {PROMO_VIDEO.lengths.map((n) => (
                    <option key={n} value={n}>
                      {n < 60 ? `${n} segundos` : n === 60 ? '1 minuto' : n === 90 ? '1 minuto y medio' : `${n / 60} minutos`}
                    </option>
                  ))}
                  <option value="0">Todo el video</option>
                </Select>
              </Field>
              {promo.video.length !== 0 && (
                <SegmentTimeline
                  duration={knownDuration}
                  start={promo.video.start ?? 0}
                  length={promo.video.length ?? PROMO_VIDEO.defaultLength}
                  onChange={(start) => {
                    const v = promo.video!
                    setVideoText(videoUrl(v.id, start))
                    set({ video: { provider: 'youtube', id: v.id, ...(start ? { start } : {}), ...(v.length !== undefined ? { length: v.length } : {}) } })
                  }}
                />
              )}
            </div>
          )}

          {/* Clip propio de la biblioteca (ADR 0016): video de fondo sin YouTube. Uno u otro. */}
          <div data-testid="promo-clip-field">
            <p className="mb-1.5 text-label font-semibold text-ink">O un clip propio (Archivos)</p>
            {clipAsset ? (
              <div className="space-y-2 rounded-lg p-2 ring-1 ring-line-soft">
                <div className="flex items-center gap-3">
                  <MediaThumb asset={clipAsset} missing={missing.has(clipAsset.id)} className="aspect-video w-24 shrink-0 rounded" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-label font-semibold text-ink" data-testid="promo-clip-name">
                      {clipAsset.name}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {FORMAT_LABEL[clipAsset.format]} · {formatDuration(clipAsset.duration ?? 0)} · {formatBytes(clipAsset.bytes)}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => setClipPicker(true)}>
                    Cambiar clip
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => set({ clip: undefined })} data-testid="promo-clip-remove">
                    <Trash2 className="size-3.5" aria-hidden /> Quitar
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <Button onClick={() => setClipPicker(true)} data-testid="promo-clip-choose">
                  <Film className="size-4" aria-hidden /> Elegir un clip de la biblioteca
                </Button>
                <p className="mt-1 text-xs text-ink-secondary">MP4 o WebM corto, sin sonido. Se reproduce entero en loop y no carga nada de YouTube.</p>
              </>
            )}
            {clipId && !clipAsset && <p className="mt-1 text-xs text-danger-ink">El clip ya no está en la biblioteca: elegí otro o quitalo.</p>}
            <MediaPicker
              open={clipPicker}
              onClose={() => setClipPicker(false)}
              accept={{ kinds: ['video'] }}
              currentId={mediaIdOf(promo.clip)}
              onPick={(a) => {
                if (promo.video) toast.info('Se quitó el video de YouTube: la promo usa el clip propio.')
                setVideoText('')
                set({ clip: mediaRef(a.id), video: undefined })
              }}
            />
          </div>

          <figure className="rounded-lg bg-canvas p-3" data-testid="promo-preview">
            <figcaption className="mb-2 flex items-center justify-between text-[11px] font-semibold text-ink-secondary">
              Así se ve agrupada
              {note.promo && (
                <button type="button" className="inline-flex items-center gap-1 font-medium text-primary hover:underline" onClick={() => { setVideoText(''); onChange(undefined) }} data-testid="promo-reset">
                  <RotateCcw className="size-3" aria-hidden /> Usar todo de la nota
                </button>
              )}
            </figcaption>
            <article className="overflow-hidden rounded bg-site-card text-site-text ring-1 ring-site-border">
              <PromoMedia image={view.image} imageAlt={view.imageAlt} video={view.video} clip={view.clip} mode="loop" className="aspect-video w-full" title={view.title} onInfo={onInfo} />
              <div className="p-3">
                <p className="font-site-meta text-[10px] font-bold tracking-wider text-site-accent uppercase">{promo.volanta?.trim() || note.section}</p>
                <h4 className="font-site-heading text-lg leading-snug font-bold" style={promoTitleStyle(view.titleSize)} data-testid="promo-preview-title">
                  {view.title || 'Sin título'}
                </h4>
                {view.copete && <p className="mt-1 line-clamp-3 font-site-summary text-sm text-site-text-secondary">{view.copete}</p>}
              </div>
            </article>
          </figure>
        </div>
      </div>
    </div>
  )
}
