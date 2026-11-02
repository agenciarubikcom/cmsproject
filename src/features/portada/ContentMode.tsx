import { LayoutTemplate, Monitor, Rows3, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { structureLabel, templateRegions } from './regionLayout'
import { readUiPref, writeUiPref } from '../../lib/localStore'
import { useSettings } from '../general/settingsStoreContext'
import { SiteFooter } from '../general/site/SiteChrome'
import { pageTypeOf } from '../menus/model'
import { SiteMenuHeader } from '../menus/SiteMenuHeader'
import { AddNotesDialog } from './AddNotesDialog'
import { ReplaceNoteDialog } from './ReplaceNoteDialog'
import { ContentViewContext, type ContentView } from './contentViewContext'
import { ContentPicker } from './ContentPicker'
import type { EditorActions } from './editorActions'
import { EditInPageModal, NoteEditModal } from './NoteModals'
import { ObjectEditor } from './ObjectEditor'
import { PageSelector } from './PageSelector'
import { useSelectedPage } from './useSelectedPage'
import { usePortada } from './portadaStoreContext'
import { Region } from './Region'
import { acceptsManualNotes, getTemplate, pagesUsingTemplate, templateLabel } from './selectors'

const isView = (v: unknown): v is ContentView => v === 'sitio' || v === 'compacta'

type ModalState =
  | { kind: 'object'; objectId: string; tab: 'propiedades' | 'notas' }
  | { kind: 'in-page'; objectId: string; noteId: string }
  | { kind: 'note'; noteId: string }
  | { kind: 'add-notes'; objectId: string }
  | { kind: 'replace'; objectId: string; noteId: string }
  | null

/** PRT-001 · Portada — Modo Contenido */
export function ContentMode() {
  const { data } = usePortada()
  const [page] = useSelectedPage()
  const template = getTemplate(data, page.templateId)
  const [modal, setModal] = useState<ModalState>(null)
  // El panel lateral de noticias (para arrastrar) arranca cerrado: se abre con “Contenidos”. Para
  // agregar notas a un bloque alcanza con su botón “Agregar notas” (diálogo de búsqueda).
  const [pickerOpen, setPickerOpen] = useState(false)
  const [target, setTarget] = useState('')
  // Vista de los bloques: como el sitio (predeterminada) o compacta. Preferencia de este navegador.
  const [view, setView] = useState<ContentView>(() => readUiPref('portada-vista-contenido', isView) ?? 'sitio')
  const changeView = (v: ContentView) => {
    setView(v)
    writeUiPref('portada-vista-contenido', v)
  }
  const { saved: settings } = useSettings()
  const [focusToken, setFocusToken] = useState(0)

  const manualIds = useMemo(
    () => (template ? Object.values(template.regions).flat().filter((id) => acceptsManualNotes(data.objects[id], page)) : []),
    [data.objects, template, page],
  )
  const effectiveTarget = manualIds.includes(target) ? target : (manualIds[0] ?? '')

  const actions: EditorActions = {
    openObjectEditor: (objectId, tab = 'notas') => setModal({ kind: 'object', objectId, tab }),
    openEditInPage: (objectId, noteId) => setModal({ kind: 'in-page', objectId, noteId }),
    openNoteEditor: (noteId) => setModal({ kind: 'note', noteId }),
    openAddNotes: (objectId) => setModal({ kind: 'add-notes', objectId }),
    openReplaceNote: (objectId, noteId) => setModal({ kind: 'replace', objectId, noteId }),
    openPickerFor: (objectId) => {
      setTarget(objectId)
      setPickerOpen(true)
      setFocusToken((t) => t + 1)
    },
  }

  if (!template) {
    return (
      <div className="p-8 text-sm text-ink-secondary">
        La página “{page.name}” no tiene template asignado.{' '}
        <Link to={`/portada/template?pagina=${page.slug}`} className="font-medium text-primary underline">
          Asignar uno en Modo Template
        </Link>
      </div>
    )
  }

  const regions = templateRegions(template)
  const shared = pagesUsingTemplate(data, template.id).length

  return (
    <div className="relative flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line-soft bg-white px-5 py-2.5">
          <PageSelector />
          <p className="flex items-center gap-1.5 text-xs text-ink-secondary">
            <LayoutTemplate className="size-3.5" aria-hidden />
            Template <strong className="font-semibold text-ink-2">{templateLabel(template)}</strong> · {structureLabel(template)}
            {shared > 1 && <span className="text-warning-ink">· compartido por {shared} páginas</span>}
          </p>
          <div className="ml-auto flex items-center gap-2">
            <div className="flex rounded-md bg-hover p-0.5" role="radiogroup" aria-label="Vista de los bloques">
              {(
                [
                  ['sitio', 'Como el sitio', Monitor],
                  ['compacta', 'Compacta', Rows3],
                ] as const
              ).map(([value, label, Icon]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={view === value}
                  onClick={() => changeView(value)}
                  title={value === 'sitio' ? 'Los bloques se ven igual que en la vista previa' : 'Tarjetas del panel, más densas'}
                  className={`inline-flex h-7 items-center gap-1.5 rounded px-2 text-xs font-semibold ${view === value ? 'bg-white text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
                  data-testid={`content-view-${value}`}
                >
                  <Icon className="size-3.5" aria-hidden /> {label}
                </button>
              ))}
            </div>
            {!pickerOpen && (
              <Button size="sm" onClick={() => actions.openPickerFor?.(effectiveTarget)} title="Panel de noticias para arrastrar a los bloques" data-testid="open-content-panel">
                <Search className="size-3.5" /> Contenidos
              </Button>
            )}
          </div>
        </div>
        <div className={`min-h-0 flex-1 overflow-auto p-5 ${view === 'sitio' ? 'bg-line-soft' : ''}`}>
          <ContentViewContext.Provider value={view}>
            {view === 'sitio' ? (
              // Igual que la vista previa: la cabecera y el pie van a todo el ancho; el contenido de la
              // portada queda centrado dentro del contenedor del sitio. El chrome se ve, pero no se usa
              // (inert): acá se edita el contenido.
              <div className="bg-site-bg font-site-body text-site-text shadow" data-testid="site-canvas">
                {template?.showHeader !== false && (
                  <div inert>
                    <SiteMenuHeader pageType={pageTypeOf(page)} page={page} settings={settings} subtitle={`${page.name} · edición`} />
                  </div>
                )}
                <div className="mx-auto py-6" style={{ maxWidth: 'var(--site-container)', paddingInline: 'var(--site-margin)' }}>
                  <div className="grid grid-cols-12 items-start" style={{ gap: 'var(--site-gap)' }} data-testid="regions-grid">
                    {regions.map((region) => (
                      <Region key={region.id} region={region} template={template} page={page} mode="contenido" actions={actions} />
                    ))}
                  </div>
                </div>
                {template?.showFooter !== false && (
                  <div inert>
                    <SiteFooter settings={settings} />
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-12 items-start gap-4" data-testid="regions-grid">
                {regions.map((region) => (
                  <Region key={region.id} region={region} template={template} page={page} mode="contenido" actions={actions} />
                ))}
              </div>
            )}
          </ContentViewContext.Provider>
          <p className={`mt-4 text-xs text-ink-secondary ${view === 'sitio' ? 'mx-auto' : ''}`} style={view === 'sitio' ? { maxWidth: 'var(--site-container)' } : undefined}>
            Arrastrá objetos por su asa para reordenarlos o moverlos de región. Para sumar notas usá “Agregar notas” en cada bloque, o abrí “Contenidos” para arrastrarlas. Clic derecho sobre una nota para ver sus acciones. Los cambios quedan pendientes hasta que hagas clic en Guardar.
          </p>
        </div>
      </div>

      {pickerOpen && (
        <ContentPicker page={page} targetObjectId={effectiveTarget} onTargetChange={setTarget} onClose={() => setPickerOpen(false)} focusToken={focusToken} />
      )}

      {modal?.kind === 'object' && (
        <ObjectEditor key={modal.objectId} objectId={modal.objectId} templateId={template.id} page={page} initialTab={modal.tab} onClose={() => setModal(null)} />
      )}
      {modal?.kind === 'in-page' && <EditInPageModal page={page} objectId={modal.objectId} noteId={modal.noteId} onClose={() => setModal(null)} />}
      {modal?.kind === 'note' && <NoteEditModal noteId={modal.noteId} onClose={() => setModal(null)} />}
      {modal?.kind === 'replace' && <ReplaceNoteDialog page={page} objectId={modal.objectId} noteId={modal.noteId} onClose={() => setModal(null)} />}
      {modal?.kind === 'add-notes' && <AddNotesDialog page={page} objectId={modal.objectId} onClose={() => setModal(null)} />}
    </div>
  )
}
