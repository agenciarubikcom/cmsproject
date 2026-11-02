import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RichTextView } from '../../src/features/contenidos/RichTextView'
import { parseSocialEmbed } from '../../src/features/contenidos/socialEmbeds'

describe('embeds del cuerpo', () => {
  it('normaliza urls e iframes de redes soportadas', () => {
    expect(parseSocialEmbed('https://youtu.be/abc123DEF45')).toMatchObject({
      provider: 'youtube',
      url: 'https://www.youtube.com/watch?v=abc123DEF45',
      embedUrl: 'https://www.youtube-nocookie.com/embed/abc123DEF45',
    })
    expect(parseSocialEmbed('<iframe src="https://www.instagram.com/reel/Cx123abc/embed"></iframe>')).toMatchObject({
      provider: 'instagram',
      url: 'https://www.instagram.com/reel/Cx123abc/',
    })
    expect(parseSocialEmbed('https://x.com/diario/status/1234567890123456789')).toMatchObject({
      provider: 'x',
      url: 'https://x.com/diario/status/1234567890123456789',
    })
  })

  it('renderiza imagen y embed social dentro del cuerpo', () => {
    const html = renderToString(
      <RichTextView
        doc={{
          type: 'doc',
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: 'Antes del embed' }] },
            { type: 'richImage', attrs: { src: 'https://cdn.example/foto.jpg', alt: 'Tribuna repleta' } },
            { type: 'socialEmbed', attrs: { provider: 'youtube', url: 'https://www.youtube.com/watch?v=abc123DEF45', embedUrl: 'https://www.youtube-nocookie.com/embed/abc123DEF45' } },
          ],
        }}
      />,
    )
    expect(html).toContain('https://cdn.example/foto.jpg')
    expect(html).toContain('Tribuna repleta')
    expect(html).toContain('https://www.youtube-nocookie.com/embed/abc123DEF45')
    expect(html).toContain('iframe')
  })
})
