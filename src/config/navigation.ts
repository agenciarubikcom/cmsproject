// Configuración centralizada del menú. Los módulos provienen de la documentación pública
// del producto de referencia; su existencia y nombres actuales están por validar.
import {
  Activity,
  DatabaseBackup,
  BarChart3,
  Bell,
  CreditCard,
  FileText,
  FolderOpen,
  Home,
  LayoutDashboard,
  LayoutTemplate,
  Menu as MenuIcon,
  Megaphone,
  Plug,
  Puzzle,
  Rss,
  Send,
  Settings,
  Shapes,
  ShieldCheck,
  Tags,
  Users,
  type LucideIcon,
  PanelsTopLeft,
} from 'lucide-react'

import type { PermissionId } from '../features/usuarios/types'

export const APP_NAME = 'Redacción CMS'

export interface NavModule {
  id: string
  label: string
  path: string
  icon: LucideIcon
  status: 'disponible' | 'pendiente'
  description: string
  /** Se muestra a quien tenga alguno de estos permisos (ADR 0017). Sin lista: a todos. */
  permissions?: PermissionId[]
}

export interface NavGroup {
  label: string
  modules: NavModule[]
}

const m = (id: string, label: string, icon: LucideIcon, description: string, status: NavModule['status'] = 'pendiente', permissions?: PermissionId[]): NavModule => ({
  id,
  label,
  path: `/${id}`,
  icon,
  status,
  description,
  ...(permissions ? { permissions } : {}),
})

export const NAVIGATION: NavGroup[] = [
  {
    label: 'Editorial',
    modules: [
      m('inicio', 'Inicio', Home, 'Resumen: tus últimas noticias, las métricas del sitio y lo próximo a publicar.', 'disponible'),
      m('portada', 'Portada', LayoutDashboard, 'Editor visual de páginas, templates, regiones y objetos.', 'disponible', ['portada.editar', 'portada.estructura']),
      m('contenidos', 'Contenidos', FileText, 'Listado, alta y edición de noticias con editor enriquecido.', 'disponible', ['contenidos.crear', 'contenidos.editar']),
      m('tags', 'Tags', Tags, 'Etiquetas para clasificar y relacionar contenidos.', 'disponible', ['taxonomia.gestionar']),
      m('categorias', 'Categorías', Shapes, 'Secciones y categorías del sitio, con jerarquía y orden.', 'disponible', ['taxonomia.gestionar']),
      m('archivos', 'Archivos', FolderOpen, 'Biblioteca de imágenes y clips de video, para usar en todo el CMS.', 'disponible', ['archivos.subir', 'archivos.gestionar']),
    ],
  },
  {
    label: 'Diseño',
    modules: [
      m('disenos-notas', 'Diseño de notas', LayoutTemplate, 'Plantillas visuales de la página de una nota: regiones, elementos y estilos.', 'disponible', ['disenos.gestionar']),
      m('disenos-secciones', 'Diseño de secciones', PanelsTopLeft, 'Plantillas de la página de una sección (categoría): encabezado, noticias de la sección, módulos y banners.', 'disponible', ['disenos.gestionar']),
      m('menus', 'Menús', MenuIcon, 'Menús del sitio con categorías, páginas y enlaces internos o externos, y cuál usa cada tipo de página.', 'disponible', ['menus.gestionar']),
      m('modulos', 'Módulos', Puzzle, 'Generador de módulos reutilizables: se definen una vez y se colocan en Portada y en las plantillas de notas.', 'disponible', ['modulos.gestionar']),
    ],
  },
  {
    label: 'Distribución',
    modules: [
      m('rss', 'RSS', Rss, 'Feeds públicos del sitio y sus sitemaps asociados.', 'disponible', ['general.gestionar']),
      m('envios', 'Envíos', Send, 'Newsletters y envíos programados.'),
      m('banners', 'Banners', Megaphone, 'Posiciones publicitarias: imágenes con enlace y código de proveedores.', 'disponible', ['banners.gestionar']),
      m('integraciones', 'Integraciones', Plug, 'Importadores y conexiones con servicios externos, como WordPress XML.', 'disponible', ['contenidos.crear', 'contenidos.editar']),
    ],
  },
  {
    label: 'Administración',
    modules: [
      m('usuarios', 'Usuarios', Users, 'Equipo editorial: quién entra, con qué perfil y en qué secciones. También son los autores de las notas.', 'disponible', ['usuarios.gestionar']),
      m('perfiles', 'Perfiles', ShieldCheck, 'Qué puede hacer cada perfil (permisos por módulo).', 'disponible', ['usuarios.gestionar']),
      m('general', 'General', Settings, 'Configuración global del sitio: identidad, tema, tipografías, layout y SEO.', 'disponible', ['general.gestionar']),
      m('datos', 'Respaldo de datos', DatabaseBackup, 'Qué hay guardado, exportar e importar en JSON y copias de respaldo.', 'disponible', ['datos.gestionar']),
      m('metricas', 'Métricas', BarChart3, 'Visitas del sitio: por día, notas y secciones más leídas, de dónde llegan y desde qué dispositivo.', 'disponible', ['metricas.ver']),
      m('suscripciones', 'Suscripciones', CreditCard, 'Planes del sitio, lectores suscriptos, pagos y avisos del proveedor de pagos.', 'disponible', ['suscripciones.gestionar']),
      m('sistema', 'Estado del sistema', Activity, 'Base de datos, disco, copias de seguridad y registro de errores.', 'disponible', ['sistema.ver']),
      m('novedades', 'Novedades', Bell, 'Cambios y anuncios del sistema.'),
    ],
  },
]

export const ALL_MODULES = NAVIGATION.flatMap((g) => g.modules)
