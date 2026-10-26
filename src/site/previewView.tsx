// Vista previa de una nota sin publicar en el sitio (ADR 0031): la misma vista que una nota publicada
// (`NoteTemplateView` con su plantilla), con una franja que avisa que no está publicada y hasta cuándo
// vale el enlace. La nota llega de la ruta (no está en lo publicado).
import { useMemo } from 'react'
import { useContenidos } from '../features/contenidos/contenidosStoreContext'
import { normalizePromo } from '../features/contenidos/promo'
import { formatDateTime, hiddenTemplateElements } from '../features/contenidos/selectors'
import { withTaxonomyNames } from '../features/contenidos/taxonomyLinks'
import type { StoredNote } from '../features/contenidos/types'
import { useSettings } from '../features/general/settingsStoreContext'
import { NoteTemplateView } from '../features/notetemplates/NoteTemplateView'
import { useNoteTemplates } from '../features/notetemplates/noteTemplatesStoreContext'
import { resolvePage } from '../features/notetemplates/styles'
import { useTaxonomy } from '../features/taxonomy/taxonomyStoreContext'
import type { CmsUser } from '../features/usuarios/types'
import { SiteFrame } from './pages'

export function PreviewView({ note: stored, author, expiresAt }: { note: StoredNote; author: CmsUser | null; expiresAt: string }) {
  const { index } = useTaxonomy()
  const { notes } = useContenidos()
  const { templateFor } = useNoteTemplates()
  const { saved: settings } = useSettings()
  const note = useMemo(() => withTaxonomyNames(stored.promo === undefined ? stored : { ...stored, promo: normalizePromo(stored.promo) }, index, () => author?.name ?? ''), [stored, index, author])
  const template = templateFor(note.templateId)
  return (
    <SiteFrame background={resolvePage(template.styles, settings).pageBg.value}>
      <p role="status" className="sticky top-0 z-30 bg-site-text px-[var(--site-margin)] py-2 text-center font-site-meta text-sm text-site-bg" data-testid="site-preview-banner">
        <strong>Vista previa:</strong> esta nota no está publicada. El enlace vence el {formatDateTime(expiresAt)}.
      </p>
      <article data-testid="site-note-preview" data-note={note.id}>
        <NoteTemplateView key={note.id} template={template} note={note} notes={notes.filter((n) => n.id !== note.id)} settings={settings} breakpoint="auto" hiddenElements={new Set(hiddenTemplateElements(note))} />
      </article>
    </SiteFrame>
  )
}
