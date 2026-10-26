import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { ConfirmProvider } from '../components/ui/Confirm'
import { ToastProvider } from '../components/ui/Toast'
import { ArchivosStoreProvider } from '../features/archivos/ArchivosStore'
import { BannersStoreProvider } from '../features/banners/BannersStore'
import { ContenidosStoreProvider } from '../features/contenidos/ContenidosStore'
import { SettingsStoreProvider } from '../features/general/SettingsStore'
import { DragProvider } from '../features/portada/dnd'
import { NoteTemplatesStoreProvider } from '../features/notetemplates/NoteTemplatesStore'
import { PortadaStoreProvider } from '../features/portada/PortadaStore'
import { TaxonomyStoreProvider } from '../features/taxonomy/TaxonomyStore'
import { ModulesStoreProvider } from '../features/reutilizables/ModulesStore'
import { MenusStoreProvider } from '../features/menus/MenusStore'
import { UsuariosStoreProvider } from '../features/usuarios/UsuariosStore'
import { routes } from './routes'
import { PANEL_BASE } from '../lib/api'

// El panel vive en /cms-edit (ADR 0033): las rutas de abajo son relativas a esa dirección.
const router = createBrowserRouter(routes, { basename: PANEL_BASE || '/' })

export function App() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        {/* Contenidos envuelve a Portada: Portada muestra sus noticias y guarda solo referencias. */}
        {/* Configuración global del sitio (General): aplica las variables --site-* a toda la app. */}
        {/* Banners: catálogo de posiciones publicitarias; Portada guarda solo referencias a ellas. */}
        {/* Plantillas de notas: diseño de la página de una nota; las notas guardan solo la referencia. */}
        {/* Biblioteca de archivos: imágenes y videos que el resto usa por referencia (ADR 0016). */}
        <ArchivosStoreProvider>
        <SettingsStoreProvider>
        {/* Categorías y tags: las notas y Portada guardan sus ids y toman los nombres de acá (ADR 0012). */}
        <TaxonomyStoreProvider>
        {/* Usuarios, perfiles y sesión simulada (ADR 0017): las notas toman de acá quién firma. */}
        <UsuariosStoreProvider>
        <ContenidosStoreProvider>
        <BannersStoreProvider>
        <NoteTemplatesStoreProvider>
        {/* Módulos reutilizables (ADR 0019): Portada y Diseño de notas le informan dónde se colocan. */}
        <ModulesStoreProvider>
          <PortadaStoreProvider>
            {/* Menús del sitio (ADR 0022): resuelven sus destinos con las páginas de Portada y las categorías. */}
            <MenusStoreProvider>
              <DragProvider>
                <RouterProvider router={router} />
              </DragProvider>
            </MenusStoreProvider>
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
