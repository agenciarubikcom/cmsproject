# Supuestos y fuentes

Este prototipo se inspira en flujos descritos públicamente para Thinkindot CMS. No hay acceso al panel original ni a capturas verificadas, así que **no es una copia pixel-perfect**. No se copió código ni recursos del producto. La interfaz usa un nombre propio (“Redacción CMS”) para no confundirse con el producto real.

## Fuentes consultadas (2026-10-11)

| Fuente | Resultado |
|---|---|
| Centro de ayuda: guía para agregar/quitar notas de la Home (`help.thinkindot.com/wiki/spaces/TKB/pages/328695885`) | ✅ Accesible. Base del Modo Contenido y del menú contextual. |
| Centro de ayuda: guía de widgets (`.../pages/328564855`) | ✅ Accesible. Base de templates, regiones, objetos, offset y cantidad. |
| Centro de ayuda: guía de páginas (`.../pages/282460628`) | ✅ Accesible. Campos de página; todavía no implementados en el prototipo. |
| Sitio de Dos al Cubo, índice del centro de ayuda y Wayback Machine | ⏳ No consultados en este sprint. |

## Confirmado por documentación pública

- La aplicación **Portada** tiene **Modo Contenido** y **Modo Template**; la configuración de páginas está dentro de Modo Template.
- En Modo Contenido, una nota se agrega **arrastrándola** a un espacio de la portada, o con **Editar** → “editor de contenidos” → **lupa** → módulo **Contenidos**.
- El menú contextual (clic derecho) de una nota tiene: *Editar contenido*, *Publicada* (alterna publicada/pendiente), *Recarga*, *Editar columna*, *Quitar de la columna*, *Editar en página*, *Ocultar copete*, *Ocultar adjunto*.
- *Editar en página* permite cambiar **Título Portada** y **Copete Portada** sin modificar la nota original.
- *Editar columna* muestra todas las notas del espacio y permite quitar varias.
- Las **regiones** son las columnas del template: ancho fijo definido por diseño, alto variable, y admiten muchos objetos. Las define desarrollo y no se crean ni eliminan desde el panel.
- Los **objetos** son estilos de presentación (por ejemplo, nota destacada o listado de cuatro notas, mostrar o no la bajada) y se agregan desde el **Administrador de objetos**.
- Los listados se configuran con **Desplazamiento (offset)**, donde 0 es la nota más reciente, y **Cantidad**.
- El **Editor de Templates** tiene **Descripción** y **Plantilla** (configuración de regiones), con los botones *Grabar*, *Eliminar* y *Duplicar*.
- Un **widget** es una página reutilizable compuesta por objetos, con template propio. En este prototipo se unificó con los módulos reutilizables (ADR 0021).

## Inferido de la documentación

- Los objetos pertenecen al template y las notas asignadas a mano pertenecen a la página. Por eso dos páginas con el mismo template comparten la estructura, pero no las notas.
- “Espacio” o “columna” en la guía de la Home equivale a un objeto manual dentro de una región.
- Un objeto puede tener fuente **manual** (notas elegidas por el editor) o **automática** (offset/cantidad sobre las notas más recientes).
- La fuente automática solo considera notas **publicadas**.

## Propuestas propias (a validar)

- **Guardado explícito**: las ediciones quedan como borrador hasta pulsar *Guardar*, con estados “Cambios sin guardar”, “Guardado hh:mm” y “Error al guardar”. La guía no describe un paso de guardado en Modo Contenido, pero el sprint lo pide.
- **Reordenar y mover objetos en Modo Contenido**: lo pide la especificación del proyecto. Como el objeto es del template, el cambio afecta a todas las páginas que lo usan, y la pantalla lo avisa.
- Tipos de objeto (*Destacado*, *Listado de notas*, *Últimas noticias*, *Carrusel*), estilos visuales y opciones de visualización.
- Regla de compatibilidad: cada tipo exige un ancho mínimo de región (el carrusel necesita 6/12 columnas o más).
- Plantillas de ejemplo: 8+4, 6+3+3 y 12 columnas.
- Capacidad máxima de un objeto manual = su *Cantidad*; se rechaza agregar notas por encima.
- La misma nota puede estar en varios objetos de una página, pero no repetida en el mismo objeto.
- *Editar contenido* abre una edición mínima de la nota original hasta que exista el módulo Contenidos.
- *Recarga* no se implementó: en un prototipo local sin servidor no tiene efecto.
- Vista previa con una cabecera de diario ficticio.
- Atajos: Ctrl+S guarda; *Subir* y *Bajar* en el menú del objeto como alternativa al arrastre con teclado.

## Decisiones del sprint 2 (propuestas)

> Las decisiones sobre widgets de esta sección y la siguiente quedaron reemplazadas: desde el esquema 7 los widgets son módulos reutilizables (ADR 0021).

- **Widget = página de tipo `widget`.** La documentación lo define como “una página que se compone de distintos objetos… y puede reutilizarse dentro de otras páginas”, con template propio. Por eso se modela con la misma entidad que las páginas (`kind: 'widget'`) y se inserta mediante un objeto de tipo *Widget*. Su contenido se edita una vez y se ve en todas las páginas que lo insertan.
- **Color de fondo del widget** desde una paleta fija (equivale a *Características*). La imagen de fondo (*Archivo*) queda pendiente hasta que exista el módulo Archivos.
- **Inclusión circular prohibida:** un widget no puede insertarse, directa ni indirectamente, en su propio template.
- **“Sección de la página”** como fuente de los objetos automáticos: permite que un único template de sección sirva para todas las secciones.
- **Gridstack solo en Modo Template** (ver ADR 0002).
- **Plantilla “Dos columnas iguales (6 + 6)”**, agregada para widgets.

## Decisiones del sprint “Editor visual de portada” (propuestas)

- **Página y widget como tipos separados** (`PortalPage` / `WidgetPage`) dentro de una unión discriminada. Comparten estructura (template y notas asignadas), pero solo la página tiene sección y solo el widget tiene color.
- **Confirmación al guardar:** *Guardar* y Ctrl+S abren un resumen de lo que cambió desde el último guardado (páginas, templates, objetos y noticias), con la opción de seguir editando. La documentación pública no describe este paso: es una decisión propia, que el sprint pidió.
- **Indicador de cambios por página:** una página se marca como “sin guardar” si cambiaron sus notas asignadas o la estructura de su template (el template o alguno de sus objetos).
- **Duplicar y eliminar objetos en Modo Contenido:** el objeto pertenece al template, así que el cambio alcanza a todas las páginas que lo usan; la confirmación de eliminar lo explicita. La copia de un objeto manual empieza **sin notas**, porque las notas son de cada página.
- **Adaptación a pantallas chicas:** por debajo de 1280 px, menú lateral de iconos y panel de noticias superpuesto; por debajo de 1024 px, regiones apiladas. Prioriza que las acciones principales (*Guardar*, *Descartar*) estén siempre visibles.

## Pendiente de validar

- Nombres exactos de tipos de objeto y sus opciones reales.
- Si en el original se pueden mover, duplicar o eliminar objetos desde Modo Contenido, o solo desde Modo Template.
- Si el original pide confirmación o muestra un resumen al guardar.
- Comportamiento de widgets dentro de páginas en el producto original (otro artículo del centro de ayuda) y si sus notas se editan desde la página que los contiene.
- Campos de página (Descripción, Categorías, Título, Nombre, URL, Página padre, Estado, Tipo, etc.) para la futura pantalla de administración de páginas.

## Decisiones del sprint “Administrador de contenidos y editor de noticias” (2026-10-12)

**Confirmado:**
- La documentación pública menciona el módulo **Contenidos** y que la “lupa” de Portada abre ese módulo para elegir notas. No describe su interfaz.
- Guía de estilo §8: el editor debe separar título, volanta, copete/bajada, cuerpo y etiquetas. Las etiquetas de campo son visibles, los contadores van cerca de cada campo y los indicadores SEO son compactos, señalan el campo a corregir y no interrumpen la escritura.

**Inferido:**
- Las notas que usa Portada son las del módulo Contenidos, y Portada solo guarda la referencia y sus textos propios (Título y Copete Portada).
- El estado “pendiente” de la guía de la Home (opción *Publicada* del menú de la nota) equivale a “En revisión”.

**Propuesto (a validar):**
- **Cuatro estados editoriales**: borrador, en revisión, programada y publicada. La validación depende del estado: un borrador solo exige el título; los demás exigen bajada, cuerpo, autor, sección y texto alternativo si hay imagen. Programada exige fecha futura; publicada, fecha no futura.
- **Programada sin servidor:** la noticia cuenta como publicada cuando llega su fecha. El cálculo se hace en el navegador y se actualiza cada minuto.
- **Guardado por noticia** (no hay borrador global como en Portada), con aviso al salir y Ctrl+S.
- **Eliminar se bloquea** si la noticia está en algún bloque de la portada.
- **Desde Portada**, *Publicada* y *Editar contenido* guardan la noticia al instante y no esperan al *Guardar* de Portada.
- **Límites de longitud** (título 110/160, bajada 250/320, meta título 60/70, meta descripción 160/200, slug 90, hasta 10 etiquetas): son valores habituales en SEO, no del producto.
- **Puntaje SEO**: un punto por recomendación cumplida y medio por advertencia, sobre seis comprobaciones (título, descripción, slug, imagen, largo del cuerpo y etiquetas).
- **Imagen principal** desde la biblioteca de archivos (ADR 0016): se elige o se sube, y la nota guarda la referencia.
- **Etiquetas como texto libre** dentro de la noticia, hasta que exista el módulo Tags.
- **Cuerpo en JSON de TipTap** (ADR 0003), mostrado sin HTML crudo.
- **Ocho noticias de demostración nuevas** (nota-019 a nota-026), con estados variados para probar filtros y paginación.

## Pendiente de validar (Contenidos)

- Campos reales del editor del producto (por ejemplo, autores múltiples, categorías además de sección, notas relacionadas, campos personalizados).
- Nombres y cantidad de estados del workflow editorial, y quién puede publicar.
- Si el producto permite eliminar una nota publicada o ubicada en la portada.

## Decisiones del sprint “Editor visual de layouts editoriales” (2026-10-12)

Todo es **propuesta propia** (ver ADR 0004). La documentación pública de Thinkindot describe regiones de ancho fijo y objetos con estilos, pero no una grilla configurable dentro de un bloque.

- **Tipo de objeto “Bloque en grilla”**, siempre manual, con capacidad configurable (por defecto 8). Requiere una región de 6 columnas o más.
- **Layout por página:** dos páginas con el mismo template comparten el bloque, pero cada una tiene sus noticias y su distribución.
- **Grilla:**
  - 12 columnas en escritorio, tablet y móvil;
  - filas de alto fijo (44 px en el editor) y tarjetas de 1 a 8 filas;
  - gravedad hacia arriba: no quedan huecos verticales, pero sí puede haber huecos dentro de una fila, que se informan.
- **Plantillas con alto de 4 filas** (5 para la de ancho completo). Si faltan noticias para las posiciones, se completan con las publicadas más recientes que no estén en el bloque.
- **Variante por defecto:** las tarjetas grandes (6 columnas o más y 4 filas o más) muestran el texto sobre la imagen; las demás, la imagen arriba. La bajada se muestra desde 6 columnas.
- **Tablet y móvil:** por defecto, tablet igual que escritorio y móvil apilado. Al pasar a *Personalizado*, se parte de lo que se ve en ese momento.
- **Duplicar** repite la noticia con la misma presentación, como punto de partida para *Cambiar noticia*. Agregar desde el selector no permite repetir.
- **El arrastre de noticias en la grilla no es accesible con teclado:** la alternativa es el panel de propiedades (campos numéricos y *Antes / Después*).

## Estructura de regiones editable (2026-10-12, pedido del usuario)

- **Contradice lo confirmado:** la documentación pública dice que las regiones las define desarrollo y no se crean ni eliminan desde el panel. Se implementó porque el usuario lo pidió, y queda como **propuesta propia** (ADR 0005).
- **Las plantillas originales** (8+4, 6+3+3, 6+6, 12) se conservan como punto de partida. Se agregaron tres de varias filas:
  - cabecera + 8+4;
  - dos regiones apiladas + lateral de dos filas;
  - 4+4+4.
- **Límites:**
  - una región vacía mide al menos 2 columnas, y una con objetos, lo que necesitan sus objetos;
  - el alto máximo es de 6 filas de estructura.
- **Al eliminar una región**, sus objetos pasan automáticamente a la primera región, en orden de lectura, donde entren. No se pregunta a cuál.

## Módulo General (2026-10-12)

**Confirmado:**
- El menú del producto tiene un módulo “General” de configuración. Sus campos no están documentados públicamente.

**Propuesto (a validar):**
- **Organización y campos:** las diez secciones y sus campos los pidió el sprint. No se contrastaron con el producto.
- **Marca separada de la herramienta:** la marca del medio (variables `--site-*`) no cambia los colores del panel del CMS.
- **Paleta predeterminada** (propuesta): rojo editorial (#A3141C), texto casi negro, fondo blanco y tarjetas cálidas. La paleta oscura es equivalente.
- **Tipografía predeterminada** (propuesta): Georgia para titulares, cuerpo y bajadas; Inter, incluida en el proyecto, para navegación y metadatos.
- **Límites de imágenes subidas:** logotipos 300 KB, favicon 100 KB, Open Graph 500 KB.
- **Breakpoints:** tablet desde 600 px y escritorio desde 1024 px (los mismos que ya usaban los bloques en grilla).
- **Detección de secretos:** es heurística. Puede rechazar algún identificador público largo, que se puede acortar o registrar como pendiente de backend.

## Grillas: diseño, encabezado y sponsor (2026-10-12)

**Propuesto (a validar):**
- **Alcance:** el diseño, el encabezado y el sponsor son por página, como el layout del bloque. Otra opción sería por objeto, compartido entre las páginas del template.
- **Encabezado predeterminado:** el nombre del objeto en mayúsculas, 12 px, negrita, con línea inferior (lo que ya mostraba la vista previa).
- **Texto automático:** blanco o #111111 (negro puro si #111111 no alcanza 4,5:1).
- **Fondo propio:** con fondo propio, las tarjetas toman el color del bloque.
- **Encabezado “heredado” y “transparente”:** se ven igual mientras el encabezado está dentro del bloque. La diferencia es explícita en el dato, para el sitio público.
- **Rutas del sitio público:** las páginas van en `/<slug>` (la Home en `/`) y las secciones en `/seccion/<slug>`.
- **Medición:** evento `cms:sponsor-click` con el nombre, el id y la posición del sponsor; el servicio que lo reciba está por definir.
- **Varios sponsors:** hasta 6 por bloque. Comparten texto, ubicación y visibilidad por dispositivo; cada uno tiene logo y enlace propios. El logo es obligatorio en cada sponsor.
- **Logos:** SVG recomendado, hasta 200 KB.

## Banners (2026-10-12)

**Confirmado:**
- El menú del producto tiene un módulo “Banners”. Sus pantallas y campos no están documentados públicamente.

**Propuesto (a validar):**
- **Separación del modelo:** posición (catálogo, reutilizable), variante por dispositivo y módulo Banner (objeto de Portada con referencia, alineación y márgenes).
- **Banner por template:** el módulo Banner es un objeto del template, como el widget, así que se comparte entre las páginas que usan ese template.
- **Presets:** los 7 formatos IAB tradicionales del pedido. No son una lista exhaustiva.
- **Datos de ejemplo:** 4 posiciones ficticias (dominios .example, red de Ad Manager 1234567). No se agregan automáticamente a Portada.
- **Permisos:** al principio, un perfil simulado propio del módulo. Desde ADR 0017, el permiso `banners.codigo` de la sesión (“Ver como”).
- **Ejecución en el sitio público:** iframe sandbox para HTML y adaptador GPT en el contexto de la página. Ninguna se probó contra proveedores reales.

## Preparación multiempresa (2026-10-12)

**Confirmado:**
- **Una sola persona por navegador:** el prototipo no tiene usuarios ni servidor; localStorage es del navegador.

**Propuesto (a validar):**
- **Medio de demostración:** id `tenant-demo`. Cada documento guardado lo indica; los sobres anteriores se asignan a él al leer.
- **Datos de otro medio:** no se usan ni se borran; quedan en copia de respaldo.
- **Copias de respaldo:** una por módulo; la siguiente reemplaza a la anterior.
- **Formato de exportación:** `redaccion-cms.export` versión 1. Incluye solo los módulos guardados; los de ejemplo no van.
- **Siguiente fase:** autores, categorías y tags pasan a entidades (fase B) antes de construir la API.

## Plantillas de notas (2026-10-12)

**Confirmado en el modelo actual:**
- Las notas tienen volanta, título, bajada, autor, fechas, sección, tags, imagen con epígrafe y crédito, y cuerpo.
- No tienen video, galería, encuesta ni línea de tiempo.

**Propuesto (a validar):**
- **Módulo:** “Diseño de notas” es un módulo propio, separado de las plantillas de Portada.
- **Valores fijos del sistema** donde General no tiene el dato: interlineado del título 1,25, bajada 18 px, metadatos 12 px, 24 px entre regiones y 16 px entre elementos.
- **Letra en pantallas chicas:** una regla única. En tablet, 90 % de los tamaños mayores de 20 px; en móvil, 80 %.
- **Tamaños del lienzo:** 1200, 768 y 390 px.
- **Ajustes por nota:** solo ocultar elementos de la plantilla. Cambiar de plantilla los descarta.
- **Plantillas en uso:** una desactivada sigue aplicándose a las notas que la tienen asignada. Una eliminada deja esas notas con la predeterminada.

## Motor de selección, plantillas y bloques en notas (2026-10-12)

**Confirmado en el modelo actual:**
- Cada noticia tiene un autor, una sección, varios tags, estado, fecha de publicación y de actualización.
- No hay prioridad editorial.

**Propuesto (a validar):**
- **Modo mixto:** fijadas primero, automáticas después. Las exclusiones se aplican también a las fijadas, salvo excepción editorial explícita.
- **Modo manual:** las exclusiones no se aplican (lo elegido manda).
- **ANY/ALL:** solo en tags (autor y sección son únicos por noticia).
- **“La del contexto”:** si el contexto no tiene el dato, no hay resultados (no se amplía a todas).
- **Grillas automáticas:** cada automática ocupa 4 columnas en el primer lugar libre.
- **Configuración particular por página:** reemplaza modo, cantidad, desplazamiento y filtros del objeto, no su tipo ni su estilo.
- **Bloques en notas:** después del párrafo N de primer nivel; si la nota tiene menos párrafos, al final. Como máximo 8 por nota.
- **Insertar en el cursor:** en el cuerpo queda solo una marca con el id (`noteEmbed`); la configuración sigue en `Note.embeds`. La marca no parte párrafos: va después del párrafo del cursor, o antes si el cursor está al principio.
- **Completar con las últimas:** opcional y desactivado por defecto. Respeta las exclusiones, solo usa publicadas y no aplica al modo manual.
- **Enlaces de los bloques en el CMS:** llevan a la vista previa de la noticia (en el sitio público llevarían a su URL).

## Categorías y tags (2026-10-12)

**Pedido del usuario (especificación de categorías y tags):** entidades independientes, notas por id, migración segura sin unificaciones automáticas, sin backend.

**Propuesto (a validar):**
- **Una sola sección por nota** (`categoryId`), como el modelo anterior; las subcategorías son categorías con padre. No hay categorías secundarias.
- **Profundidad máxima de 3 niveles.**
- **Mismo nombre = misma entidad** en la migración (sin distinguir espacios de más). Nombres que solo difieren en acentos o mayúsculas se crean por separado y quedan para revisar.
- **Eliminar algo usado fuera de las notas se bloquea** (no se reasigna solo): la alternativa es desactivar.
- **Al eliminar una categoría, sus hijas pasan a su padre** (no se eliminan en cascada).
- **Un tag creado desde la nota se guarda al momento**, aunque la nota no se guarde.
- **Los filtros de autor siguen por nombre** hasta que exista la entidad Autor.

## Editor con vista previa en vivo y menú responsivo (2026-10-12)

**Pedido del usuario:** el diseño de la imagen de referencia; lo importante es el menú responsivo y la vista previa visible.

**Propuesto (a validar):**
- **Vista dividida desde 1024 px**; más angosto, pestañas Editar / Vista previa (no entra lado a lado).
- **Dispositivos de la vista previa:** 1200, 768 y 390 px, los mismos del editor de plantillas; el de escritorio se reduce para entrar.
- **Propiedades debajo de la vista previa**, en paneles desplegables que ocupan como máximo la mitad del alto. Por defecto solo *Publicación* abierta.
- **Menú:** expandido desde 1280 px salvo en el editor de noticias (que necesita el ancho); contraído (iconos) entre 768 y 1280 px; desplegable debajo de 768 px. La elección manual vale para la sesión de la pestaña.
- **La vista previa se actualiza con un mínimo diferimiento** (`useDeferredValue`) para no frenar la escritura.
- **Lo que no tiene funcionalidad no se muestra:** *Versiones* y *Galería / Video / Destacado* de la referencia quedan para cuando existan el historial y esos elementos del cuerpo.
- **Ancho ajustable:** mínimo 320 px para la vista previa y 420 px para el formulario. El ancho se guarda como preferencia de interfaz de este navegador (`redaccion-cms.ui.*` en `lib/localStore`): no es dato del medio, así que no lleva `tenantId` ni entra en el respaldo.

## Google Fonts (2026-10-13)

**Pedido del usuario:** el listado de Google Fonts en General, cargando solo las fuentes seleccionadas.

**Confirmado:** la API de Google Fonts sirve hojas `css2` por familia y pesos, y el parámetro `text` limita la descarga a esas letras.

**Propuesto (a validar):**
- **Catálogo incluido** (una foto de la API, vía `google-font-metadata`) en lugar de la API con clave, que no puede ir en el navegador. Solo familias con alfabeto latino.
- **Pesos por defecto:** normal y negrita (o los más cercanos), más el de los titulares si la familia lo tiene.
- **Respaldo por categoría:** serif → Georgia; sans y display → system-ui; manuscrita → cursive; monoespaciada → ui-monospace.
- **La muestra se descarga al elegir una familia de la lista**, no al pasar por encima, para no hacer pedidos de más.
- **Privacidad:** en el sitio público convendría servir las fuentes desde el propio dominio (pendiente de backend).

## Modo Contenido: tipografía y “Agregar notas” (2026-10-13)

**Pedido del usuario:** usar en Modo Contenido la tipografía de General, un acceso para agregar notas a las grillas con un buscador, y no tener el panel Contenidos abierto.

**Propuesto (a validar):**
- **Solo el contenido usa la tipografía del sitio** (títulos y copetes de las notas): los controles siguen con la del panel, para que la marca del medio no cambie la herramienta.
- **El diálogo queda abierto** después de agregar, para sumar varias seguidas; se cierra con *Listo*.
- **La lupa de los listados también abre el diálogo** (mismo comportamiento en todos los bloques); el panel lateral queda para arrastrar.

## Modo Contenido con el aspecto del sitio (2026-10-13)

**Pedido del usuario:** que Modo Contenido se vea igual que la vista previa.

**Propuesto (a validar):**
- **Una sola forma de dibujar los bloques** (`SiteBlocks`) para la vista previa y el editor: si cambia el diseño del sitio, cambian los dos.
- **Escritorio siempre en el editor;** la vista previa sigue mostrando tablet o móvil según el ancho.
- **Las no publicadas se muestran en el editor** con su estado (hay que poder ordenarlas), aunque el sitio no las muestre.
- **Las barras de los bloques quedan visibles** (no solo al pasar el mouse) para que se puedan usar con teclado y en pantallas táctiles; las marcas de cada nota aparecen al pasar el mouse o con el foco.
- **Se conserva la vista compacta** como opción, porque es más rápida para reordenar muchos bloques.

## Íconos de cada nota (2026-10-13)

**Pedido del usuario:** un ícono sobre cada nota para editarla o cambiarla, y también quitarla.

**Propuesto (a validar):**
- **Editar abre la edición rápida** (la misma de *Editar contenido*); el clic en la nota sigue abriendo el editor completo.
- **Cambiar conserva el lugar** (y en grillas la presentación) pero no los textos propios de portada, que eran de la nota anterior: es la misma regla que ya tenía el editor de layout.
- **Visibles al pasar el mouse o con el foco** para no tapar títulos en el aspecto del sitio; siempre visibles en pantallas táctiles.

## Promo de las notas (2026-10-13)

**Pedido del usuario:** definir al cargar la nota cómo se ve agrupada (título más llamador, otra foto u otra bajada) y poder usar video de YouTube en loop, liviano (tipo YouTube lite).

**Propuesto (a validar):**
- **La promo es de la nota** (una por nota); cada portada sigue pudiendo cambiar título y copete por bloque.
- **La volanta de la promo reemplaza a la sección** como antetítulo en los bloques; sin volanta de promo, se sigue mostrando la sección.
- **El video reemplaza a la imagen** en la promo; la imagen (de la promo, de la nota o del video) es su póster mientras no se carga.
- **En el editor de portada el video no se reproduce** (mucho peso al editar varios bloques); sí en la vista previa del sitio.
- **Componente propio en lugar de la librería lite-youtube-embed:** misma técnica, sin dependencia y con React.


## Inicio de sesión (2026-10-14, ADR 0018)

**Confirmado por el usuario:** los usuarios tienen contraseña, hay login, y el menú del usuario tiene “Mis datos” y “Cerrar sesión”. Eligió guardar las contraseñas como hash en el navegador, sabiendo que no es seguridad real y que contradice la regla anterior de no guardar secretos en `localStorage`.

**Propuesto (a validar):** primer acceso configurado por el propietario; contraseñas provisorias que se cambian al entrar; sesión de 12 horas; espera de 30 segundos tras 5 intentos; “Ver como” queda como vista previa de permisos para quien administra usuarios, en la pantalla Usuarios (no en el menú del usuario, por pedido explícito).

## Módulos reutilizables (2026-10-17, ADR 0019)

**Confirmado por el usuario:** las colocaciones se guardan en una colección aparte; en esta fase solo el tipo personalizado con noticias; permiso propio `modulos.gestionar`.

**Inferido de la especificación:** “compartido” significa que todos los lugares muestran el mismo módulo y lo que cambia en él se ve en todos; los ajustes por lugar no cambian el tipo, la presentación ni los filtros.

**Propuesto (a validar):** qué propiedades se ajustan por lugar (cantidad, columnas, título y qué se muestra); los límites de columnas por ancho de región; que eliminar un módulo colocado esté bloqueado (primero hay que quitarlo de cada lugar); “Separar” como forma de tener una variante propia en un lugar.

## Módulos en grilla (2026-10-18, ADR 0019)

**Confirmado por el usuario:** los módulos se arman con la grilla de Portada; las posiciones se llenan en orden con la selección y una puede tener una nota fija; la grilla (distribución y diseño) es del módulo y cada lugar solo ajusta título y qué se ve; incluye encabezado, sponsor y diseño.

**Propuesto (a validar):** que la cantidad de noticias sea la cantidad de posiciones; que el lugar elija el tamaño según su ancho (8 columnas o más, escritorio; 6 o 7, tablet; menos, móvil); que una posición sin noticia no se dibuje en el sitio.

## Imagen, video y HTML en los módulos (2026-10-18, ADR 0019)

**Confirmado por el usuario:** cada posición de la grilla puede ser noticia, imagen, video de YouTube o HTML; el HTML se trata como los banners de código (aislado, nunca en el panel); hay un permiso propio para el HTML. Esto modifica a sabiendas la regla de no ejecutar HTML ingresado por usuarios, con el mismo aislamiento que Banners.

**Propuesto (a validar):** texto alternativo obligatorio en las imágenes; enlaces de imagen solo a una página o una URL externa; HTML de hasta 20.000 caracteres que ocupa la celda; el video se carga recién al tocar “Reproducir”.

## Diseño de secciones (2026-10-18, ADR 0020)

**Confirmado por el usuario:** las categorías son secciones; diseñador de secciones como el de notas; la categoría elige la plantilla; una subcategoría sin plantilla hereda la de su superior o la predeterminada; Portada es la página de inicio. Las páginas de sección que ya tiene Portada **no se tocan todavía**.

**Propuesto (a validar):** los elementos de una sección (encabezado y noticias de la sección, más banners, módulos y estructura); “Ver más” en lugar de paginación numerada; que la vista previa de la sección esté en Categorías.
