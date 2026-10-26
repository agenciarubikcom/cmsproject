import { useMemo } from 'react'
import { useBanners } from '../banners/bannersStoreContext'
import { useContenidos } from '../contenidos/contenidosStoreContext'
import { useSettings } from '../general/settingsStoreContext'
import { usePortada } from '../portada/portadaStoreContext'
import { useModules } from '../reutilizables/modulesStoreContext'
import { useTaxonomy } from '../taxonomy/taxonomyStoreContext'
import { collectMediaUsage, type MediaUse, type UsageSource } from './usage'

/** Usos de cada archivo en lo guardado de todos los módulos (Portada incluye sus cambios sin guardar). */
export function useMediaUsage(): Map<string, MediaUse[]> {
  const { notes } = useContenidos()
  const { positions } = useBanners()
  const { categories, tags } = useTaxonomy()
  const { saved } = useSettings()
  const { data } = usePortada()
  const { modules } = useModules()
  return useMemo(() => {
    const sources: UsageSource[] = [
      ...notes.map((n) => ({ module: 'Contenidos', label: n.title || 'Nota sin título', to: `/contenidos/${n.id}`, data: n })),
      ...positions.map((p) => ({ module: 'Banners', label: p.name, to: `/banners/${p.id}`, data: p })),
      ...categories.map((c) => ({ module: 'Categorías', label: c.name, to: '/categorias', data: c })),
      ...tags.map((t) => ({ module: 'Tags', label: t.name, to: '/tags', data: t })),
      { module: 'General', label: 'Configuración del sitio', to: '/general', data: saved },
      ...modules.map((m) => ({ module: 'Módulos', label: m.name, to: `/modulos/${m.id}`, data: m })),
      ...data.pages.map((p) => ({ module: 'Portada', label: p.name, to: `/portada/contenido?pagina=${p.slug}`, data: { ...p, notes: undefined } })),
    ]
    return collectMediaUsage(sources)
  }, [notes, positions, categories, tags, saved, data.pages, modules])
}
