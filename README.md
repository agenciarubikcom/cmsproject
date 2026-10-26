# Redacción CMS — prototipo local

Réplica funcional de estudio de un CMS editorial, inspirada en los flujos documentados públicamente de Thinkindot CMS. No está afiliada a ese producto. Usa solo **datos de demostración**.

Incluye:
- el editor de **Portada** (Modo Contenido, Modo Template, editor de objetos, selector de contenidos y vista previa), con drag and drop;
- el módulo **Contenidos** (administrador de noticias y editor con TipTap);
- persistencia en el navegador.

## Requisitos

- Node.js 20.19+ o 22.12+ (LTS recomendado)
- npm 10+

## Cómo iniciar (Windows, PowerShell)

```powershell
cd D:\proyecto-cms
npm install
npm run dev
```

Abrir el panel en http://localhost:5173/cms-edit/ (o, desde el sitio, http://localhost:5175/cms-edit/; ADR 0033).

Otros comandos:

```powershell
npm run build     # verificación de tipos + build de producción en dist/
npm run preview   # sirve el build
npm run lint      # oxlint
npm test          # pruebas unitarias (Vitest, tests/unit)
```

## Qué se puede hacer

- **Modo Contenido** (`/portada/contenido`):
  - Se ve igual que la vista previa (vista *Como el sitio*), con las barras de edición de cada bloque; también hay una vista *Compacta*.
  - Elegir una página (Home o una sección).
  - Arrastrar objetos por su asa para reordenarlos o pasarlos a otra región compatible (también desde el menú ⋯ → *Mover a región…*).
  - Agregar notas a un bloque con *Agregar notas* (en las grillas) o la lupa (en los listados): se abre una búsqueda con filtros y se agregan varias seguidas.
  - Arrastrar notas desde el panel *Contenidos* (se abre con su botón; búsqueda y filtros por sección, estado, autor y fechas), entre objetos o dentro de un objeto.
  - Las notas se ven con la tipografía configurada en General.
  - Íconos sobre cada nota (al pasar el mouse): editarla, cambiarla por otra en el mismo lugar o quitarla.
  - Clic derecho sobre una nota para *Editar en página* (Título y Copete Portada), *Quitar de la columna*, *Publicada*, ocultar copete o adjunto, etc.
- **Modo Template** (`/portada/template`):
  - Asignar templates a páginas.
  - Colocar módulos reutilizables (el objeto *Módulo reutilizable* de la paleta); se crean y editan en *Módulos*.
  - Crear, duplicar y eliminar templates, y cambiar su plantilla de regiones.
  - *Editar estructura de regiones*: mover, ensanchar, achicar y estirar en alto las regiones sobre 12 columnas, agregarlas, renombrarlas y eliminarlas, igual que en la grilla de noticias.
  - Arrastrar objetos con Gridstack. Cada región es una columna que solo acepta los tipos de objeto que entran en su ancho.
  - Agregar objetos desde el *Administrador de objetos* y editar sus propiedades.
- **Widgets → módulos**: los widgets ya no existen como tal; lo reutilizable es un *módulo* (`/modulos`), que se coloca en Portada, en las notas y en las secciones, y cuyas notas se eligen en su editor. Los widgets guardados se convierten solos en módulos al abrir, con copia previa (ADR 0021).
- **Guardar** (o Ctrl+S) persiste la portada en `localStorage`. *Descartar* vuelve a lo último guardado. *⋮ → Restaurar datos de ejemplo* reinicia la portada.
- **Vista previa**: muestra el borrador como sitio ficticio, con los módulos incluidos (solo notas publicadas).
- **Bloques en grilla** (*Editar layout* en el bloque “Bloque en grilla” de la Home):
  - distribuyen las noticias en 12 columnas;
  - se puede elegir una plantilla (12, 6+6, 4+4+4, 3+3+3+3, 6+3+3, 6+2+2+2), mover las noticias y cambiarles el ancho arrastrando el borde;
  - cada noticia tiene alto, variante visual y visibilidad de imagen, título, bajada y sección;
  - escritorio, tablet y móvil se configuran por separado.
- **Contenidos** (`/contenidos`):
  - **Listado:** tabla de noticias con búsqueda por título, pestañas por estado (borrador, en revisión, programada, publicada), filtros por sección, autor y fechas, orden y paginación.
  - **Acciones:** crear, editar, duplicar, vista previa y eliminar.
- **Menú lateral responsivo:** expandido o solo iconos (botón *Contraer menú*); en pantallas chicas se abre desde el botón de menú de la barra superior.
- **Editor de noticias** (`/contenidos/nueva`):
  - **Campos:** volanta, título, bajada, cuerpo con TipTap, autor, sección, etiquetas, imagen principal, fecha de publicación, slug y metadatos SEO con recomendaciones.
  - **Promo:** cómo se ve la nota agrupada en portadas y listados (título más llamador, otra bajada o foto, o un video de YouTube en loop que se carga recién cuando está en pantalla).
  - **Validación:** depende del estado; un borrador solo exige el título.
  - **Vista previa en vivo:** en pantallas anchas está siempre a la derecha del formulario y muestra lo que escribís, sin guardar, en Escritorio, Tablet o Móvil. El ancho de la vista previa se ajusta arrastrando el separador (doble clic: ancho original) y se recuerda. Las propiedades (publicación, clasificación, diseño, imagen, SEO, en portada) van en paneles desplegables debajo.
  - **Guardar:** con el botón principal o Ctrl+S.
- **Grillas con diseño propio:** en el editor de layout de cada bloque en grilla (“Editar layout”), las pestañas Encabezado, Sponsor, Diseño y Responsive configuran:
  - fondo con texto automático por contraste;
  - título y/o logo con enlace;
  - sponsor con logo, enlace y posición;
  - borde y espaciado.

  Nada de eso mueve las noticias.
- **Categorías y tags** (`/categorias`, `/tags`): entidades propias con dirección (slug) única, descripción, imagen con texto alternativo y, en las categorías, jerarquía (sin ciclos), orden y SEO. Se pueden buscar, filtrar, ordenar, activar o desactivar, eliminar (decidiendo qué pasa con sus notas) y unificar. Las notas y los filtros de los bloques las guardan por id, así que renombrar no rompe nada. Desde la nota se puede crear un tag nuevo.
- **Respaldo de datos:** qué hay guardado de cada módulo, exportar e importar todo en JSON y copias de respaldo de los datos que no se pudieron leer. Cada documento guardado indica a qué medio pertenece (preparación multiempresa; no es aislamiento real).
- **Diseño de notas:** plantillas reutilizables para la página de una nota, con un editor visual (catálogo, lienzo y propiedades). Regiones de una a tres columnas, elementos que se arrastran, estilos de página, región y elemento con herencia y aviso de contraste, vista en escritorio, tablet y móvil, y deshacer. Cada nota elige su plantilla y puede ocultar elementos solo para ella.
- **Diseño de secciones:** el mismo editor, para la página de una sección (categoría): encabezado de la sección, sus noticias (lista o tarjetas, con “Ver más”), módulos y banners. Cada categoría elige su plantilla en Categorías o hereda la de su categoría superior (o la predeterminada), y se puede ver la página de cada sección.
- **Selección de noticias:** cada bloque puede ser manual, automático o mixto, con filtros de inclusión y exclusión por autor, sección y tags (alguno o todos), orden y cantidad, y vista previa real. Se puede configurar por template o de forma particular para una página. Las notas pueden insertar bloques (relacionadas, misma sección, mismo autor, tags o banner) después de un párrafo o donde está el cursor, con noticias que se pueden cliquear y la opción de completar con las últimas publicadas.
- **Módulos reutilizables** (`/modulos`): se define un módulo una vez (por ejemplo, “Últimas noticias” en tarjetas, con 6 noticias) y se coloca en Portada y en las plantillas de notas. Cada lugar hereda del módulo y puede ajustar cantidad, columnas, título y qué se muestra; un cambio en el módulo se ve en todos los lugares. Se presenta en tarjetas o **en grilla**: la misma grilla de 12 columnas de los bloques de Portada (plantillas, tamaños por pantalla, encabezado, sponsor y diseño), con posiciones que muestran noticias (en orden o una nota fija), imágenes, videos de YouTube o HTML. El HTML nunca se ejecuta en el panel: en el sitio corre aislado en un iframe sandbox, y cargarlo requiere un permiso propio.
- **Usuarios y perfiles** (`/usuarios`, `/perfiles`): el equipo editorial y quienes firman las notas (autor = usuario). Perfiles fijos (Propietario, Administrador, Editor, Redactor, Colaborador) con permisos editables en una matriz, y secciones asignadas por persona. Los permisos se aplican en todo el panel: menú, pantallas, notas en solo lectura, publicar, archivos y código de banners. **Inicio de sesión** con mail y contraseña (ADR 0018): el primer ingreso configura la contraseña del propietario; el resto del equipo recibe una provisoria y la cambia al entrar. El menú del usuario tiene *Mis datos* y *Cerrar sesión*; *Ver como* (vista previa de permisos, para quien administra) está en Usuarios, en cada fila. Las contraseñas se guardan solo como hash en el navegador: es un prototipo y no reemplaza a un servidor, que es quien tiene que controlar el acceso y los permisos.
- **Banners** (`/banners`): catálogo de posiciones publicitarias. Cada una tiene variantes por dispositivo, imagen con enlace o código (HTML o Google Ad Manager) y tamaños IAB o personalizados. Se colocan con el objeto “Banner” de Modo Template. El código nunca se ejecuta en el panel.
- **General** (`/general`): configuración global del sitio en 10 secciones con previsualización:
  - identidad y logotipos;
  - colores (claro/oscuro);
  - tipografías (con el catálogo completo de Google Fonts: se descargan solo las fuentes elegidas y en uso);
  - layout y breakpoints;
  - cabecera;
  - pie;
  - información;
  - redes;
  - SEO;
  - integraciones.

  Se aplica a las vistas previas de Portada y de las notas.
- **Integración:** las noticias creadas o editadas aparecen en el panel *Contenidos* de Portada. Si cambiás el título original, se conservan los *Título Portada* configurados en cada bloque.

Si ya habías guardado datos con una versión anterior, se migran solos al abrir: las noticias que estaban dentro de Portada pasan al módulo Contenidos, y las secciones y etiquetas escritas como texto pasan a categorías y tags, y los widgets pasan a ser módulos (con una copia previa en *Respaldo de datos*; los nombres que solo difieren en acentos o mayúsculas quedan para revisar en *Tags* o *Categorías*). Para ver todas las páginas de demostración, usá *Restaurar datos de ejemplo* en Portada. Para las noticias, usá *Restaurar noticias de ejemplo* en Contenidos.

## Documentación

Ver [docs/](docs/README.md): inventario de pantallas, supuestos (confirmado / inferido / propuesto), decisiones y [guía de estilo y tokens](docs/design/tokens.md). Las instrucciones para asistentes de programación están en [CLAUDE.md](CLAUDE.md).
