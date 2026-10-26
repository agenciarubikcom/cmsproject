// Barra de consentimiento del sitio (ADR 0025): sin aceptar, no se carga publicidad (los adaptadores
// de los banners lo exigen).
import { writeConsent, type Consent } from './consentPref'

export function ConsentBar({ onChoose }: { onChoose: (c: Consent) => void }) {
  const choose = (c: Consent) => {
    writeConsent(c)
    onChoose(c)
  }
  return (
    <div role="region" aria-label="Privacidad" className="fixed inset-x-0 bottom-0 z-50 border-t border-site-border bg-site-card px-[var(--site-margin)] py-3 font-site-body text-site-text shadow-lg" data-testid="consent-bar">
      <div className="mx-auto flex max-w-[var(--site-container)] flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 text-sm">Usamos cookies de terceros para mostrar publicidad. Podés aceptarlas o seguir sin ellas: el contenido se ve igual.</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => choose('rechazado')} className="rounded border border-site-border px-3 py-1.5 text-sm font-semibold" data-testid="consent-reject">
            Rechazar
          </button>
          <button type="button" onClick={() => choose('aceptado')} className="rounded bg-site-primary px-3 py-1.5 text-sm font-semibold text-site-bg" data-testid="consent-accept">
            Aceptar
          </button>
        </div>
      </div>
    </div>
  )
}
