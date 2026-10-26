import { EyeOff } from 'lucide-react'
import { useElementWidth } from '../../lib/useElementWidth'
import { useSettings } from '../general/settingsStoreContext'
import { BREAKPOINTS } from '../notetemplates/catalog'
import { useNoteTemplates } from '../notetemplates/noteTemplatesStoreContext'
import { NoteTemplateView } from '../notetemplates/NoteTemplateView'
import type { Breakpoint } from '../notetemplates/types'
import { NOTE_STATUS } from './catalog'
import { useContenidos } from './contenidosStoreContext'
import { effectiveStatus, formatDateTime, hiddenTemplateElements } from './selectors'
import type { Note } from './types'

/**
 * Vista previa de la noticia tal como se vería en el sitio público ficticio, con su plantilla de
 * nota (o la predeterminada) (ADR 0010).
 * - Sin `device`: el tamaño de pantalla sale del ancho disponible.
 * - Con `device`: se dibuja al ancho de ese dispositivo (los mismos del editor de plantillas) y se
 *   reduce para que entre en el espacio disponible, como en el editor de plantillas.
 */
export function ArticlePreview({ note, now, device, compact = false }: { note: Note; now: number; device?: Breakpoint; compact?: boolean }) {
  const { saved: settings } = useSettings()
  const { notes } = useContenidos()
  const { templateFor } = useNoteTemplates()
  const status = effectiveStatus(note, now)
  const { ref, width } = useElementWidth<HTMLDivElement>(device ? 600 : 1200)
  const { tablet, desktop } = settings.layout.breakpoints
  const bp: Breakpoint = device ?? (width >= desktop ? 'desktop' : width >= tablet ? 'tablet' : 'mobile')
  const template = templateFor(note.templateId)
  const view = <NoteTemplateView template={template} note={note} notes={notes} settings={settings} breakpoint={bp} testId="article-preview" hiddenElements={new Set(hiddenTemplateElements(note))} />
  const frameWidth = device ? BREAKPOINTS.find((b) => b.id === device)!.width : 0
  const zoom = device ? Math.min(1, Math.max(0.25, width / frameWidth)) : 1
  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      {status !== 'publicada' && (
        <p className={`flex items-center gap-1.5 rounded-md bg-warning-soft px-3 py-2 text-xs font-medium text-warning-ink ${device ? '' : 'mx-auto max-w-3xl'}`} data-testid="preview-status">
          <EyeOff className="size-3.5 shrink-0" aria-hidden />
          Estado: {NOTE_STATUS[status].label}.{' '}
          {status === 'programada' ? `Se publicará el ${formatDateTime(note.date)}.` : 'Esta noticia no se muestra en el sitio todavía.'}
        </p>
      )}
      <div ref={ref} className={device ? 'w-full' : 'overflow-hidden shadow-sm'}>
        {device ? (
          <div style={{ width: frameWidth, zoom }} className="mx-auto overflow-hidden bg-white shadow-sm ring-1 ring-line-soft" data-testid="preview-frame" data-device={device}>
            {view}
          </div>
        ) : (
          view
        )}
      </div>
    </div>
  )
}
