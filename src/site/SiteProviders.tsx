// Los stores del panel ya cargados con lo publicado (ADR 0026): en modo 'public' (solo lectura) y sin
// esperar ni mostrar «Cargando…», para que el servidor dibuje la página completa y el navegador hidrate
// con los mismos datos.
import { useMemo, type ReactNode } from 'react'
import { ConfirmProvider } from '../components/ui/Confirm'
import { ToastProvider } from '../components/ui/Toast'
import { ArchivosStoreProvider } from '../features/archivos/ArchivosStore'
import { BannersStoreProvider } from '../features/banners/BannersStore'
import { loadBannersNow } from '../features/banners/storage'
import { ContenidosStoreProvider } from '../features/contenidos/ContenidosStore'
import { CONTENIDOS_SCHEMA_VERSION } from '../features/contenidos/mockData'
import { SettingsStoreProvider } from '../features/general/SettingsStore'
import { loadSettingsNow } from '../features/general/storage'
import { MenusStoreProvider } from '../features/menus/MenusStore'
import { loadMenusNow } from '../features/menus/storage'
import { NoteTemplatesStoreProvider } from '../features/notetemplates/NoteTemplatesStore'
import { loadNoteTemplatesNow } from '../features/notetemplates/storage'
import { PortadaStoreProvider } from '../features/portada/PortadaStore'
import { loadPortadaNow } from '../features/portada/storage'
import { ModulesStoreProvider } from '../features/reutilizables/ModulesStore'
import { loadModulesNow } from '../features/reutilizables/storage'
import { TAXONOMY_SCHEMA_VERSION } from '../features/taxonomy/model'
import { TaxonomyStoreProvider } from '../features/taxonomy/TaxonomyStore'
import { UsuariosStoreProvider } from '../features/usuarios/UsuariosStore'
import { setSiteTimeZone } from '../lib/dates'
import { installPublicSite, type PublicSiteData } from '../lib/publicSite'

/** Los stores del panel, ya cargados con lo publicado (modo 'public': solo lectura). */
export function SiteProviders({ site, children }: { site: PublicSiteData; children: ReactNode }) {
  // Sincrónico y antes de los stores: sus cargas leen de acá (en el servidor y al hidratar).
  const preloaded = useMemo(() => {
    installPublicSite(site)
    const settings = loadSettingsNow()
    // Las fechas, en la zona del medio: iguales en el servidor y en el navegador.
    setSiteTimeZone(settings.data.identity.timezone)
    return {
      archivos: { assets: site.media, missing: new Set<string>(), unavailable: null },
      settings,
      taxonomy: { status: 'saved' as const, data: { schemaVersion: TAXONOMY_SCHEMA_VERSION, categories: site.categories, tags: site.tags, review: [] } },
      contenidos: { status: 'saved' as const, data: { schemaVersion: CONTENIDOS_SCHEMA_VERSION, notes: site.notes } },
      banners: loadBannersNow(),
      noteTemplates: loadNoteTemplatesNow(),
      modules: loadModulesNow(),
      portada: loadPortadaNow(),
      menus: loadMenusNow(),
    }
  }, [site])
  return (
    <ToastProvider>
      <ConfirmProvider>
        <ArchivosStoreProvider preloaded={preloaded.archivos}>
          <SettingsStoreProvider preloaded={preloaded.settings}>
            <TaxonomyStoreProvider preloaded={preloaded.taxonomy}>
              <UsuariosStoreProvider>
                <ContenidosStoreProvider preloaded={preloaded.contenidos}>
                  <BannersStoreProvider preloaded={preloaded.banners}>
                    <NoteTemplatesStoreProvider preloaded={preloaded.noteTemplates}>
                      <ModulesStoreProvider preloaded={preloaded.modules}>
                        <PortadaStoreProvider preloaded={preloaded.portada}>
                          <MenusStoreProvider preloaded={preloaded.menus}>{children}</MenusStoreProvider>
                        </PortadaStoreProvider>
                      </ModulesStoreProvider>
                    </NoteTemplatesStoreProvider>
                  </BannersStoreProvider>
                </ContenidosStoreProvider>
              </UsuariosStoreProvider>
            </TaxonomyStoreProvider>
          </SettingsStoreProvider>
        </ArchivosStoreProvider>
      </ConfirmProvider>
    </ToastProvider>
  )
}
