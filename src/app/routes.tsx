import { Navigate, type RouteObject } from 'react-router-dom'
import { AppLayout } from '../components/layout/AppLayout'
import { RouteLoading } from '../components/ui/RouteLoading'
import { ModulePlaceholder } from '../features/modulos/ModulePlaceholder'
import { PortadaPage } from '../features/portada/PortadaPage'
import { RequireAccess } from '../features/usuarios/RequireAccess'
import { LoginPage } from '../features/usuarios/LoginPage'
import { RequireLogin } from '../features/usuarios/RequireLogin'

// Las pantallas se cargan al abrirlas (carga diferida), así el panel arranca liviano.
const generalPage = async () => ({ Component: (await import('../features/general/GeneralPage')).GeneralPage })

export const routes: RouteObject[] = [
  // Inicio de sesión (ADR 0018): fuera del panel.
  { path: '/login', element: <LoginPage /> },
  {
    path: '/',
    // Todo el panel requiere sesión iniciada.
    element: (
      <RequireLogin>
        <AppLayout />
      </RequireLogin>
    ),
    // Se muestra mientras carga una ruta diferida (Modo Template) en la primera visita.
    hydrateFallbackElement: <RouteLoading />,
    children: [
      // Inicio: la raíz del panel lleva al resumen (dashboard), para cualquier sesión.
      { index: true, element: <Navigate to="/inicio" replace /> },
      { path: 'inicio', lazy: async () => ({ Component: (await import('../features/inicio/InicioPage')).InicioPage }) },
      {
        path: 'portada',
        element: <PortadaPage />,
        children: [
          { index: true, element: <Navigate to="contenido" replace /> },
          // Permisos por modo (ADR 0017): armar la portada o cambiar su estructura. La vista previa, libre.
          { element: <RequireAccess any={['portada.editar']} />, children: [{ path: 'contenido', lazy: async () => ({ Component: (await import('../features/portada/ContentMode')).ContentMode }) }] },
          {
            element: <RequireAccess any={['portada.estructura']} />,
            children: [
              // Carga diferida: Modo Template incluye Gridstack, que no hace falta en el resto del panel.
              { path: 'template', lazy: async () => ({ Component: (await import('../features/portada/TemplateMode')).TemplateMode }) },
              // Editor de layout de un bloque en grilla (también usa Gridstack: carga diferida).
              { path: 'layout', lazy: async () => ({ Component: (await import('../features/portada/LayoutEditorPage')).LayoutEditorPage }) },
            ],
          },
          { path: 'vista-previa', lazy: async () => ({ Component: (await import('../features/portada/PreviewPage')).PreviewPage }) },
          { path: '*', element: <Navigate to="/portada/contenido" replace /> },
        ],
      },
      {
        path: 'contenidos',
        element: <RequireAccess any={['contenidos.crear', 'contenidos.editar']} />,
        children: [
          { index: true, lazy: async () => ({ Component: (await import('../features/contenidos/ContenidosListPage')).ContenidosListPage }) },
          // Carga diferida: el editor incluye TipTap, que no hace falta en el resto del panel.
          { path: 'nueva', lazy: async () => ({ Component: (await import('../features/contenidos/NoteEditorPage')).NoteEditorPage }) },
          { path: ':noteId', lazy: async () => ({ Component: (await import('../features/contenidos/NoteEditorPage')).NoteEditorPage }) },
          // Carga diferida: incluye la vista de la nota con su plantilla (ADR 0010).
          { path: ':noteId/vista-previa', lazy: async () => ({ Component: (await import('../features/contenidos/NotePreviewPage')).NotePreviewPage }) },
          { path: '*', element: <Navigate to="/contenidos" replace /> },
        ],
      },
      // Diseño de notas: plantillas de la página de una nota y su editor visual (carga diferida, ADR 0010).
      { element: <RequireAccess any={['disenos.gestionar']} />, children: [{ path: 'disenos-notas', lazy: async () => ({ Component: (await import('../features/notetemplates/NoteTemplatesListPage')).NoteTemplatesListPage }) }] },
      { element: <RequireAccess any={['disenos.gestionar']} />, children: [{ path: 'disenos-notas/:templateId', lazy: async () => ({ Component: (await import('../features/notetemplates/NoteTemplateEditorPage')).NoteTemplateEditorPage }) }] },
      // Diseño de secciones (ADR 0020): misma colección y mismo editor que Diseño de notas.
      { element: <RequireAccess any={['disenos.gestionar']} />, children: [{ path: 'disenos-secciones', lazy: async () => ({ Component: (await import('../features/notetemplates/SectionTemplatesListPage')).SectionTemplatesListPage }) }] },
      {
        element: <RequireAccess any={['disenos.gestionar']} />,
        children: [{ path: 'disenos-secciones/:templateId', lazy: async () => { const { NoteTemplateEditorPage } = await import('../features/notetemplates/NoteTemplateEditorPage'); return { Component: () => <NoteTemplateEditorPage kind="seccion" /> } } }],
      },
      // Módulos reutilizables (ADR 0019): biblioteca y generador.
      {
        element: <RequireAccess any={['modulos.gestionar']} />,
        children: [
          { path: 'modulos', lazy: async () => ({ Component: (await import('../features/reutilizables/ModulesListPage')).ModulesListPage }) },
          { path: 'modulos/:moduleId', lazy: async () => ({ Component: (await import('../features/reutilizables/ModuleEditorPage')).ModuleEditorPage }) },
        ],
      },
      { element: <RequireAccess any={['general.gestionar']} />, children: [{ path: 'rss', lazy: async () => ({ Component: (await import('../features/rss/RssPage')).RssPage }) }] },
      // Banners: catálogo de posiciones publicitarias y su editor (carga diferida).
      { element: <RequireAccess any={['menus.gestionar']} />, children: [{ path: 'menus', lazy: async () => ({ Component: (await import('../features/menus/MenusPage')).MenusPage }) }] },
      { element: <RequireAccess any={['banners.gestionar']} />, children: [{ path: 'banners', lazy: async () => ({ Component: (await import('../features/banners/BannersListPage')).BannersListPage }) }] },
      { element: <RequireAccess any={['banners.gestionar']} />, children: [{ path: 'banners/:bannerId', lazy: async () => ({ Component: (await import('../features/banners/BannerEditorPage')).BannerEditorPage }) }] },
      { element: <RequireAccess any={['contenidos.crear', 'contenidos.editar']} />, children: [{ path: 'integraciones', lazy: async () => ({ Component: (await import('../features/integraciones/IntegracionesPage')).IntegracionesPage }) }] },
      // Configuración global del sitio.
      // Categorías y tags (ADR 0012).
      { element: <RequireAccess any={['taxonomia.gestionar']} />, children: [{ path: 'categorias', lazy: async () => ({ Component: (await import('../features/taxonomy/TaxonomyPage')).CategoriesPage }) }] },
      { element: <RequireAccess any={['taxonomia.gestionar', 'disenos.gestionar']} />, children: [{ path: 'categorias/:categoryId/vista-previa', lazy: async () => ({ Component: (await import('../features/notetemplates/SectionPreviewPage')).SectionPreviewPage }) }] },
      { element: <RequireAccess any={['taxonomia.gestionar']} />, children: [{ path: 'tags', lazy: async () => ({ Component: (await import('../features/taxonomy/TaxonomyPage')).TagsPage }) }] },
      // Biblioteca de archivos: imágenes y clips de video (ADR 0016).
      { element: <RequireAccess any={['archivos.subir', 'archivos.gestionar']} />, children: [{ path: 'archivos', lazy: async () => ({ Component: (await import('../features/archivos/ArchivosPage')).ArchivosPage }) }] },
      { element: <RequireAccess any={['general.gestionar']} />, children: [{ path: 'general', lazy: generalPage }] },
      // Respaldo de datos: exportar, importar y copias de respaldo (ADR 0011).
      { element: <RequireAccess any={['datos.gestionar']} />, children: [{ path: 'datos', lazy: async () => ({ Component: (await import('../features/datos/DatosPage')).DatosPage }) }] },
      { element: <RequireAccess any={['metricas.ver']} />, children: [{ path: 'metricas', lazy: async () => ({ Component: (await import('../features/metricas/MetricsPage')).MetricsPage }) }] },
      // Planes, suscripciones, pagos y eventos del proveedor (ADR 0040).
      { element: <RequireAccess any={['suscripciones.gestionar']} />, children: [{ path: 'suscripciones', lazy: async () => ({ Component: (await import('../features/suscripciones/SuscripcionesPage')).SuscripcionesPage }) }] },
      { element: <RequireAccess any={['sistema.ver']} />, children: [{ path: 'sistema', lazy: async () => ({ Component: (await import('../features/sistema/SystemStatusPage')).SystemStatusPage }) }] },
      { element: <RequireAccess any={['general.gestionar']} />, children: [{ path: 'general/:seccion', lazy: generalPage }] },
      // Mis datos y contraseña (ADR 0018): para cualquier sesión.
      { path: 'mi-cuenta', lazy: async () => ({ Component: (await import('../features/usuarios/MisDatosPage')).MisDatosPage }) },
      // Usuarios y perfiles (ADR 0017).
      {
        element: <RequireAccess any={['usuarios.gestionar']} />,
        children: [
          { path: 'usuarios', lazy: async () => ({ Component: (await import('../features/usuarios/UsuariosPage')).UsuariosPage }) },
          { path: 'perfiles', lazy: async () => ({ Component: (await import('../features/usuarios/PerfilesPage')).PerfilesPage }) },
        ],
      },
      { path: ':moduleId', element: <ModulePlaceholder /> },
      { path: '*', element: <ModulePlaceholder /> },
    ],
  },
]
