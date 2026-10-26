import { FileText } from 'lucide-react'
import { PendingDot } from '../../components/ui/PendingDot'
import { usePortada } from './portadaStoreContext'
import { getPortalPages, getTemplate, templateLabel } from './selectors'
import { useSelectedPage } from './useSelectedPage'

export function PageSelector() {
  const { data, changedContainers } = usePortada()
  const mark = (id: string) => (changedContainers.has(id) ? ' · sin guardar' : '')
  const [page, select] = useSelectedPage()
  return (
    <label className="flex items-center gap-2">
      <FileText className="size-4 text-ink-muted" aria-hidden />
      <span className="text-xs font-semibold text-ink-secondary">Página</span>
      <select
        value={page.slug}
        onChange={(e) => select(e.target.value)}
        aria-label="Seleccionar página"
        data-testid="page-selector"
        className="rounded-md border-0 bg-white py-1 pr-8 pl-2 text-sm font-medium text-ink ring-1 ring-line ring-inset focus:ring-2 focus:ring-primary"
      >
        <optgroup label="Páginas">
          {getPortalPages(data).map((p) => (
            <option key={p.id} value={p.slug}>
              {p.name} — {templateLabel(getTemplate(data, p.templateId))}
              {mark(p.id)}
            </option>
          ))}
        </optgroup>
      </select>
      {changedContainers.has(page.id) && (
        <span className="inline-flex items-center gap-1.5 text-xs text-warning-ink" data-testid="page-pending">
          <PendingDot /> sin guardar
        </span>
      )}
    </label>
  )
}
