// Imagen o video de una promo (ADR 0014). El video de YouTube usa la técnica “lite”: primero solo
// una imagen (la de la promo o la miniatura del video) y recién después el reproductor, así la página
// no carga el reproductor de YouTube (~1 MB) por cada promo.
//
// Es un video de fondo: sin íconos ni botones propios ni de YouTube.
//
// Modos:
// - 'poster': nunca carga el reproductor (Modo Contenido, listas del panel): solo la imagen.
// - 'loop': lo carga cuando la promo entra en pantalla (vista previa del sitio, sitio público y vista de
//   la promo en el editor). Con “reducir movimiento” activado en el sistema, queda la imagen fija.
// El reproductor va sin sonido, en loop, sin controles y desde youtube-nocookie.com; no recibe clics
// (la promo sigue llevando a la nota).
//
// Solo el video, sin textos de YouTube (el reproductor ya no permite ocultarlos con parámetros):
// - la imagen queda encima hasta que el reproductor avisa que está reproduciendo (postMessage, solo
//   desde youtube-nocookie.com y desde ese iframe), y recién ahí se desvanece; así no se ven la carga
//   ni el título del arranque. Si el video nunca arranca (autoplay bloqueado), queda la imagen;
// - con tramo (por defecto 30 s), el reproductor se detiene al final del tramo (`end`) y el panel lo
//   vuelve al inicio (`seekTo`), así no se reproduce ni se pide el resto del video;
// - el reproductor es más alto que el recuadro: el video ocupa el recuadro y las franjas donde
//   YouTube pone el título (arriba) y su logo (abajo) quedan fuera, recortadas.
//
// Clip propio de la biblioteca (`clip`, ADR 0016): un <video> MP4/WebM sin sonido, en loop y sin
// controles. Se carga recién cuando la promo está por entrar en pantalla (`preload="none"` hasta
// entonces) y la imagen lo tapa hasta que empieza a reproducirse. No carga nada de YouTube.
import { useEffect, useRef, useState, type RefObject } from 'react'
import { useMediaUrl } from '../../lib/mediaUrl'
import { createPortal } from 'react-dom'
import { segmentEnd, YOUTUBE_PLAYER_ORIGIN, youTubeLoopSrc, youTubePlayerInfo, youTubePoster, type PromoVideo } from './promo'
import { MediaImg } from '../../components/ui/MediaImg'

export type VideoMode = 'poster' | 'loop'

interface Props {
  image: string
  imageAlt?: string
  video?: PromoVideo
  /** Clip de la biblioteca (`media:<id>`): video de fondo propio, en lugar de YouTube. */
  clip?: string
  mode?: VideoMode
  /** Tamaño y forma del contenedor (por ejemplo `aspect-video w-full rounded`). */
  className?: string
  /** Para el título accesible del reproductor. */
  title?: string
  /** Avisa la duración y el segundo actual del video (el editor de la nota arma con eso la línea de tiempo). */
  onInfo?: (info: { duration?: number; time?: number }) => void
}

/** Alto (px) de cada franja del reproductor que queda fuera del recuadro: título arriba, logo abajo. */
const CHROME_BAND = 80

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function PromoMedia({ image, imageAlt = '', video, clip, mode = 'poster', className = '', title = '', onInfo }: Props) {
  if (clip) return <ClipVideo clip={clip} poster={image} posterAlt={imageAlt} mode={mode} className={className} title={title} onInfo={onInfo} />
  if (!video) {
    if (!image) return null
    return (
      <div className={`relative overflow-hidden ${className}`}>
        <MediaImg src={image} alt={imageAlt} className="absolute inset-0 size-full object-cover" draggable={false} loading="lazy" />
      </div>
    )
  }
  return <YouTubeLite video={video} poster={image || youTubePoster(video.id)} posterAlt={imageAlt} mode={mode} className={className} title={title} onInfo={onInfo} />
}

function YouTubeLite({
  video,
  poster,
  posterAlt,
  mode,
  className,
  title,
  onInfo,
}: {
  video: PromoVideo
  poster: string
  posterAlt: string
  mode: VideoMode
  className: string
  title: string
  onInfo?: Props['onInfo']
}) {
  const ref = useRef<HTMLDivElement>(null)
  // Con “reducir movimiento”, el video de fondo no se mueve: queda la imagen (sin botón para iniciarlo).
  const effective: VideoMode = mode === 'loop' && reducedMotion() ? 'poster' : mode
  const [active, setActive] = useState(false)
  const [warm, setWarm] = useState(false)
  const [playing, setPlaying] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)

  // Estado del reproductor: se le pide que avise y se escuchan solo sus mensajes.
  // Con tramo (`length`), al llegar al final se vuelve al inicio del tramo: no se reproduce el resto.
  const end = segmentEnd(video)
  const lastSeek = useRef(0)
  // ¿Ya contestó el reproductor? (ver `listen`)
  const heard = useRef(false)
  const askTimer = useRef<number | undefined>(undefined)
  const infoRef = useRef(onInfo)
  useEffect(() => {
    infoRef.current = onInfo
  }, [onInfo])
  useEffect(() => {
    if (!active) return
    const send = (func: string, args: unknown[] = []) =>
      frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args, id: video.id, channel: 'widget' }), YOUTUBE_PLAYER_ORIGIN)
    const restart = () => {
      const now = Date.now()
      if (now - lastSeek.current < 1000) return
      lastSeek.current = now
      send('seekTo', [video.start ?? 0, true])
      send('playVideo')
    }
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== YOUTUBE_PLAYER_ORIGIN || !frame.current || e.source !== frame.current.contentWindow) return
      const info = youTubePlayerInfo(e.data)
      if (!info) return
      heard.current = true
      if (info.duration !== undefined || info.time !== undefined) infoRef.current?.({ duration: info.duration, time: info.time })
      // Solo se ve el video mientras se reproduce. En cualquier otro estado (sin empezar, en pausa,
      // cargando, terminado) la imagen tapa el reproductor, así no se ven sus íconos (▶, pausa, la
      // rueda de carga, la pantalla final). Excepción: la carga breve al volver al inicio del tramo,
      // para que no parpadee.
      if (info.state === 1) setPlaying(true)
      else if (info.state === 3 && Date.now() - lastSeek.current < 1500) {
        /* salto al inicio del tramo: se sigue viendo el último cuadro */
      } else if (info.state !== undefined) setPlaying(false)
      // Nadie puede pausarlo (no recibe clics): si el navegador lo pausa (pestaña en segundo plano,
      // ahorro de energía), se reanuda.
      if (info.state === 2) send('playVideo')
      if (end !== undefined && (info.state === 0 || (info.time !== undefined && info.time >= end - 0.35))) restart()
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [active, end, video.id, video.start])
  // Se le pide al reproductor que avise, y se repite cada 250 ms hasta que conteste (al cargar el
  // iframe todavía puede no estar listo), como hace la API de YouTube. Como mucho 10 s.
  const listen = () => {
    window.clearInterval(askTimer.current)
    heard.current = false // cada carga (por ejemplo, al cambiar el tramo) es un reproductor nuevo
    let tries = 0
    const ask = () => {
      const w = frame.current?.contentWindow
      if (!w || heard.current || tries++ > 40) return window.clearInterval(askTimer.current)
      w.postMessage(JSON.stringify({ event: 'listening', id: video.id, channel: 'widget' }), YOUTUBE_PLAYER_ORIGIN)
      w.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'], id: video.id, channel: 'widget' }), YOUTUBE_PLAYER_ORIGIN)
    }
    ask()
    askTimer.current = window.setInterval(ask, 250)
  }
  useEffect(() => () => window.clearInterval(askTimer.current), [])
  // En 'loop', el reproductor se carga cuando la promo está por entrar en pantalla.
  useEffect(() => {
    if (effective !== 'loop' || active) return
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setActive(true)
          io.disconnect()
        }
      },
      { rootMargin: '200px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [effective, active])

  return (
    <div
      ref={ref}
      className={`relative overflow-hidden bg-black ${className}`}
      style={{ containerType: 'size' }}
      data-testid="promo-video"
      data-video-id={video.id}
      data-state={playing ? 'reproduciendo' : active ? 'reproductor' : 'imagen'}
      // En el panel (Modo Contenido) no hay marca sobre la imagen: el aviso queda solo al pasar el mouse.
      title={mode === 'poster' ? 'Video de YouTube: en el sitio se reproduce en loop, sin sonido' : undefined}
      // Calienta la conexión con YouTube al acercar el mouse (como lite-youtube-embed).
      onPointerEnter={() => effective !== 'poster' && setWarm(true)}
    >
      {warm &&
        !active &&
        createPortal(
          <link rel="preconnect" href="https://www.youtube-nocookie.com" />,
          document.head,
        )}
      {active ? (
        <iframe
          ref={frame}
          onLoad={listen}
          src={youTubeLoopSrc(video, window.location.origin)}
          title={title ? `Video: ${title}` : 'Video de la promo'}
          allow="autoplay; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          loading="lazy"
          tabIndex={-1}
          // El video cubre el recuadro (como object-fit: cover); el reproductor suma una franja arriba y
          // otra abajo (donde YouTube pone título y logo) que quedan fuera del recuadro.
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 border-0"
          style={{ width: 'max(100cqw, calc(100cqh * 16 / 9))', height: `calc(max(100cqh, calc(100cqw * 9 / 16)) + ${2 * CHROME_BAND}px)` }}
          data-testid="promo-video-iframe"
        />
      ) : null}
      <MediaImg
        src={poster}
        alt={posterAlt}
        className={`pointer-events-none absolute inset-0 size-full object-cover transition-opacity duration-500 ${playing ? 'opacity-0' : 'opacity-100'}`}
        draggable={false}
        loading="lazy"
        data-testid="promo-video-poster"
      />
    </div>
  )
}

/** Cuando la promo está por entrar en pantalla (200 px antes). */
function useNearViewport(ref: RefObject<HTMLElement | null>, enabled: boolean): boolean {
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (!enabled || near) return
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true)
          io.disconnect()
        }
      },
      { rootMargin: '200px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [ref, enabled, near])
  return near
}

function ClipVideo({ clip, poster, posterAlt, mode, className, title, onInfo }: { clip: string; poster: string; posterAlt: string; mode: VideoMode; className: string; title: string; onInfo?: Props['onInfo'] }) {
  const ref = useRef<HTMLDivElement>(null)
  const effective: VideoMode = mode === 'loop' && reducedMotion() ? 'poster' : mode
  const near = useNearViewport(ref, effective === 'loop')
  const { src, missing } = useMediaUrl(clip)
  const [playing, setPlaying] = useState(false)
  const active = effective === 'loop' && near && Boolean(src)
  return (
    <div ref={ref} className={`relative overflow-hidden bg-black ${className}`} data-testid="promo-clip" data-state={playing ? 'reproduciendo' : active ? 'cargando' : 'imagen'} title={mode === 'poster' ? 'Clip de video propio: en el sitio se reproduce en loop, sin sonido' : undefined}>
      {active ? (
        <video
          src={src}
          muted
          loop
          autoPlay
          playsInline
          preload="auto"
          disablePictureInPicture
          tabIndex={-1}
          aria-label={title ? `Video: ${title}` : 'Video de la promo'}
          className="pointer-events-none absolute inset-0 size-full object-cover"
          onPlaying={() => setPlaying(true)}
          onPause={(e) => {
            // Nadie puede pausarlo (no tiene controles): si el navegador lo pausa, se reanuda.
            setPlaying(false)
            void e.currentTarget.play().catch(() => undefined)
          }}
          onLoadedMetadata={(e) => onInfo?.({ duration: e.currentTarget.duration })}
          data-testid="promo-clip-video"
        />
      ) : !poster && src && !missing ? (
        // Sin imagen de la promo: un cuadro del comienzo del clip, sin reproducir.
        <video src={`${src}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} aria-hidden className="pointer-events-none absolute inset-0 size-full object-cover" />
      ) : null}
      {poster && (
        <MediaImg
          src={poster}
          alt={posterAlt}
          className={`pointer-events-none absolute inset-0 size-full object-cover transition-opacity duration-500 ${playing ? 'opacity-0' : 'opacity-100'}`}
          draggable={false}
          loading="lazy"
          data-testid="promo-clip-poster"
        />
      )}
    </div>
  )
}
