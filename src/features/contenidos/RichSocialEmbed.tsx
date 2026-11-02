import { safeHref } from './links'
import { safeEmbedUrl, socialEmbedLabel, type SocialEmbedProvider } from './socialEmbeds'

function EmbedFrame({ title, src, tall = false }: { title: string; src: string; tall?: boolean }) {
  return (
    <div className={`overflow-hidden rounded-md border border-line-soft bg-black ${tall ? 'mx-auto max-w-[26rem]' : ''}`}>
      <div className={tall ? 'aspect-[9/16]' : 'aspect-video'}>
        <iframe
          title={title}
          src={src}
          className="h-full w-full border-0"
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    </div>
  )
}

export function RichSocialEmbed({ provider, url, embedUrl, editor = false }: { provider: SocialEmbedProvider; url: string; embedUrl?: string; editor?: boolean }) {
  const href = safeHref(url)
  const frameUrl = safeEmbedUrl(embedUrl)
  const title = `Contenido incrustado de ${socialEmbedLabel(provider)}`
  const card = (
    <div className={`rounded-md border border-line-soft bg-white p-4 ${editor ? '' : 'shadow-sm'}`}>
      <div className="text-xs font-semibold tracking-wide text-ink-secondary uppercase">{socialEmbedLabel(provider)}</div>
      <div className="mt-1 text-sm text-ink">{href ?? url}</div>
      {href && (
        <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="mt-2 inline-flex text-sm font-medium text-primary underline-offset-2 hover:underline">
          Ver publicación
        </a>
      )}
    </div>
  )

  if (provider === 'youtube' && frameUrl) return <div className="rich-social-embed">{<EmbedFrame title={title} src={frameUrl} />}</div>
  if ((provider === 'instagram' || provider === 'tiktok') && frameUrl)
    return <div className="rich-social-embed">{<EmbedFrame title={title} src={frameUrl} tall={provider !== 'instagram'} />}</div>
  return <div className="rich-social-embed">{card}</div>
}
