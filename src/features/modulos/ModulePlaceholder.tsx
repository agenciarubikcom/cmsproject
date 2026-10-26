import { Construction } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { ALL_MODULES } from '../../config/navigation'

/** Pantalla para los módulos del menú que todavía no tienen implementación. */
export function ModulePlaceholder() {
  const { moduleId } = useParams()
  const mod = ALL_MODULES.find((m) => m.id === moduleId)
  if (!mod) {
    return (
      <div className="p-10 text-sm text-ink-secondary">
        No existe el módulo solicitado.{' '}
        <Link to="/portada/contenido" className="font-medium text-primary underline">
          Ir a Portada
        </Link>
      </div>
    )
  }
  return (
    <div className="flex flex-1 items-center justify-center p-10">
      <div className="max-w-md text-center">
        <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-line-soft text-ink-secondary">
          <mod.icon className="size-6" aria-hidden />
        </span>
        <h1 className="text-lg font-bold text-ink">{mod.label}</h1>
        <p className="mt-1 text-sm text-ink-secondary">{mod.description}</p>
        <p className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-warning-soft px-3 py-1.5 text-xs font-medium text-warning-ink">
          <Construction className="size-3.5" aria-hidden /> Módulo pendiente: está en la hoja de ruta, todavía no implementado.
        </p>
        <p className="mt-6">
          <Link to="/portada/contenido" className="text-sm font-medium text-primary hover:underline">
            Volver a Portada
          </Link>
        </p>
      </div>
    </div>
  )
}
