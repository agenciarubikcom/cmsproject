import { ArrowDown, ArrowRightLeft, ArrowUp, Copy, LayoutGrid, GripVertical, Inbox, ListChecks, Megaphone, MoreHorizontal, Pencil, Plus, Puzzle, Search, Trash2, Zap } from 'lucide-react'
import { describeSelection } from '../contenidos/selection'
import { useSelectionOptions } from '../taxonomy/useSelectionOptions'
import { getOverride, objectSelection } from './objectSelection'
import { BannerModule } from '../banners/BannerModule'
import { useBanners } from '../banners/bannersStoreContext'
import { formatLabel, CONTENT_LABEL } from '../banners/model'
import { getPlacement } from '../banners/placement'
import { Fragment, type DragEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { getBlockConfig } from './blockLayout'
import { getBlockDesign } from './blockDesign'
import { BlockFrame } from './BlockFrame'
import { BlockGridView } from './BlockGridView'
import { IconButton } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirmContext'
import { ContextMenu, type MenuItem } from '../../components/ui/ContextMenu'
import { useContextMenu } from '../../components/ui/useContextMenu'
import { Badge } from '../../components/ui/Field'
import { useToast } from '../../components/ui/toastContext'
import { uid } from '../../lib/ids'
import { templateRegions } from './regionLayout'
import { isTypeAllowedInRegion, OBJECT_STYLES, OBJECT_TYPES } from './catalog'
import { useDrag } from './dndContext'
import { useDropList } from './useDropList'
import type { EditorActions, EditorMode } from './editorActions'
import { NoteCard } from './NoteCard'
import { usePortada } from './portadaStoreContext'
import { acceptsManualNotes, displayTitle, pagesUsingTemplate, resolveItems, templateLabel, validatePlaceNote, type ResolvedItem } from './selectors'
import type { Page, PortadaObject, Template } from './types'
import { useContentView } from './contentViewContext'
import { SiteObjectBody } from './SiteBlocks'
import { SiteNoteItem } from './SiteNoteItem'
import { GridTileActions } from './GridTileActions'
import { useSettings } from '../general/settingsStoreContext'
import { PortadaModule } from '../reutilizables/PortadaModule'
import { useModuleSummary } from '../reutilizables/useModuleSummary'

interface ContentObjectProps {
  object: PortadaObject
  template: Template
  regionId: string
  index: number
  total: number
  page: Page | null
  mode: EditorMode
  actions: EditorActions
  /** 'native': arrastre HTML5 (Modo Contenido). 'gridstack': el asa la maneja Gridstack (Modo Template). */
  dragMode?: 'native' | 'gridstack'
}

export function ContentObject({ object, template, regionId, index, total, page, mode, actions, dragMode = 'native' }: ContentObjectProps) {
  const { data, dispatch } = usePortada()
  const { labelOf } = useSelectionOptions()
  const { start, payload } = useDrag()
  const toast = useToast()
  const confirm = useConfirm()
  const menu = useContextMenu()
  const isGrid = object.type === 'grilla'
  const isBanner = object.type === 'banner'
  // Módulo reutilizable (ADR 0019): sus noticias se eligen en el módulo, no se arrastran acá.
  const isModule = object.type === 'modulo'
  const location = useLocation()
  // Clic en una noticia del bloque en grilla: abre su editor y “Volver” regresa a esta pantalla.
  const tileLink = (r: ResolvedItem) => ({ to: `/contenidos/${r.note.id}`, state: { returnTo: `${location.pathname}${location.search}` }, label: `Editar la noticia: ${r.note.title}` })
  const { positions } = useBanners()
  const manual = acceptsManualNotes(object, page)
  const particular = Boolean(getOverride(page, object.id))
  const resolved = page ? resolveItems(data, page, object) : []
  const isDragging = payload?.kind === 'object' && payload.objectId === object.id
  // Vista “como el sitio”: el cuerpo se dibuja igual que en la vista previa (SiteBlocks).
  const view = useContentView()
  const site = mode === 'contenido' && view === 'sitio'
  const { saved: settings } = useSettings()

  const notes = useDropList({
    accepts: (p) => p.kind === 'note' && mode === 'contenido',
    onDrop: (p, at) => {
      if (p.kind !== 'note' || !page) return
      const error = validatePlaceNote(data, page, object.id, p.noteId, p.fromObjectId)
      if (error) {
        toast.error(error)
        return
      }
      dispatch({ type: 'placeNote', pageId: page.id, noteId: p.noteId, toObjectId: object.id, toIndex: at, fromObjectId: p.fromObjectId })
    },
  })

  const move = (delta: -1 | 1) =>
    dispatch({ type: 'moveObject', templateId: template.id, objectId: object.id, toRegionId: regionId, toIndex: delta === -1 ? index - 1 : index + 2 })

  const usedBy = pagesUsingTemplate(data, template.id)
  const regionSpan = templateRegions(template).find((r) => r.id === regionId)?.span ?? 12

  const remove = async () => {
    const assigned = usedBy.reduce((n, p) => n + (p.assignments[object.id]?.length ?? 0), 0)
    const ok = await confirm({
      title: 'Eliminar objeto',
      message: (
        <>
          Se eliminará <strong>“{object.name}”</strong> del template “{templateLabel(template)}”
          {usedBy.length > 0 && <> , que usan {usedBy.map((p) => p.name).join(', ')}</>}.
          {assigned > 0 && <> Se quitarán {assigned} {assigned === 1 ? 'nota asignada' : 'notas asignadas'}.</>} Podés deshacerlo con “Descartar” antes de guardar.
        </>
      ),
      confirmLabel: 'Eliminar objeto',
    })
    if (ok) {
      dispatch({ type: 'deleteObject', templateId: template.id, objectId: object.id })
      toast.info(`Se eliminó “${object.name}”.`)
    }
  }

  const menuItems: MenuItem[] = [
    { label: 'Editar objeto', icon: <Pencil className="size-4" />, onSelect: () => actions.openObjectEditor(object.id, 'propiedades') },
    ...(mode === 'contenido' && manual && !isGrid
      ? [{ label: 'Editar columna', icon: <ListChecks className="size-4" />, onSelect: () => actions.openObjectEditor(object.id, 'notas') }]
      : []),
    { label: 'Subir', icon: <ArrowUp className="size-4" />, onSelect: () => move(-1), disabled: index === 0, separatorBefore: true },
    { label: 'Bajar', icon: <ArrowDown className="size-4" />, onSelect: () => move(1), disabled: index === total - 1 },
    // Alternativa accesible por teclado al arrastre entre regiones.
    ...templateRegions(template)
      .filter((r) => r.id !== regionId)
      .map((r) => ({
        label: `Mover a ${r.name.toLowerCase()}`,
        icon: <ArrowRightLeft className="size-4" />,
        disabled: !isTypeAllowedInRegion(object.type, r.span),
        hint: isTypeAllowedInRegion(object.type, r.span) ? undefined : 'Este tipo no entra en esa región',
        onSelect: () => {
          dispatch({ type: 'moveObject', templateId: template.id, objectId: object.id, toRegionId: r.id, toIndex: template.regions[r.id]?.length ?? 0 })
          toast.info(`“${object.name}” se movió a ${r.name.toLowerCase()}.`)
        },
      })),
    // Duplicar y eliminar están en ambos modos. El objeto es del template: el cambio afecta a todas las páginas que lo usan.
    {
      label: 'Duplicar',
      icon: <Copy className="size-4" />,
      separatorBefore: true,
      onSelect: () => {
        dispatch({ type: 'duplicateObject', templateId: template.id, objectId: object.id, newId: uid('obj') })
        toast.info(`Se duplicó “${object.name}” debajo del original${manual ? ' (la copia empieza sin notas)' : ''}.`)
      },
    },
    { label: 'Eliminar', icon: <Trash2 className="size-4" />, danger: true, onSelect: () => void remove() },
  ]

  const openMenu = menu.openAtPointer
  // Buscar y agregar notas: diálogo propio del bloque (o, si la pantalla no lo ofrece, el panel lateral).
  const addNotes = () => (actions.openAddNotes ? actions.openAddNotes(object.id) : actions.openPickerFor?.(object.id))

  const typeDef = OBJECT_TYPES[object.type]
  const placement = isBanner ? getPlacement(object) : null
  const bannerPosition = placement ? positions.find((p) => p.id === placement.positionId) : undefined
  const moduleSummary = useModuleSummary(object)
  const sourceSummary = isModule
    ? moduleSummary
    : isBanner
      ? bannerPosition
        ? `${bannerPosition.name} · ${formatLabel(bannerPosition.variants.desktop)} · ${CONTENT_LABEL[bannerPosition.variants.desktop.contentType]}${!bannerPosition.enabled || !placement?.enabled ? ' · desactivado' : ''}`
        : placement?.positionId
          ? 'posición eliminada'
          : 'sin posición asignada'
    : describeSelection(objectSelection(object, page), labelOf)

  return (
    <div
      {...(dragMode === 'native' ? { 'data-dnd-item': true } : {})}
      data-testid={`object-${object.id}`}
      data-object-view={site ? 'sitio' : 'compacta'}
      className={
        site
          ? `transition ${isDragging ? 'opacity-40' : ''}`
          : `rounded-md border bg-canvas/60 transition ${dragMode === 'gridstack' ? 'h-full bg-white' : ''} ${isDragging ? 'border-dashed border-primary/60 opacity-40' : 'border-line'} `
      }
    >
      <div
        className={`flex items-center gap-1.5 bg-white px-2 py-1.5 font-sans text-ink ${
          site ? 'mb-2 rounded-md shadow-sm ring-1 ring-line-soft' : dragMode === 'gridstack' ? 'h-full rounded-md' : 'rounded-t-md border-b border-line-soft'
        }`}
        onContextMenu={openMenu}
      >
        <span
          {...(dragMode === 'native'
            ? {
                draggable: true,
                onDragStart: (e: DragEvent) => {
                  const card = (e.currentTarget as HTMLElement).closest('[data-dnd-item]')
                  if (card) e.dataTransfer.setDragImage(card, 16, 16)
                  start(e, { kind: 'object', objectId: object.id, templateId: template.id, fromRegionId: regionId })
                },
              }
            : {})}
          className="gs-handle flex size-6 cursor-grab items-center justify-center rounded text-ink-muted hover:bg-hover hover:text-ink-2 active:cursor-grabbing"
          title="Arrastrar objeto (con teclado: menú ⋯ → Subir, Bajar o Mover a región)"
          aria-hidden
          data-testid={`object-handle-${object.id}`}
        >
          <GripVertical className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-semibold text-ink">{object.name}</p>
            {isBanner ? (
              <Megaphone className="size-3.5 shrink-0 text-ink-secondary" aria-label="Banner" />
            ) : isModule ? (
              <Puzzle className="size-3.5 shrink-0 text-primary" aria-label="Módulo reutilizable" />
            ) : (
              !manual && <Zap className="size-3.5 shrink-0 text-warning" aria-label="Automático" />
            )}
            {particular && (
              <span className="shrink-0 rounded-full bg-primary-soft px-1.5 text-[10px] font-semibold text-primary" title="Esta página tiene una configuración de selección propia: el template no cambia" data-testid={`particular-${object.id}`}>
                particular
              </span>
            )}
          </div>
          <p className="truncate text-[11px] text-ink-secondary">
            {typeDef.label} · {sourceSummary}
            {mode === 'template' && !isBanner && !isModule && ` · ${OBJECT_STYLES[object.style]}`}
          </p>
        </div>
        {mode === 'contenido' && manual && (
          <>
            <Badge
              className={
                resolved.length > object.count
                  ? 'bg-danger-soft text-danger-ink ring-danger/20'
                  : resolved.length === object.count
                    ? 'bg-hover text-ink-secondary ring-line'
                    : 'bg-primary-soft text-primary ring-primary/20'
              }
            >
              {resolved.length}/{object.count}
            </Badge>
            {isGrid ? (
              // En las grillas, un acceso visible: abre la búsqueda para sumar notas.
              <button
                type="button"
                onClick={() => addNotes()}
                className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-semibold whitespace-nowrap text-primary ring-1 ring-primary/30 hover:bg-primary-soft"
                data-testid={`add-notes-${object.id}`}
              >
                <Plus className="size-3.5" aria-hidden /> Agregar notas
              </button>
            ) : (
              <IconButton label={`Agregar notas a ${object.name}`} onClick={() => addNotes()} data-testid={`add-notes-${object.id}`}>
                <Search className="size-4" />
              </IconButton>
            )}
          </>
        )}
        {mode === 'contenido' && page && isGrid && (
          <Link
            to={`/portada/layout?pagina=${page.slug}&bloque=${object.id}`}
            className="inline-flex h-8 items-center gap-1 rounded-md bg-primary-soft px-2 text-xs font-semibold whitespace-nowrap text-primary hover:bg-primary hover:text-white"
            data-testid={`edit-layout-${object.id}`}
          >
            <LayoutGrid className="size-3.5" aria-hidden /> Editar layout
          </Link>
        )}
        <IconButton label={`Editar ${object.name}`} onClick={() => actions.openObjectEditor(object.id, mode === 'contenido' && manual && !isGrid ? 'notas' : 'propiedades')}>
          <Pencil className="size-4" />
        </IconButton>
        <IconButton label={`Más acciones de ${object.name}`} onClick={openMenu}>
          <MoreHorizontal className="size-4" />
        </IconButton>
      </div>

      {mode === 'contenido' && page && isBanner && (
        <div className="p-2" data-testid={`object-notes-${object.id}`}>
          <BannerModule object={object} device="desktop" mode="editor" />
        </div>
      )}
      {mode === 'contenido' && page && isGrid && !site && (
        // Vista compacta del layout de escritorio. Acepta notas arrastradas desde el panel (entran en el primer lugar libre).
        <div
          {...notes.handlers}
          data-testid={`object-notes-${object.id}`}
          className={`p-2 transition-colors ${notes.active ? 'bg-primary-soft/60 outline-2 outline-dashed outline-primary/40 -outline-offset-4' : ''}`}
        >
          {resolved.length > 0 ? (
            <BlockFrame design={getBlockDesign(page, object.id)} objectId={object.id} objectName={object.name} pageId={page.id} doc={data} breakpoint="desktop" compact>
              <BlockGridView items={resolved} config={getBlockConfig(page, object.id)} breakpoint="desktop" density="compacta" rowHeight={22} tileLink={tileLink} videoMode="poster" tileActions={(r) => <GridTileActions resolved={r} object={object} page={page} actions={actions} />} />
            </BlockFrame>
          ) : (
            <div className="flex flex-col items-center justify-center gap-1.5 py-3 text-center text-xs text-ink-secondary">
              <Inbox className="size-5" aria-hidden />
              {manual ? 'Todavía no tiene notas.' : 'No hay notas publicadas que cumplan el criterio automático.'}
              {manual && (
                <button type="button" onClick={() => addNotes()} className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-white hover:bg-primary-hover" data-testid={`add-notes-empty-${object.id}`}>
                  <Plus className="size-3.5" aria-hidden /> Agregar notas
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {mode === 'contenido' && page && isModule && (
        // Acepta el arrastre solo para avisar que las notas de un módulo se eligen en Módulos.
        <div {...notes.handlers} className="p-2" data-testid={`object-notes-${object.id}`}>
          <PortadaModule object={object} page={page} bp="desktop" span={regionSpan} editor />
        </div>
      )}
      {mode === 'contenido' && page && !isGrid && !isBanner && !isModule && !site && (
        <div
            {...notes.handlers}
          data-testid={`object-notes-${object.id}`}
          className={`flex min-h-14 flex-col gap-1.5 p-2 transition-colors ${
            notes.active ? (manual ? 'bg-primary-soft/60 outline-2 outline-dashed outline-primary/40 -outline-offset-4' : 'bg-warning-soft/60') : ''
          }`}
        >
          {resolved.map((r, i) => (
            <Fragment key={r.note.id}>
              {notes.index === i && <div className="drop-line" />}
              <NoteCard resolved={r} object={object} page={page} actions={actions} />
            </Fragment>
          ))}
          {notes.index === resolved.length && resolved.length > 0 && <div className="drop-line" />}
          {resolved.length === 0 && (
            <div className="flex flex-1 flex-col items-center justify-center gap-1 py-3 text-center text-xs text-ink-secondary">
              <Inbox className="size-5" aria-hidden />
              {manual ? 'Usá la lupa para buscar notas (o arrastralas desde “Contenidos”)' : 'No hay notas publicadas que cumplan el criterio automático'}
            </div>
          )}
          {notes.active && !manual && <p className="text-center text-[11px] font-medium text-warning-ink">Objeto automático: no admite notas manuales</p>}
        </div>
      )}
      {site && page && !isBanner && !isModule && (
        <SiteObjectBody
          object={object}
          items={resolved}
          page={page}
          bp="desktop"
          siteBackground={settings.theme.light.background}
          tileLink={tileLink}
          videoMode="poster"
          tileActions={(r) => <GridTileActions resolved={r} object={object} page={page} actions={actions} />}
          slots={{
            listProps: {
              ...notes.handlers,
              'data-testid': `object-notes-${object.id}`,
              className: notes.active ? (manual ? 'rounded bg-primary-soft/40 outline-2 outline-offset-2 outline-dashed outline-primary/50' : 'rounded bg-warning-soft/60') : '',
            },
            title: (r) => (
              <Link to={`/contenidos/${r.note.id}`} state={{ returnTo: `${location.pathname}${location.search}` }} className="hover:underline focus-visible:underline" draggable={false} data-testid={`note-edit-${r.note.id}`}>
                <span data-testid={`note-title-${r.note.id}`}>{displayTitle(r)}</span>
              </Link>
            ),
            wrap: (r, i, node, axis) => (
              <SiteNoteItem
                key={r.note.id}
                resolved={r}
                object={object}
                page={page}
                actions={actions}
                axis={axis}
                drop={notes.index === i ? 'before' : notes.index === resolved.length && i === resolved.length - 1 ? 'after' : undefined}
              >
                {node}
              </SiteNoteItem>
            ),
            empty: (
              <div className="flex flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-line bg-surface/70 py-5 text-center font-sans text-xs text-ink-secondary">
                <Inbox className="size-5" aria-hidden />
                {manual ? 'Todavía no tiene notas.' : 'No hay notas publicadas que cumplan el criterio automático.'}
                {manual && (
                  <button type="button" onClick={() => addNotes()} className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-white hover:bg-primary-hover" data-testid={`add-notes-empty-${object.id}`}>
                    <Plus className="size-3.5" aria-hidden /> Agregar notas
                  </button>
                )}
              </div>
            ),
          }}
        />
      )}
      {site && notes.active && !manual && !isBanner && !isModule && <p className="mt-1 text-center font-sans text-[11px] font-medium text-warning-ink">Objeto automático: no admite notas manuales</p>}
      {menu.position && <ContextMenu x={menu.position.x} y={menu.position.y} items={menuItems} label={`Acciones de ${object.name}`} onClose={menu.close} />}
    </div>
  )
}
