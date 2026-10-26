// Enlace de vista previa en el sitio (ADR 0031): para mostrarle una nota sin publicar a alguien que no
// entra al panel. Lo crea la API (solo quien puede editar la nota), vence a las 48 horas y se puede
// revocar. Muestra la versión guardada de la nota. Solo con la API local (sin ella no hay sitio).
import { Link2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { TextInput } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { Notice } from '../../components/ui/Notice'
import { useToast } from '../../components/ui/toastContext'
import { api } from '../../lib/api'
import { siteBase } from '../../site/seo'
import { useSettings } from '../general/settingsStoreContext'
import type { SiteSettings } from '../general/types'
import { formatDateTime } from './selectors'

/**
 * Dirección del sitio público para los enlaces: VITE_SITE_URL si está; con el panel de desarrollo
 * (puerto 5173), el sitio local; si no, la del panel, que vive en el mismo dominio del sitio (ADR 0033).
 * Sin navegador, la de General.
 */
function previewBase(settings: SiteSettings): string {
  const configured = import.meta.env.VITE_SITE_URL as string | undefined
  if (configured) return configured.replace(/\/+$/, '')
  if (typeof window === 'undefined') return siteBase(settings)
  if (window.location.port === '5173') return `${window.location.protocol}//${window.location.hostname}:5175`
  return window.location.origin
}

export function SitePreviewLink({ noteId, dirty }: { noteId: string; dirty: boolean }) {
  const toast = useToast()
  const { saved: settings } = useSettings()
  const [open, setOpen] = useState(false)
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const create = async () => {
    setBusy(true)
    setError(null)
    const r = await api<{ token: string; expiresAt: string }>('POST', `/api/notes/${encodeURIComponent(noteId)}/preview-links`)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setLink({ url: `${previewBase(settings)}/vista-previa/${r.data.token}`, expiresAt: r.data.expiresAt })
  }

  const revoke = async () => {
    setBusy(true)
    const r = await api<{ revoked: number }>('DELETE', `/api/notes/${encodeURIComponent(noteId)}/preview-links`)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setLink(null)
    toast.success(r.data.revoked ? `Se revocaron ${r.data.revoked} ${r.data.revoked === 1 ? 'enlace' : 'enlaces'}: ya no abren la nota.` : 'No había enlaces vigentes.')
  }

  const copy = async () => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link.url)
      toast.success('Enlace copiado.')
    } catch {
      toast.error('No se pudo copiar: seleccioná el enlace y copialo a mano.')
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline" data-testid="site-preview-open">
        <Link2 className="size-3" aria-hidden /> Enlace de vista previa
      </button>
      <Modal
        open={open}
        title="Enlace de vista previa"
        subtitle="Para mostrar la nota en el sitio, sin publicarla, a alguien que no entra al panel."
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => void revoke()} disabled={busy} data-testid="site-preview-revoke">
              Revocar los enlaces de esta nota
            </Button>
            <Button variant="primary" onClick={() => void create()} disabled={busy} data-testid="site-preview-create">
              {link ? 'Crear otro enlace' : 'Crear enlace'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-ink-2">
          <p>Quien tenga el enlace ve la nota con su diseño real durante 48 horas, aunque no esté publicada. No aparece en buscadores. Revocalo si lo compartiste por error.</p>
          {dirty && <Notice tone="warning">Tenés cambios sin guardar: el enlace muestra la versión guardada.</Notice>}
          {error && (
            <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-xs text-danger-ink" data-testid="site-preview-error">
              {error}
            </p>
          )}
          {link && (
            <div className="space-y-2" data-testid="site-preview-link">
              <label htmlFor="site-preview-url" className="block text-xs font-semibold text-ink-2">
                Enlace (vence el {formatDateTime(link.expiresAt)})
              </label>
              <div className="flex gap-2">
                <TextInput id="site-preview-url" readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} className="flex-1" />
                <Button onClick={() => void copy()}>Copiar</Button>
                <a href={link.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center rounded-md px-3 text-sm font-semibold text-primary hover:bg-hover">
                  Abrir
                </a>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </>
  )
}
