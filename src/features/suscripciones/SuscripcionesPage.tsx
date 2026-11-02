// /suscripciones · Módulo de planes, suscripciones, pagos y eventos (spec de usuarios, paywall y
// suscripciones, §5 a §7). Tres pestañas: el catálogo que ve el sitio, los lectores suscriptos y todo
// lo que avisó el proveedor de pagos. Requiere el permiso «Suscripciones».
import { useState } from 'react'
import { Notice } from '../../components/ui/Notice'
import { PageHeader } from '../../components/ui/PageHeader'
import { tabClass } from '../../components/ui/uiStyles'
import { STORAGE_MODE } from '../../lib/api'
import { EventosTab } from './EventosTab'
import { PlanesTab } from './PlanesTab'
import { SuscripcionesTab } from './SuscripcionesTab'

const TABS = [
  { id: 'planes', label: 'Planes', hint: 'El catálogo que se ofrece en el sitio.' },
  { id: 'suscripciones', label: 'Suscripciones', hint: 'Quién está suscripto y en qué estado.' },
  { id: 'eventos', label: 'Eventos y pagos', hint: 'Los avisos del proveedor y los movimientos.' },
] as const

type TabId = (typeof TABS)[number]['id']

export function SuscripcionesPage() {
  const [tab, setTab] = useState<TabId>('planes')
  const current = TABS.find((t) => t.id === tab) ?? TABS[0]

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <PageHeader
        title="Suscripciones"
        description="Planes del sitio, lectores suscriptos y lo que informa el proveedor de pagos. El estado de una suscripción solo cambia con avisos verificados del proveedor: una vuelta del navegador no activa nada."
        titleTestId="suscripciones-title"
        tabs={
          <nav aria-label="Secciones de suscripciones" className="flex gap-6">
            {TABS.map((t) => (
              <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id)} className={tabClass(tab === t.id)} data-testid={`suscripciones-tab-${t.id}`}>
                {t.label}
              </button>
            ))}
          </nav>
        }
      />
      <div className="max-w-[1200px] space-y-4 p-5 sm:p-6">
        {STORAGE_MODE !== 'api' && <Notice>Las suscripciones viven en la base de datos: este módulo funciona con la API local corriendo.</Notice>}
        <p className="text-xs text-ink-secondary">{current.hint}</p>
        {tab === 'planes' && <PlanesTab />}
        {tab === 'suscripciones' && <SuscripcionesTab />}
        {tab === 'eventos' && <EventosTab />}
      </div>
    </div>
  )
}
