import { Component, type ReactNode } from 'react'
import { reportBannerError } from './runtime/adapters'
import type { BannerProvider } from './types'

/** Si un banner falla al dibujarse, se muestra un aviso en su lugar y el resto de la página sigue. */
export class BannerBoundary extends Component<{ positionId: string; provider?: BannerProvider; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    reportBannerError({ positionId: this.props.positionId, provider: this.props.provider ?? 'html', message: error instanceof Error ? error.message : 'Error al mostrar el banner' })
  }

  render() {
    if (this.state.failed) {
      return (
        <p className="rounded-md bg-warning-soft px-3 py-2 text-xs text-warning-ink" role="status" data-testid="banner-failed">
          No se pudo mostrar este banner. El resto de la página no se ve afectado.
        </p>
      )
    }
    return this.props.children
  }
}
