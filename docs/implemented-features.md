# Funcionalidades implementadas

Actualizado: 2026-10-18, después de unificar widgets y módulos (sección 30).
- 29: diseño de secciones;
- 28: módulos reutilizables (tarjetas, grilla, imagen, video y HTML); Secciones anteriores:
- 27: usuarios, perfiles e inicio de sesión;
- 26: biblioteca de archivos;
- 25: promos de las notas;
- 24: íconos de cada nota en Modo Contenido;
- 23: Modo Contenido con el aspecto del sitio;
- 22: tipografía del sitio y “Agregar notas” en Modo Contenido;
- 21: Google Fonts;
- 20: editor con vista previa en vivo y menú responsivo;
- 19: categorías y tags como entidades;
- 18: preparación multiempresa;
- 17: diseño de notas;
- 16: bloques en el cursor, “completar con las últimas” y enlaces;
- 15: motor de selección, plantillas por tipo y bloques en notas;
- 14: módulo Banners;
- 13: diseño, encabezado y sponsors de las grillas;
- 12: módulo General;
- 11: estructura de regiones;
- 10: editor de layouts;
- 7 a 9: Contenidos.

Solo figura lo que existe, funciona y se verificó en el navegador. Todo opera sobre datos de demostración guardados en `localStorage`, a través de `PortadaRepository` y `ContenidosRepository`.

Leyenda: **[A]** verificado con prueba automatizada de punta a punta · **[R]** verificado por revisión de código o manualmente.

Las pruebas automatizadas suman **1192 comprobaciones** (1002 de punta a punta y 190 unitarias):
- 59 de Portada (sin widgets desde la sección 30);
- 67 de Contenidos e integración;
- 52 del editor de layouts;
- 23 del editor de estructura de regiones;
- 53 del módulo General;
- 80 del diseño, encabezado y sponsors de las grillas (con varios sponsors por bloque);
- 65 del módulo Banners y su integración con Portada;
- 12 de la edición de una nota con un clic desde Portada (incluidos los bloques en grilla);
- 36 del motor de selección en Portada, grillas, configuración por página y bloques dentro de las notas;
- 27 de bloques insertados en el cursor, “completar con las últimas”, enlaces de los bloques y su diseño (tipografía de títulos y separación);
- 67 del editor de plantillas de notas, su asignación a las notas y los ajustes por nota;
- 24 del respaldo de datos y la compatibilidad con datos viejos, dañados o de otro medio;
- 47 de categorías y tags (pantallas, notas, eliminar, unificar, motor de selección y migración);
- 50 del editor de noticias en vista dividida (vista previa en vivo, ancho ajustable, dispositivos, barra de propiedades a la derecha que se abre al pasar el mouse o al tocar, un panel por vez, cerrados al abrir la nota y en dos columnas) y del menú responsivo;
- 39 de las promos (editor, Portada, prioridad con Título Portada, video lite: sin cargar en el editor, al entrar en pantalla, reducir movimiento, solo el video sin textos de YouTube, tramo de 30 s que vuelve a su inicio (también en promos guardadas antes), línea de tiempo para elegir el tramo, sin íconos del reproductor, datos alterados);
- 18 de los íconos de cada nota (editar, cambiar, quitar; listados, grillas, automáticas, teclado, táctil, vista compacta);
- 20 de Modo Contenido con el aspecto del sitio (comparado con la vista previa, marcas del editor, menú, arrastre en filas, cabecera inerte, vista compacta);
- 21 de Modo Contenido: panel cerrado, diálogo *Agregar notas* y tipografía del sitio;
- 25 del catálogo de Google Fonts (lista, muestra, carga solo de lo elegido, sin conexión, datos alterados);
- 32 de la biblioteca de archivos (subir, validar, duplicados, datos, búsqueda, uso en notas, promos con clip propio y General, usos, eliminar, datos alterados);
- 72 de usuarios, perfiles e inicio de sesión (login, primer acceso, contraseña provisoria, Mis datos, cerrar sesión, intentos fallidos; equipo, altas y validaciones, “Ver como”, menú y pantallas según el perfil, notas en solo lectura, secciones asignadas, “Mis notas”, matriz de permisos, reglas del propietario, eliminar reasignando notas, autores = usuarios y migración de los autores de texto con unificación);
- 81 de los módulos reutilizables (23 de las posiciones con imagen, video y HTML: HTML nunca ejecutado en el panel, prueba aislada en sandbox, permiso de código, enlaces y videos validados, usos en Archivos; 21 de la grilla: editor, plantillas, cantidad = posiciones, nota fija, tamaños, encabezado y diseño, Portada en región ancha y angosta, ajustes por lugar, notas y datos alterados; generador, vista previa con noticias reales, Portada y diseño de notas, herencia y ajustes por lugar, mover y duplicar conservando ajustes, separar, desactivar, eliminar protegido, aviso al salir sin guardar, persistencia y datos alterados);
- 23 del diseño de secciones (listado, editor y catálogo, sección de ejemplo, plantilla nueva, elegir y heredar en Categorías, vista previa, “Ver más”, móvil, desactivar, notas sin plantillas de sección y datos anteriores);
- 9 de la conversión de widgets en módulos (Portada v6 guardada → v7, módulo en grilla con su nota fija, ancla en la Home, informe, copia exacta, sin repetir al recargar);
- 190 pruebas unitarias dentro del repositorio (`npm test`): 32 del motor de selección, 4 de las marcas en el cuerpo, 23 de las plantillas de notas, 18 del almacenamiento y el respaldo, 11 de categorías y tags, 9 de Google Fonts, 3 de cambiar una nota en Portada, 17 de las promos, 10 de la biblioteca de archivos, 15 de usuarios y perfiles, 6 del inicio de sesión, 27 de los módulos reutilizables, 10 del diseño de secciones y 5 de la conversión de widgets en módulos.

Pasan todas en desarrollo **y** en el build de producción, sin errores en consola.

Lo que es **solo visual o simulado** (sesión y permisos, módulos “pronto”, notas de demostración, vista previa) está en `audit-report.md` §5.

## 1. Modelo de portada (tipos en `src/features/portada/types.ts`)

| Concepto | Tipo | Relación | Dónde vive |
|---|---|---|---|
| Página | `PortalPage` (`kind: 'page'`) | → 1 `Template` (`templateId`); notas asignadas en `assignments` | `data.pages` |
| Módulo reutilizable | Objeto `type: 'modulo'` (`module.moduleId`) | Ancla de un módulo de `/modulos`. Reemplaza a los widgets desde el esquema 7 (ADR 0021) | `data.objects` |
| Contenedor | `Page = PortalPage` | Hasta el esquema 6 era una unión con `WidgetPage`; los widgets guardados se convierten en módulos | — |
| Template | `Template` | → 1 `Plantilla`; `regions: { regionId: objectId[] }` en orden | `data.templates` |
| Región | `RegionLayout` | Del template: columna, fila, ancho (1–12) y alto (filas) en una grilla de 12 columnas. Las plantillas son puntos de partida (ADR 0005) | `template.regionLayout` |
| Objeto editorial | `PortadaObject` | Pertenece a un template (por estar en sus regiones) | `data.objects` |
| Noticia | `Noticia` (`Note`, en `features/contenidos/types.ts`) | Referenciada por id desde `PortadaItem` | **Repositorio de Contenidos** (desde el esquema 3 de Portada; ver ADR 0003). Portada la ve en `data.notes`, solo para lectura. |
| Ubicación en portada | `PortadaItem` | `noteId` + Título/Copete Portada y opciones de ocultar. En bloques en grilla, además, `id` y `layout` (celdas y presentación) | `page.assignments[objectId]` |
| Layout de un bloque en grilla | `BlockLayoutConfig` | Plantilla, plantilla inicial y modo de tablet y móvil | `page.blockLayouts[objectId]` |

**La definición del template nunca contiene noticias:** las asignaciones están en la página o el widget. Dos páginas con el mismo template comparten estructura y tienen notas propias. [A]

## 2. Modo Contenido

| # | Requisito | Estado | Cómo |
|---|---|---|---|
| 1 | Selector de página | ✅ [A] | Home, 5 secciones y widgets (agrupados); marca “sin guardar” en las páginas con cambios. |
| 2 | Regiones disponibles | ✅ [A] | Según la plantilla del template (8+4, 6+3+3, 6+6 o 12). |
| 3 | Objetos de cada región | ✅ [A] | Con tipo, fuente, ocupación y estado; los widgets se muestran en vista compacta. |
| 4 | Selector de noticias con búsqueda y filtros | ✅ [A] | Título/copete, sección, autor, rango de fechas (y estado). |
| 5 | Agregar y quitar noticias | ✅ [A] | Arrastrando o con “+”; *Quitar de la columna*; quitar varias desde *Editar columna*. |
| 6 | Reordenar noticias con drag and drop | ✅ [A] | Dentro de un objeto y entre objetos (nativo HTML5). |
| 7 | Reordenar objetos y moverlos entre regiones compatibles | ✅ [A] | Arrastrando o con *Subir*, *Bajar* y *Mover a región…*; las regiones incompatibles se rechazan con aviso. |
| 8 | Título y copete de portada | ✅ [A] | *Editar en página*: la noticia original no cambia. |
| 9 | Duplicar y eliminar objetos | ✅ [A] | Menú del objeto. Eliminar pide confirmación e indica cuántas notas se pierden y qué páginas usan el template. |
| 10 | Vista previa | ✅ [A] | Simulación del sitio con el borrador, widgets incluidos y solo notas publicadas. |
| 11 | Cambios pendientes y confirmación al guardar | ✅ [A] | Contador en la barra, marca por página y template, y diálogo “Guardar cambios” con el resumen (páginas, templates y objetos; las noticias se guardan en Contenidos). |

## 3. Modo Template

| Requisito | Estado | Cómo |
|---|---|---|
| Listado y selección de templates | ✅ [A] | Lista con cantidad de usos y marca de cambios; *Nuevo*, *Duplicar* y *Eliminar* (bloqueado si está en uso). |
| Visualización de regiones | ✅ [A] | Cada región es una grilla Gridstack de una columna. |
| Crear y editar objetos | ✅ [A] | Desde el Administrador de objetos (arrastrando) o *Agregar objeto*; edición en el editor de objeto. |
| Orden y disposición | ✅ [A] | Arrastrar dentro y entre regiones; menú *Subir*, *Bajar* y *Mover a región…*. |
| Propiedades del template | ✅ [A] | *Descripción* (obligatoria) y *Plantilla* (con confirmación si se reubican objetos). |
| Validación de consistencia | ✅ [A] | Tipos incompatibles rechazados por Gridstack **y** por el reducer; descripción obligatoria; widgets sin asignar o con inclusión circular bloqueados; cantidad no menor a las notas asignadas. |

## 4. Editor de objetos

Nombre, tipo, fuente manual o automática, cantidad máxima (1–20), orden, desplazamiento, sección, estilo visual y opciones de copete, imagen, autor y fecha. [A]

**Selección de noticias:** usa el motor de la sección 15: manual, automática o mixta; filtros de inclusión y exclusión por autor, sección y tags; orden; cantidad y desplazamiento. Los objetos anteriores (sección fija o “la de la página”, más recientes o más antiguas) se convierten solos. [A]

## 5. Persistencia local

- Lo guardado incluye páginas, widgets, templates, regiones, objetos, noticias asignadas (por id), orden, propiedades y Título/Copete Portada. Todo pasa por `PortadaRepository`, que es asíncrona y se puede reemplazar por una API. Las noticias se guardan aparte, en `ContenidosRepository`. [A]
- Se conserva al recargar [A].
- Migración automática desde los formatos anteriores (v1 → v2 → v3). En v3 las noticias pasan al módulo Contenidos. [A]
- *Restaurar datos de ejemplo* con confirmación. [A]
- Si los datos guardados están dañados o el almacenamiento está lleno, se avisa y se puede reintentar. [A]

## 6. Calidad y experiencia de uso

- **Sin pérdida de cambios:**
  - el borrador se conserva al cambiar de página, de modo o de módulo [A];
  - el navegador avisa al recargar o cerrar con cambios [A];
  - *Descartar* pide confirmación [A].
- **Componentes reutilizados:** `useContextMenu` en los cuatro menús, `PendingDot`, `Notice`, `Modal`, `Field`; utilidades `lib/ids.ts` y `lib/slug.ts`; selector `getRegion`. [R]
- **Estados vacíos y errores:** regiones vacías, objetos sin notas, búsqueda sin resultados, widget sin asignar, error de guardado, datos dañados. [A]
- **Drag and drop con React:**
  - En Modo Contenido usa estado de React y payload síncrono.
  - En Modo Template, Gridstack queda subordinado al estado: después de cada arrastre se sincroniza y se vuelve a montar desde el reducer. [A]
- **Pantallas más chicas:**
  - desde 1280 px, menú lateral completo y panel de noticias fijo;
  - por debajo, menú de iconos y panel de noticias superpuesto (cerrado al inicio);
  - por debajo de 1024 px, las regiones se apilan;
  - sin desplazamiento horizontal y con *Guardar* visible a 768, 1024 y 1440 px. [A]

## 7. Administrador de contenidos (`/contenidos`)

| Requisito | Estado | Cómo |
|---|---|---|
| Listado en una tabla | ✅ [A] | Columnas: miniatura, volanta, título y slug; sección; autor; estado; fecha de publicación; última actualización; ubicación en portada; acciones. |
| Búsqueda por título | ✅ [A] | Sin distinguir mayúsculas ni acentos. |
| Filtros | ✅ [A] | Sección, autor (por id; “Mis notas” para la sesión) y rango de fechas de publicación. El estado se elige con pestañas que muestran cuántas noticias hay en cada uno, con los demás filtros aplicados. *Limpiar filtros*. |
| Paginación | ✅ [A] | 10, 25 o 50 filas por página, con “Mostrando X–Y de Z”, anterior/siguiente y números de página (con “…” cuando hay muchas). |
| Orden | ✅ [A] | Por título, fecha de publicación o actualización (encabezados con `aria-sort`). |
| Filtros en la URL | ✅ [A] | Sobreviven a recargar y a ir y volver del editor. |
| Crear | ✅ [A] | *Nueva noticia* abre el editor. La noticia existe recién cuando se guarda. |
| Editar | ✅ [A] | Título de la fila o menú ⋯ → *Editar*. |
| Duplicar | ✅ [A] | Crea una copia en **borrador** con “(copia)” en el título y un slug propio. |
| Eliminar | ✅ [A] | Con confirmación. **Se bloquea si la noticia está ubicada en la portada**: primero hay que quitarla de los bloques. |
| Estados | ✅ [A] | Borrador, En revisión, Programada y Publicada, con chips de texto y color. Una noticia programada cuya fecha ya pasó se muestra como Publicada (se recalcula cada minuto). |
| Persistencia local | ✅ [A] | `ContenidosRepository` en `localStorage`. Avisa si el almacenamiento está lleno y permite reintentar. |
| Estados vacíos | ✅ [A] | Sin noticias o sin resultados, con un botón para quitar la búsqueda y los filtros. |
| Restaurar noticias de ejemplo | ✅ [R] | Menú ⋮, con confirmación. No toca Portada. |
| Pantallas chicas | ✅ [A] | La tabla se desplaza dentro de su recuadro, sin desbordar la página. Por debajo de 1024 px, la ubicación en portada pasa debajo del título. |

## 8. Editor de noticias (`/contenidos/nueva` y `/contenidos/:id`)

| Requisito | Estado | Cómo |
|---|---|---|
| Título | ✅ [A] | Obligatorio siempre. Contador (recomendado 110, máximo 160). Al crear, el cursor arranca aquí. |
| Bajada o resumen | ✅ [A] | Obligatoria fuera de borrador. Contador (recomendado 250, máximo 320). |
| Volanta | ✅ [A] | Opcional (guía §8). Máximo 60. |
| Cuerpo con TipTap | ✅ [A] | Párrafo, subtítulos H2/H3, negrita, cursiva, subrayado, tachado, enlaces (agrega `https://` y rechaza `javascript:`), listas, cita, separador, deshacer y rehacer. Cuenta palabras y minutos de lectura. Se guarda como JSON. |
| Autor y sección | ✅ [A] | Autor: un usuario (ADR 0017); una nota nueva la firma la sesión, y sin permiso de editar notas de otros no se puede cambiar. Obligatorio fuera de borrador. Sección entre las de la taxonomía (o las asignadas a la persona). |
| Etiquetas | ✅ [A] | Chips: Enter o coma para agregar, sin duplicados, reutilizan la forma de una etiqueta existente, sugerencias. Hasta 10. |
| Imagen principal | ✅ [A] | Desde una galería de demostración o subida desde el equipo: se reduce a JPEG de 1200 px como máximo y se guarda en el navegador. Texto alternativo obligatorio fuera de borrador. Crédito opcional. *Quitar*. |
| Fecha de publicación | ✅ [A] | Fecha y hora local, botón *Ahora*. Programada exige fecha futura; Publicada, fecha no futura. |
| Slug | ✅ [A] | Se genera del título mientras no se edita a mano. Valida formato y que no se repita. Botón para regenerarlo. |
| Metadatos SEO | ✅ [A] | Meta título y meta descripción con contador (si están vacíos se usan título y bajada) y vista previa en buscadores. Puntaje y recomendaciones por campo (guía §8): cada aviso lleva al campo. |
| Guardado de borradores | ✅ [A] | El estado *Borrador* solo exige el título. Si falta algo para el estado elegido, el resumen de errores ofrece *Guardar como borrador*. |
| Validación de campos | ✅ [A] | Depende del estado. Muestra un resumen con enlaces a cada campo, el error junto al campo (`aria-invalid`) y lleva el foco al primero. No guarda si hay errores. |
| Vista previa | ✅ [A] | Pestaña *Vista previa* con lo que está en el formulario, incluidos los cambios sin guardar. Desde el listado: `/contenidos/:id/vista-previa`, con la versión guardada. Avisa si la noticia no se ve en el sitio. |
| Cambios sin guardar | ✅ [A] | Indicador en la barra. Pide confirmación al salir por la aplicación y el navegador avisa al recargar o cerrar. Ctrl+S guarda. |
| Etiqueta del botón principal | ✅ [R] | Cambia según la acción: *Guardar borrador*, *Enviar a revisión*, *Programar*, *Publicar* o *Guardar cambios*. |
| En portada | ✅ [A] | Bloques de páginas y widgets donde está la noticia, con su Título Portada y un enlace a cada página. |
| Pantallas chicas | ✅ [A] | Por debajo de 1024 px, las propiedades se apilan debajo del contenido. *Guardar* siempre visible. |

## 9. Integración con Portada

| Requisito | Estado | Cómo |
|---|---|---|
| Las noticias nuevas o editadas aparecen en el selector de Portada | ✅ [A] | Portada lee las noticias de Contenidos en memoria (`syncNotes`), sin recargar. |
| Cambiar el título original conserva los títulos de portada | ✅ [A] | El título original es de la noticia y el Título/Copete Portada es de la ubicación (`PortadaItem`). Verificado: donde hay Título Portada se conserva; donde no, se ve el título nuevo. |
| Editar una noticia no ensucia el borrador de Portada | ✅ [A] | Las noticias no son parte de lo que guarda Portada. |
| Fuente automática y vista previa | ✅ [A] | Solo noticias visibles: publicadas, o programadas cuya fecha ya llegó. |
| Migración de datos guardados | ✅ [A] | Las noticias de un documento de Portada v1/v2 se importan a Contenidos (*pendiente* pasa a *en revisión*) y Portada pasa a v3 sin noticias. |

## 10. Editor de layouts en grilla (`/portada/layout?pagina=…&bloque=…`)

Objeto nuevo **“Bloque en grilla”**: las noticias se distribuyen en 12 columnas. Se edita por página con **Editar layout** en Modo Contenido. Decisiones en ADR 0004.

### Criterios de aceptación

| # | Criterio | Estado | Cómo |
|---|---|---|---|
| 1 | Seleccionar una plantilla de distribución | ✅ [A] | 12 · 6+6 · 4+4+4 · 3+3+3+3 · 6+3+3 · 6+2+2+2. Si faltan noticias para las posiciones, se completan con publicadas recientes (con aviso). Si sobran, la plantilla se repite en filas nuevas. |
| 2 | Cambiar el ancho arrastrando el borde | ✅ [A] | Asas a izquierda y derecha (y abajo para el alto) siempre visibles, con Gridstack. |
| 3 | Columnas enteras | ✅ [A] | Gridstack ajusta a la grilla. El reducer rechaza valores no enteros. |
| 4 | Nunca más de 12 columnas por fila | ✅ [A] | Sin solapamientos ni celdas fuera de la grilla: lo controlan Gridstack, `resolveCollisions` y la validación del reducer. Muestra el uso de columnas por fila y los huecos. |
| 5 | Agregar y quitar noticias | ✅ [A] | *Agregar noticia* con el selector de contenidos existente (en el primer lugar libre, sin repetir), arrastre desde el panel de Modo Contenido y *Quitar del bloque*. |
| 6 | Reorganizar y cambiar el orden | ✅ [A] | Arrastrando la tarjeta o con *Antes / Después*, que intercambian posiciones. El orden guardado es el de lectura. |
| 7 | Modificar y guardar | ✅ [A] | Con el *Guardar* de Portada (resumen de cambios). *Deshacer cambios del bloque* vuelve a lo guardado y *Restaurar layout inicial* vuelve a la plantilla inicial. |
| 8 | Se restaura al recargar | ✅ [A] | Celdas, orden y presentación idénticos después de recargar. |
| 9 | Escritorio, tablet y móvil por separado | ✅ [A] | Pestañas por tamaño. En tablet y móvil hay tres modos: *igual que escritorio*, *apilado* o *personalizado*. Si la configuración de móvil es inválida, se muestra apilada con aviso y escritorio no cambia. |
| 10 | El editor de portada existente sigue funcionando | ✅ [A] | Las 132 comprobaciones anteriores siguen pasando. |

### Configuración de cada noticia

- **Tamaño y posición** (del tamaño elegido): ancho 1–12, alto 1–8 filas, columna inicial y fila.
- **Presentación** (todos los tamaños):
  - variante (*imagen arriba*, *texto sobre la imagen*, *imagen a la izquierda*, *solo texto*);
  - proporción de la imagen (*libre*, 16:9, 4:3, 1:1);
  - visibilidad de imagen, título, bajada y sección. El título o la imagen quedan siempre visibles.
- **Acciones:** *Cambiar noticia* (conserva la presentación), *Duplicar* (misma presentación y misma noticia, para cambiarla después) y *Quitar del bloque*.
- **La noticia original no se modifica.** Verificado: el almacenamiento de Contenidos no cambia. [A]

### Otros

- **Guías de las 12 columnas** numeradas e indicador “6/12 · col 1–6” en cada tarjeta, que se actualiza mientras se redimensiona. [A]
- **Lienzo por tamaño:** escritorio a todo el ancho, tablet a 720 px y móvil a 380 px. Los modos que no son personalizados se muestran en solo lectura. [A]
- **Modo Contenido:** vista compacta del layout de escritorio, enlace *Editar layout* y soltar notas del panel. [A]
- **Editor de objeto:** el tipo *Bloque en grilla* solo pide la capacidad, porque siempre es manual. Convertir un objeto existente da posiciones a sus notas. [A]
- **Vista previa:** grilla CSS con media queries (escritorio desde 1024 px, tablet desde 600 px, móvil por debajo). [A]
- **Migración v3 → v4** con el bloque de ejemplo en la Home. [A]
- **Pantallas medianas:** por debajo de 1024 px, el panel de propiedades pasa debajo de la grilla. [A]

## 11. Estructura de regiones editable (Modo Template → “Editar estructura de regiones”)

| Requisito | Estado | Cómo |
|---|---|---|
| Ajustar las regiones como la grilla | ✅ [A] | Grilla Gridstack de 12 columnas, la misma que el editor de layout: guías de columnas e indicador de ancho, columnas y alto. |
| Cambiar el ancho | ✅ [A] | Arrastrando los costados, o desde el panel. En columnas enteras. |
| Cambiar el alto | ✅ [A] | Arrastrando el borde inferior o la esquina, o desde el panel (1–6 filas de la estructura). Permite laterales que ocupan dos filas. |
| Mover regiones | ✅ [A] | Arrastrando, o con columna y fila desde el panel. Sin superposiciones (las demás se reacomodan). |
| Agregar, renombrar y eliminar regiones | ✅ [A] | Al eliminar, con confirmación: sus objetos pasan a la primera región donde entren. Siempre queda al menos una. |
| Respetar los objetos | ✅ [A] | Una región no se puede achicar por debajo de lo que necesitan sus objetos (por ejemplo, un carrusel necesita 6 columnas): Gridstack lo impide y el panel avisa. |
| Plantillas | ✅ [A] | Las cuatro originales y tres nuevas de varias filas, como punto de partida. Con confirmación si se pierden regiones con objetos. |
| Deshacer y guardar | ✅ [A] | *Deshacer cambios* vuelve a lo guardado, incluida la ubicación de los objetos. Se guarda con *Guardar* de Portada y se restaura al recargar. |
| Se ve en todos lados | ✅ [A] | Modo Contenido, Modo Template, vista previa y widgets incrustados. Por debajo de 1024 px, las regiones se apilan. |
| Templates compartidos | ✅ [A] | El editor avisa a qué páginas afecta el cambio. |
| Migración v4 → v5 | ✅ [A] | Cada template recibe la estructura de su plantilla. |

## 12. Módulo General: configuración global del sitio (`/general/<sección>`)

Valores **por defecto** del sitio público. Los templates, los objetos y las notas pueden definir los suyos y prevalecen (ADR 0006).

### Criterios de aceptación

| Criterio | Estado | Cómo |
|---|---|---|
| Entrar desde el menú lateral | ✅ [A] | *Administración → General*; abre *Identidad del sitio*. |
| Navegar por todas las secciones | ✅ [A] | 10 secciones con navegación secundaria (se marcan las que tienen errores) y ruta de navegación. |
| Cambiar colores con previsualización | ✅ [A] | Selector de color + HEX editable (normaliza `abc` → `#aabbcc`), paleta clara y oscura, contraste AA y vista previa al instante (borrador). |
| Cambiar tipografías y anchos | ✅ [A] | Previsualización de títulos, párrafos, navegación, bajadas y metadatos; diagrama del contenedor. |
| Información del sitio y redes | ✅ [A] | Con validación y campos opcionales vacíos. |
| Guardar, cancelar y restaurar predeterminados | ✅ [A] | Con confirmación al cancelar, al restaurar y al salir con cambios. Ctrl+S guarda. |
| Persistencia al recargar | ✅ [A] | `SettingsRepository` (localStorage), con normalización de datos antiguos. |
| No rompe las pantallas existentes | ✅ [A] | Las 207 comprobaciones anteriores siguen pasando. |
| Las notas conservan metadatos propios | ✅ [A] | El meta título de la nota prevalece sobre la plantilla global. Verificado en el editor y en lo guardado. |
| No se guardan secretos | ✅ [A] | Los valores con forma de credencial bloquean el guardado; se verifica que no estén en localStorage. |
| Compila sin errores | ✅ | `npm run build` y `npm run lint` sin errores ni avisos. |

### Campos implementados

| Sección | Campos |
|---|---|
| **Identidad del sitio** | Nombre (obligatorio, 80), nombre corto (obligatorio, 24), descripción (300), logotipo principal, logotipo para fondos oscuros, favicon (archivo PNG/JPG/WebP/SVG/ICO según el caso, con tamaño máximo, o URL https; con previsualización), idioma, zona horaria (IANA, con la hora actual). |
| **Colores y tema** | Tema para el lector (claro, oscuro, según el dispositivo). Dos paletas (clara y oscura) con 12 colores cada una: primario, secundario, acento, fondo, tarjetas, texto principal y secundario, enlaces, bordes, éxito, advertencia y error. *Paleta predeterminada* y contraste WCAG. |
| **Tipografías** | Familia para titulares, cuerpo, navegación, bajadas y metadatos. Tamaño base (12–24 px), interlineado (1,1–2,2), peso de titulares (300–900) y escala (1,05–1,8). Fuentes externas: familia, hoja de estilos https, respaldo y *Cargar*. |
| **Layout y responsive** | Contenedor (768–2400 px), cuerpo de las notas (480–1200, no mayor que el contenedor), márgenes laterales, separación entre columnas, espacio entre módulos, breakpoints de tablet y escritorio (escritorio mayor que tablet), barra lateral de las notas. |
| **Cabecera y navegación** | Mostrar el logotipo, mostrar la navegación, cabecera fija, altura (40–160 px), colores de fondo, de la navegación y de su texto, menú (hasta 12 elementos, reordenables). |
| **Pie de página** | Copyright con `{año}` y `{medio}`, información institucional, mostrar redes, hasta 4 columnas de enlaces, enlaces legales y de contacto. |
| **Información general** | Nombre legal, nombre público (obligatorio), descripción, dirección, correo, teléfono, URL del sitio, de privacidad y de términos (opcionales, validados si se completan). |
| **Redes sociales** | Facebook, Instagram, YouTube, TikTok, X, LinkedIn y WhatsApp, más otras redes con nombre propio. URL https, visibilidad y orden. Las vacías no se muestran. |
| **SEO y compartición** | Nombre predeterminado, descripción, imagen Open Graph, nombre para compartir, idioma, URL canónica base y plantilla de título (`%s` obligatorio, `%sitio`). Ejemplo con una nota real que indica qué valor es propio y cuál global. |
| **Integraciones** | Google Analytics 4 (`G-…`), Tag Manager (`GTM-…`), otros servicios analíticos e integraciones externas (nombre + identificador público). |

### Aplicación global

- **Variables:** `--site-*` en la raíz del documento, con utilidades Tailwind `*-site-*`.
- **Vista previa de Portada:**
  - cabecera (logotipo o marca, menú, cabecera fija), pie y redes de General;
  - ancho del contenedor, márgenes y separaciones;
  - colores y fuentes;
  - layout de escritorio, tablet o móvil según los breakpoints configurados (apila las regiones fuera de escritorio).
- **Vista previa de las notas:** cabecera del sitio, ancho del cuerpo, fuentes, tamaño base, interlineado, escala de titulares y colores.
- **Editor de notas (SEO):** el snippet usa la URL canónica base, la plantilla de título y la descripción por defecto cuando la nota no tiene las suyas.

## 13. Grillas: diseño, encabezado y sponsor (PRT-007, pestañas del panel)

Cada bloque en grilla tiene, en cada página, su propia configuración visual, un encabezado y un grupo de hasta 6 sponsors (ADR 0007). Se editan en el panel del editor de layout, en las pestañas **Contenido**, **Encabezado**, **Sponsor**, **Diseño** y **Responsive**.

### Criterios de aceptación

| Criterio | Estado | Cómo |
|---|---|---|
| 1. Cambiar el fondo y que el texto se adapte | ✅ [A] | Fondo oscuro → blanco; claro → #111111; gris medio → negro (4,68:1 frente a 4,48:1 del blanco). Al cambiar el fondo se recalcula en el acto. |
| 2. Forzar texto claro u oscuro, o un color manual | ✅ [A] | El modo manual se respeta aunque cambie el fondo, hasta volver a automático. |
| 3. Título o logo con enlace independiente | ✅ [A] | Página o sección elegidas de una lista, o URL externa con pestaña nueva. El enlace se aplica al título, al logo o a ambos (un solo enlace). |
| 4. Sponsor con imagen, enlace y posición | ✅ [A] | Derecha, izquierda, fila inferior u oculto, con visibilidad por dispositivo. |
| 5. Modificar o quitar el sponsor sin alterar noticias | ✅ [A] | Celdas de Gridstack idénticas antes y después. |
| 6. Cambios en la vista previa | ✅ [A] | En vivo en el editor; también en la vista previa de Portada y en Modo Contenido. |
| 7. Persistencia al recargar | ✅ [A] | `Page.blockDesigns`, guardado con Portada. |
| 8. Las grillas existentes siguen funcionando | ✅ [A] | Sin diseño guardado: el encabezado predeterminado es el título que ya tenían. Los datos alterados se normalizan. |
| 9. Gridstack mantiene distribución y comportamiento | ✅ [A] | Se comparan las celdas en cinco momentos; las 52 pruebas del editor de layout siguen pasando. |
| 10. Utilizable en escritorio y móvil | ✅ [A] | Pestañas desplazables, panel debajo de la grilla y sin desborde horizontal a 390 px. |
| 11. Validación de enlaces y archivos | ✅ [A] | Ver más abajo. |
| 12. Sin regresiones | ✅ [A] | Las 260 comprobaciones anteriores pasan en desarrollo y en producción. |

### Campos implementados

| Pestaña | Campos |
|---|---|
| **Diseño** | Color de fondo propio (o transparente: tema del sitio). Color del texto: automático, claro, oscuro o manual. Color de los enlaces: igual al texto o manual. Contraste calculado del texto, del secundario y de los enlaces, con aviso si no llega a 4,5:1. Borde y su color, radio de las esquinas (0–32), espaciado interno (0–48), espacio arriba y abajo (0–96). *Restablecer diseño*. |
| **Encabezado** | Tipo: solo título, solo logo, título y logo, o ninguno. **Título:** texto (vacío = nombre del objeto), visible, tamaño (12–26 px), peso (400–900), mayúsculas, alineación, color automático o manual. **Logo:** archivo (SVG recomendado; también PNG, WebP o JPG, hasta 200 KB) o URL https, vista previa, reemplazar o quitar, texto alternativo obligatorio, ancho y alto máximos con proporción conservada, orden respecto del título. **Enlace:** sin enlace, página, sección o URL externa; pestaña nueva; a qué se aplica; vista previa del destino. **Presentación:** alineación vertical, distribución (juntos o en los extremos), altura mínima, relleno, separación, línea separadora, fondo (heredado, transparente o personalizado). |
| **Sponsor** | **Grupo:** activar, texto común (“Patrocinado por”, se muestra una vez), posición, alineación en su fila, visibilidad en escritorio, tablet y móvil, *Quitar todos los sponsors* (con confirmación). **Cada sponsor (hasta 6):** mostrar u ocultar sin borrar, nombre interno (obligatorio), logo (obligatorio) con texto alternativo y tamaños máximos, enlace propio (externo o interno, pestaña nueva, vista previa del destino), *Antes* / *Después* para ordenar, *Quitar* (con confirmación). Cada sponsor es una tarjeta plegable con miniatura, nombre y marcas de “oculto” y de errores. |
| **Responsive** | Ver en escritorio, tablet o móvil; distribución de las noticias en tablet y en móvil; apilar título y logo en móvil. |

En el pie del panel hay un indicador de estado (sin cambios, cambios sin guardar o datos para revisar), *Descartar* (con confirmación) y *Guardar* (abre el diálogo de guardado de Portada).

### Validaciones

- **Enlaces:** solo http y https. `javascript:` y otros esquemas se rechazan con un mensaje. Un destino interno tiene que existir. Un enlace inválido no se dibuja y bloquea el guardado.
- **Archivos:** se verifica la firma real del archivo, no solo la extensión, y el tamaño. Se rechazan los SVG con scripts, atributos de evento, `foreignObject`, animaciones, recursos externos o entidades. Las URL de imagen tienen que ser https, y se avisa si no cargan.
- **Datos guardados alterados:** los colores inválidos se ignoran, los números se acotan y las imágenes o enlaces peligrosos se descartan.

## 14. Módulo Banners (`/banners`) y módulo Banner en Portada

Posiciones publicitarias reutilizables y un objeto **Banner** que las coloca en las regiones (ADR 0008).

### Criterios de aceptación

| Criterio | Estado | Cómo |
|---|---|---|
| 1. Crear, editar, duplicar y desactivar posiciones | ✅ [A] | Catálogo con búsqueda, filtros por tipo y estado, uso por página, activar/desactivar, duplicar (la copia queda desactivada) y eliminar con confirmación. |
| 2. Insertar un módulo Banner en las regiones | ✅ [A] | Desde el Administrador de objetos de Modo Template. Los demás módulos conservan su orden. |
| 3. Imagen con enlace o código publicitario | ✅ [A] | Por variante. El código puede ser HTML/JavaScript o Google Ad Manager (ruta de la unidad, sin snippet). |
| 4. Tamaños habituales o personalizados | ✅ [A] | 7 presets IAB, tamaños personalizados, varios tamaños por variante, flexible, espacio reservado y ancho máximo. |
| 5. Variantes de escritorio, tablet y móvil | ✅ [A] | Cada una es propia, hereda de escritorio u oculta. Se elige una sola según los breakpoints de General. |
| 6. La vista previa no ejecuta código | ✅ [A] | Marcador con el espacio reservado. Verificado: ni el script ni el título de la página cambian. |
| 7. Espacio reservado contra saltos de diseño | ✅ [A] | Ancho y proporción fijos antes de cargar (o alto mínimo en los flexibles). |
| 8. La creatividad conserva sus proporciones | ✅ [A] | En regiones angostas el espacio se achica sin deformarse; la imagen usa `object-fit: contain`. |
| 9. Persistencia al recargar | ✅ [A] | Repositorio de Banners y documento de Portada. |
| 10. Grillas y demás módulos siguen funcionando | ✅ [A] | Las 340 comprobaciones anteriores pasan. |
| 11. Un error de carga no rompe el editor | ✅ [A] | Imagen que no carga: aviso en su lugar. Error de dibujo: `BannerBoundary`. |
| 12. Preparado para Google Ad Manager u otro proveedor | ✅ [R] | Adaptadores `html` (iframe sandbox) y `gpt`, cargador de scripts único e id de contenedor sin colisiones. Sin sitio público todavía, no se ejecutan. |

### Campos implementados

| Pantalla | Campos |
|---|---|
| **Catálogo** (BNR-001) | Búsqueda por nombre, identificador o campaña; filtros por tipo y estado; columnas posición e identificador, tipo, formato principal, uso (páginas), estado (interruptor), fecha de modificación; acciones editar, duplicar y eliminar; *Restaurar ejemplos*. El permiso de código sale de la sesión (“Ver como”, ADR 0017). |
| **Editor de la posición** (BNR-002) | **Datos generales:** nombre, identificador único, campaña, alineación predeterminada, notas internas, activa. **Por dispositivo:** modo (propia, igual que escritorio, no mostrar), tipo de contenido, tamaños (presets, personalizados, principal, flexible), espacio reservado, ancho máximo. **Imagen:** archivo (PNG, JPG, WebP, GIF o SVG sin scripts, hasta 500 KB) o URL https, texto alternativo, URL de destino, pestaña nueva. **Código:** proveedor (HTML/JavaScript o Google Ad Manager), snippet o ruta de la unidad, resumen de lo que carga, “qué se guarda y qué se ejecuta”. **Vista previa** por dispositivo con nombre, tipo, dimensiones, dispositivo y alineación. **Prueba aislada** opcional. *Guardar* y *Cancelar*, con aviso al salir. |
| **Módulo Banner** (editor de objeto) | Posición, alineación (la de la posición o propia), margen superior e inferior (0–96 px), mostrar u ocultar sin perder la configuración, enlace a la posición. |

### Seguridad del código

- El panel nunca ejecuta snippets: no hay `eval`, `dangerouslySetInnerHTML` ni scripts insertados.
- La prueba aislada usa un iframe `sandbox="allow-scripts"` sin `allow-same-origin`: el código no puede ver la página del CMS. Se verificó que no cambia el título ni las variables de la página.
- Se rechazan snippets con credenciales aparentes.
- Los permisos son simulados: el control real necesita backend.

## 53. Métricas propias sin cookies

- **Visitas:** el sitio cuenta cada página vista (al entrar y al navegar) sin cookies. Se guardan sumas por día, con tipo de página, de dónde llega (buscadores, redes, directo, interno, otros) y dispositivo.
- **Visitantes por día:** con una huella que cambia cada día y se borra a los 2 días. No cuenta robots, precargas ni vistas previas.
- **Pantalla «Métricas»** (permiso `metricas.ver`): 7, 30 o 90 días, con gráfico por día, notas y secciones más vistas, orígenes y dispositivos.
- **Contenidos:** la lista de notas muestra las vistas de los últimos 30 días.
- **Detalle:** ADR 0038.

## 52. Monitoreo

- **Monitor externo:** `/healthz` (sitio) y `/api/healthz` (API) responden 503 si la base no responde o el disco está casi lleno. Un monitor como UptimeRobot avisa.
- **Registro de errores:** guarda los de la API y los del navegador (sitio y panel), agrupados, por 30 días. La API además revisa el disco cada 10 minutos.
- **Estado del sistema:** pantalla nueva en Administración, con la base, el disco, los archivos, la última copia y los errores.
- **Detalle:** ADR 0037.

## 51. Tamaños de las fotos en WebP

- **Lo que baja el lector:** cada foto de la biblioteca se sirve en el tamaño que necesita la pantalla (320 a 1920 px) y en WebP, en lugar del original. Por ejemplo, una foto de 111 KB pasa a 11–61 KB.
- **Imagen principal:** la de la nota se pide con prioridad, y las demás se cargan diferidas.
- **Detalle:** ADR 0036.

## 50. Tags y autores con plantilla; fondos a todo el ancho en columnas angostas

- **Tags y autores:** `/tag/…` y `/autor/…` se dibujan con una plantilla de Diseño de secciones (cabecera, encabezado, listado, módulos, banners y pie). En Diseño de secciones se elige cuál usa cada uno; si no, la predeterminada de secciones.
- **Columnas angostas:** un bloque con color en una columna angosta lleva el fondo hasta los bordes en tablet y en celular, donde ocupa toda la pantalla.
- **Detalle:** ADR 0035.

## 49. Logotipo de la cabecera: SVG y medidas

- **Confirmado (el SVG no se veía):** un SVG sin `width`/`height` (solo `viewBox`) no tiene medidas propias. Con alto máximo y ancho automático, dentro del enlace de la cabecera quedaba en 0 × 0. Reproducido en el navegador.
- **Ahora:** el logotipo tiene un alto fijo y el ancho sale de sus proporciones (el mismo SVG mide 192 × 48). Nunca pasa el ancho máximo ni el de la pantalla. La miniatura del logo en General usa lo mismo.
- **Nuevo en General › Cabecera:**
  - «Alto del logotipo» (48 px por defecto, el de antes);
  - «Ancho máximo del logotipo» (320 px);
  - «Ubicación del logotipo»: centrado (por defecto, como antes) o a la izquierda. El texto de debajo del logo sigue la misma ubicación.

  Son campos que se completan al leer, sin migración.
- **Corregido después (logo corrido a la izquierda):** el ancho máximo no puede llevar porcentajes (`min(…px, 100%)`). Al medir el enlace, el navegador los ignora: el enlace quedaba tan ancho como el logo sin achicar y el logo, pegado a su izquierda. Ahora el tope es el ancho de la pantalla menos los márgenes. Verificado: el centro del logo coincide con el de la cabecera.
- **Sin cambios:** los logos de los encabezados y sponsors de los bloques tienen otra disposición y no se tocaron.

## 48. Fondos a todo el ancho y anchos de lectura libres

- **Hasta los bordes:** la cabecera, la navegación, el pie, los bloques con color que ocupan todo el ancho y las regiones «a todo el ancho» de las plantillas pintan su fondo hasta los bordes de la pantalla, y el contenido queda en el contenedor.
- **Anchos:** el cuerpo de las notas (General › Layout) y el ancho de lectura de las plantillas aceptan hasta 2400 px, sin superar el contenedor.
- **Detalle:** ADR 0034.

## 47. Cabecera de notas y secciones sin texto de más

- **Confirmado:** el usuario veía en la cabecera más de lo que había cargado en el menú. El elemento «Cabecera del sitio» de las plantillas de notas y secciones agregaba siempre el nombre de la sección debajo del logo, y en una nota de Economía se veía «Economía» dos veces.
- **Ahora:** por defecto la cabecera muestra solo el logo y el menú, igual que en Portada. La opción «Mostrar la sección debajo del logo» (`showSection`, en el editor de plantillas) lo recupera.
- **El menú no tenía errores:** lo que dibuja el sitio coincide con lo guardado en Menús (buscador, Ciudad, Economía, Ciencia, Cultura y Deportes).

## 46. El panel en `/cms-edit`

- **Dónde:** el administrador vive en `/cms-edit` del mismo dominio del sitio. En local, http://localhost:5173/cms-edit/ o, desde el sitio, http://localhost:5175/cms-edit/.
- **En producción:** el servidor del sitio sirve el panel compilado y le reenvía sus pedidos a la API.
- **Sesión:** la cookie vale solo para `/cms-edit`.
- **Fuera de buscadores y cachés:** el panel nunca se indexa ni se guarda en caché.
- **Detalle:** ADR 0033.

## 45. Búsqueda interna y buscador en los menús

- **Contenidos:** busca en el título, la volanta, la bajada, el cuerpo y el SEO, en todos los estados. Con la API usa la búsqueda de texto de PostgreSQL en español, por relevancia («cruceros» encuentra «crucero»).
- **Sitio:** `/buscar` usa la misma búsqueda, solo con lo publicado.
- **Menús:** un elemento nuevo, «Buscador» (lupa o caja para escribir), que se inserta en el menú que quieras.
- **Detalle:** ADR 0032.

## 44. Vista previa de notas sin publicar con un enlace

- **Desde el editor:** «Enlace de vista previa» crea un enlace para ver la nota en el sitio, con su diseño real, sin publicarla. Lo puede crear quien puede editar la nota.
- **Vigencia:** el enlace vence a las 48 horas y se puede revocar.
- **Privacidad:** no se indexa ni se guarda en ninguna caché, y en la base queda solo el hash del token.
- **Detalle:** ADR 0031.

## 43. Páginas de tags, de autor y búsqueda

- **Listados:** `/tag/<slug>` y `/autor/<slug>` muestran las noticias publicadas, de a 20 por página, y están en el mapa del sitio.
- **Búsqueda:** `/buscar?q=` busca en el servidor, incluido el cuerpo de las notas, y no se indexa.
- **Enlaces:** en la cabecera, una lupa; en las notas, los tags y la firma llevan a sus páginas.
- **Detalle:** ADR 0030.

## 42. Caché del sitio que se borra al publicar (Cloudflare)

- **Al instante:** el sitio pide lo publicado de nuevo solo cuando cambia su versión (`GET /api/public/version`), y lo nuevo se ve en el próximo pedido.
- **Cloudflare:** las páginas salen con encabezados para que Cloudflare las guarde. Con `CLOUDFLARE_ZONE_ID` y `CLOUDFLARE_API_TOKEN`, la API borra la caché de Cloudflare a los segundos de publicar.
- **Detalle y pasos de configuración:** ADR 0029.

## 41. Sitio: datos por página y tamaño de pantalla por CSS

- **Datos por página:** las notas viajan al navegador sin cuerpo ni bloques, y cada nota manda el suyo desde su ruta. Los datos para hidratar bajaron de 101 a 81–84 KB; comprimidas, las páginas pesan entre 27 y 30 KB.
- **Tamaño de pantalla por CSS:** el servidor dibuja una sola página para todas las pantallas (`'auto'`, `general/site/responsive.ts`), con media queries armadas con los breakpoints de General. No hay salto en el celular, y la página sirve igual desde una caché como Cloudflare.
- **Banners por dispositivo:** cada dispositivo tiene su espacio, y el código corre solo en el que coincide con la pantalla.
- **Detalle:** ADR 0026.

## 40. Portada, plantillas, módulos, menús y banners en tablas propias

- **Qué cambió:** cada plantilla, módulo, colocación, menú y posición de banner es una fila con su versión: `note_templates`, `reusable_modules`, `module_placements`, `menus` y `banner_positions`. Lo demás del documento queda en `documents`, con su propia versión (ADR 0028).
- **Conflictos:** dos personas que editan ítems distintos ya no chocan. El conflicto aparece solo en el mismo ítem, o en los ajustes del módulo.
- **Panel:** los stores no cambiaron. `remoteDocuments` manda solo lo que cambió (`PATCH /api/documents/:module`).
- **Datos:** la migración `0004_colecciones` pasó los datos guardados, con copia previa.
- **Pruebas:** `apiDocuments`, `documentCollections` y `panelDocuments` (dos paneles reales a la vez).
- **Portada (segunda etapa):** estructuras, bloques y páginas van en `portada_templates`, `portada_objects` y `portada_pages`. El servidor rechaza un guardado que deje referencias rotas (página sin estructura, bloque inexistente, dirección repetida). Migración `0005_portada`.

## 39. Imágenes de las notas a la biblioteca (`db:mover-imagenes`)

- **Confirmado:** el HTML de una nota del sitio bajó de 428 KB a 121 KB, y los datos para hidratar, de 251 KB a 101 KB. Lo que más pesaba eran imágenes data URI guardadas dentro de las notas.
- **El comando:** `npm run db:mover-imagenes` (`-- --prueba` solo informa). Pasa las imágenes de `note.image` y `note.promo.image` a Archivos, verificadas como una subida, y la nota guarda `media:<id>`.
- **Cuidados:** hace una copia previa, la misma imagen queda una sola vez, sube la versión de la nota (conflicto en un panel abierto) y es idempotente (ADR 0027).
- **Pruebas:** `tests/unit/legacyImages.test.ts`.

## 38. Sitio dibujado en el servidor (SSR) y SEO

Decisiones en ADR 0026. El usuario eligió SSR completo por etapas, notas en `/<sección>/<slug>` y la base canónica de General.

| Pedido | Estado | Cómo |
|---|---|---|
| SEO en el código fuente | ✅ [A] | React Router en modo framework: cada página sale del servidor con título, descripción, canónica, Open Graph, Twitter Card y el contenido completo. Las notas suman `article:*`, autor y JSON-LD `NewsArticle`. |
| Compartir en redes | ✅ [A] | `og:image` absoluta (biblioteca o https). `robots.txt` deja pasar las imágenes públicas. |
| Fondo de la página de la plantilla a todo el ancho | ✅ [A] | En el sitio, el «Fondo de la página» de una plantilla de nota o de sección se aplica al marco de toda la ventana (`SiteFrame` en `src/site/pages.tsx`) y al `<body>` (desde un efecto, para el rebote del scroll), no solo dentro de `--site-container`. El «Fondo del contenedor» sigue dentro del contenedor. Al ir a una página sin fondo propio vuelve el de General. |
| Direcciones `/<sección>/<slug>` | ✅ [A] | `notePath`. Si la nota cambia de sección, o la dirección es de la versión anterior (`/nota/…`), 301 a la nueva. Las categorías no pueden usar `seccion`, `nota`, `api` ni `assets`. |
| 404 reales, `sitemap.xml`, `robots.txt` | ✅ [A] | Rutas del sitio; el mapa con las direcciones absolutas de Portada, secciones y notas publicadas. |
| Navegación sin recargar | ✅ [A] | Se hidrata con los mismos datos; al navegar, los metadatos se actualizan. |

**Verificado:** código fuente, códigos HTTP, hidratación y navegación (detalle en ADR 0026); pruebas de metadatos y del sitio completo dibujado en el servidor.
**Pendiente:** tamaño de pantalla por CSS (salto en móvil), caché con invalidación al publicar, datos por página, servidor de producción y el aviso ajeno de @react-router/dev al compilar.

## 37. Sitio público (`http://localhost:5175`)

Decisiones en ADR 0025. El usuario eligió: Home, secciones y notas; aparte del panel; código de banners y HTML de módulos ejecutados aislados.

| Pedido | Estado | Cómo |
|---|---|---|
| Sitio para los lectores | ✅ [A] | App aparte (`site.html`, `src/site/`, `vite.site.config.ts`) en el puerto 5175, sin login. `npm run dev` la levanta con la API y el panel. |
| Home, páginas, secciones y notas | ✅ [A] | `/`, `/<página>`, `/seccion/<categoría>` (plantilla de sección) y `/nota/<slug>` (plantilla de nota). Lo demás: «No encontramos esta página». |
| Solo lo publicado | ✅ [A] | `GET /api/public/site`: noticias publicadas, firmas sin mail ni acceso, Portada sin ubicaciones de borradores, documentos y biblioteca. Archivos en `/api/public/media/:id/file`. |
| Mismas piezas que el panel | ✅ [A] | Los stores del panel con repositorios de solo lectura (modo `public`). `SiteSurfaceContext` convierte las piezas en sitio: enlaces de verdad (títulos, tarjetas, menú, logo, pie, secciones, relacionadas). |
| Publicidad y HTML aislados | ✅ [A] | `SiteBanner` → `PublicBannerSlot` (iframe sandbox para HTML); `ModuleView` → `PublicHtmlSlot`. Solo con consentimiento (barra Aceptar / Rechazar). |
| Pestaña y buscadores | ✅ [A] | Título con la plantilla de General, descripción e idioma. Sin SSR ni Open Graph (pendiente). |

**Verificado:** pruebas de la API pública y recorrido en el navegador con los datos reales (detalle en ADR 0025). No se probó Ad Manager, que carga scripts de Google.

## 36. Respaldo y restauración de la base (`db:backup`, `db:restore`)

Decisiones en ADR 0024.

| Pedido | Estado | Cómo |
|---|---|---|
| Copia de la base y los archivos | ✅ [A] | `npm run db:backup` → `backups/<fecha>/` con `db.dump` (pg_dump), `media/` y `manifest.json` (huella del volcado, migraciones, tamaños). |
| Probar una copia sin riesgo | ✅ [A] | `npm run db:restore -- "<carpeta>" --prueba`: la restaura en la base de pruebas y en una carpeta temporal. |
| Restaurar | ✅ [A] | Sin `--prueba`: API detenida, confirmación escrita, copia de seguridad previa, carga en una transacción, migraciones que falten y vuelta atrás si falla. |
| Seguridad | ✅ [A] | Contraseña solo por `PGPASSWORD`; volcado dañado rechazado; `backups/` fuera del control de versiones. |

**Verificado:** primera copia real (158 KB, 10 archivos) restaurada dos veces en la base de pruebas con las mismas cantidades; copia dañada rechazada; restauración real negada con la API corriendo; cancelación sin entrada. No se restauró sobre la base real.

## 35. Backend local: PostgreSQL, API e inicio de sesión real (etapas 0 y 1)

Decisiones en ADR 0023. El usuario eligió: todo local, PostgreSQL (ya instalado, versión 18), Drizzle, y empezar por las etapas 0 y 1.

| Pedido | Estado | Cómo |
|---|---|---|
| Base local | ✅ [A] | `npm run db:setup` crea el usuario `redaccion_app` y las bases `redaccion_cms` y `_test`, escribe `.env.local` y aplica las migraciones. Pide la contraseña del administrador de PostgreSQL sin mostrarla ni guardarla. |
| API | ✅ [A] | Fastify en `127.0.0.1:3001`. `npm run dev` levanta la API y el panel, y Vite reenvía `/api`. |
| Inicio de sesión real | ✅ [A] | Contraseñas en Argon2id en la base. Sesión con cookie `HttpOnly` y `SameSite=Lax`, guardada como SHA-256. Límite de intentos y control de origen. |
| Usuarios y perfiles en la base | ✅ [A] | Tablas `users`, `role_permissions`, `user_reviews`, `credentials` y `sessions`, con `tenant_id`. Las pantallas no cambiaron: `ApiUsuariosStore` da los mismos contextos. |
| Permisos en el servidor | ✅ [A] | La API controla `usuarios.gestionar`, los datos propios, el propietario y la contraseña provisoria. |
| Sin servidor | ✅ [A] | Sin `VITE_STORAGE=api`, todo sigue en el navegador, como antes. |
| Carga de los datos actuales | ✅ [A] | `npm run db:import -- respaldo.json` (usuarios y perfiles). |

| Categorías, tags y noticias en la base (etapa 2) | ✅ [A] | Tablas `categories`, `tags`, `notes`, `note_tags`, `taxonomy_reviews` y `module_state`. Repositorios de la API con la misma interfaz. Se mandan solo los cambios, con versión por registro: si otra persona cambió algo antes, aviso de conflicto sin pisarlo. La API controla permisos, slugs y referencias. |
| Pasar los datos actuales | ✅ [A] | *Respaldo de datos* exporta también la copia del navegador; `npm run db:import -- archivo.json` la carga en la base. |
| Archivos en la base y el disco (etapa 3) | ✅ [A] | Contenido en `storage/media/`, verificado por el servidor (firma, peso, SVG seguro). Datos en `media`, con versión. Se sirven con sesión y `sandbox`. Los archivos que quedaron en IndexedDB se pasan con *Archivos* › «Copiar a la base», con el mismo id. |

**Verificado:** pruebas de la API contra PostgreSQL (PGlite) en `npm test` (etapas 1 y 2), recorridos en el navegador con el panel en modo API y la base del equipo preparada con `db:setup` y migrada (detalle en ADR 0023).
| Portada, plantillas, módulos, menús, banners y General en la base (etapa 4) | ✅ [A] | Un documento por módulo y por medio (`documents`), con versión. `lib/localStore` los lee y guarda en la API (los repositorios no cambiaron). El servidor controla los permisos, el código HTML de los módulos y el código publicitario. |

**Con la API, todo lo del medio está en la base.** En el navegador quedan solo las preferencias de quien lo usa y las copias de respaldo.

## 34. Menús del sitio (`/menus`)

Decisiones en ADR 0022. El usuario pidió menús que usen las categorías y enlaces internos o externos, y elegir el menú por tipo de página.

| Pedido | Estado | Cómo |
|---|---|---|
| Opción de menú | ✅ [A] | Diseño › *Menús*. Lista de menús, editor con vista previa de la cabecera y *Menú por tipo de página*. Permiso `menus.gestionar`. |
| Categorías | ✅ [A] | Elemento *Categoría* (por id). El texto vacío usa el nombre. *Sumar sus subcategorías al submenú* agrega las activas en orden. Borrar una categoría usada en un menú queda bloqueado hasta cambiar el menú. |
| Enlaces internos | ✅ [A] | *Página de Portada* (por id) o *Enlace interno* (ruta que empieza con `/`, validada). |
| Enlaces externos | ✅ [A] | *Enlace externo* http(s) validado, con *Abrir en una pestaña nueva*. Los esquemas peligrosos se rechazan. |
| Submenús | ✅ [A] | Un nivel. En la cabecera se abren al pasar el mouse o con el teclado. |
| Menú por tipo de página | ✅ [A] | Home, Otras páginas de Portada, Secciones y Notas, cada una con su menú o “Sin menú”. Se aplica en Modo Contenido, la vista previa de Portada, las plantillas de notas y secciones, y las vistas previas de General (con el de la Home). |
| Sin perder el menú anterior | ✅ [A] | Sin menús guardados, el de General › Cabecera se convierte en «Menú principal» para todos los tipos y se guarda al primer cambio. General no se modifica. |
| Respaldo de datos | ✅ [A] | Clave propia (`menus`), incluida en exportar e importar. |
| Menú de una sección (p. ej. Cultura) | ✅ [A] | Categorías › *Menú de la sección*: lo usan la página de la sección (Diseño de secciones y la de Portada con esa categoría) y lo heredan sus subcategorías. Opción vacía: «Heredar: …» con el origen. |
| Menú de una página de Portada | ✅ [A] | Modo Template › lista de páginas › *Menú* (se guarda con Portada). Gana sobre el de la categoría y el del tipo. |
| Prioridad | ✅ [A] | Página, después categoría (propia o heredada), después tipo de página; “Sin menú” en cualquier nivel. Las notas usan el de su tipo. No se puede eliminar un menú elegido por una categoría o una página. |

**Verificado:** build, lint y tests (13 pruebas en `tests/unit/menus.test.ts`). La pantalla no se recorrió con una sesión iniciada.
**Pendiente o propuesto:** que las notas tomen el menú de su sección, menús en el pie y destino a una nota puntual (ADR 0022).

## 33. Build sin avisos: archivos más chicos

El build avisaba que el archivo principal pesaba 633 kB (el límite de Vite es 500 kB).

| Cambio | Estado | Cómo |
|---|---|---|
| Pantallas con carga diferida | ✅ [A] | Modo Contenido, Vista previa de Portada, listado de Contenidos y General se cargan al abrirlas (`app/routes.tsx`), como ya lo hacían los editores. |
| Librerías en archivos propios | ✅ [A] | `vite.config.ts` (`build.rolldownOptions.output.codeSplitting.groups`): `react` (React, React DOM y React Router) y `editor` (TipTap y ProseMirror, que solo pide el editor de noticias). Cambian poco, así que el navegador los conserva en caché entre versiones. |
| Resultado | ✅ [A] | Principal 257 kB, `react` 313 kB, `editor` 405 kB (fuera de la carga inicial), editor de noticias 78 kB. Ningún archivo pasa de 500 kB y el build no da avisos. |

**Verificado:** con `npm run build` + `npm run preview` la app arranca sin errores en la consola, y las ocho pantallas diferidas (incluidas las cuatro nuevas) se cargan bien al importarlas desde el navegador. No se recorrieron con una sesión iniciada.
**Al agregar una pantalla:** usá `lazy` en `routes.tsx`; una librería grande nueva puede ir en su propio grupo de `codeSplitting`.

## 32. Tamaño del título de la promo (en la nota y en cada lugar)

El usuario pidió elegir el tamaño del título al editar la promo y, además, poder cambiarlo en cada lugar donde aparece la nota (se descartó un primer intento con tamaño automático según el bloque). Prioridad: **lugar > promo de la nota > bloque**, igual que Título Portada > promo > nota.

| Pedido | Estado | Cómo |
|---|---|---|
| Base en la nota | ✅ [A] | Panel *Promo* del editor: *Tamaño del título* (`NotePromo.titleSize`) con *El de cada bloque* (por defecto), *Chico*, *Mediano*, *Grande* y *Muy grande*. La vista “Así se ve agrupada” lo muestra. |
| Por lugar en Portada | ✅ [A] | *Editar en página* (menú de la nota en Modo Contenido) suma *Tamaño del título* (`PortadaItem.titleSize`), solo para ese bloque. La opción vacía dice qué tamaño se hereda. *Usar los de la nota* lo borra junto con los textos. La nota muestra la marca de “editada en página”. |
| Por noticia en una grilla de Portada | ✅ [A] | Editor de layout del bloque, noticia seleccionada → *Presentación (todos los tamaños)*: *Tamaño del título*. Se guarda por elemento (id), así que una nota duplicada en la grilla puede tener otro tamaño. No cambia la distribución (no pasa a “personalizado”). |
| Por posición en un módulo | ✅ [A] | Editor de la grilla del módulo, posición de noticia → *Presentación*: *Tamaño del título* (`ModuleSlot.titleSize`). `fillSlots` lo pasa a la noticia ubicada. |
| Cambiar la nota de un lugar | ✅ [A] | `replaceNote` conserva el tamaño del lugar, porque es presentación del lugar, como la celda. Los textos propios se descartan igual que antes. |
| Escala de General | ✅ [A] | `--site-font-size`, `--site-h3`, `--site-h2`, `--site-h1` (`PROMO_TITLE_SIZES`). |
| Dónde se aplica | ✅ [A] | Bloques de Portada (destacado, listado, carrusel, últimas y grillas), módulos, listados de las páginas de sección y bloques dentro de otras notas (estos dos solo usan el de la nota, porque no tienen ajuste por lugar). La vista compacta de Modo Contenido conserva el título chico. |
| Datos | ✅ [A] | Los tres campos son opcionales y se validan al leer (`isPromoTitleSize`): no cambia el esquema. Se leen con `displayTitleStyle` (Portada y módulos) o `promoTitleStyle`. |


## 31. Grupo “Diseño” en el menú lateral

El usuario pidió reunir lo de diseño en un apartado y eligió la opción más simple: un grupo nuevo del menú.

| Pedido | Estado | Cómo |
|---|---|---|
| Apartado *Diseño* | ✅ [A] | `config/navigation.ts` tiene el grupo *Diseño* (entre Editorial y Distribución) con *Diseño de notas*, *Diseño de secciones* y *Módulos*. Salen de *Editorial*. |
| Sin cambios de rutas ni permisos | ✅ [A] | Siguen `/disenos-notas`, `/disenos-secciones` y `/modulos`, con los mismos permisos (`disenos.gestionar`, `modulos.gestionar`). Si alguien no tiene ninguno, el grupo no aparece; con uno solo, ve solo esa parte. |

**Propuesto, no hecho:** una sola entrada *Diseño* con pestañas (`/diseno/notas`, `/diseno/secciones`, `/diseno/modulos`) y redirecciones desde las rutas actuales.

## 30. Widgets unificados con los módulos reutilizables

Decisiones en ADR 0021. El usuario eligió: los widgets pasan a ser módulos, sus notas se eligen en el editor del módulo y los widgets guardados se convierten con copia de respaldo.

| Pedido | Estado | Cómo |
|---|---|---|
| Un solo bloque reutilizable | ✅ [A] | Portada (esquema 7) ya no tiene páginas de widget, objeto *Widget* ni su administración. Modo Template muestra “Módulos reutilizables” con enlace a Módulos; el selector de páginas, solo Home y secciones. |
| Notas en el editor del módulo | ✅ [A] | Soltar una nota sobre un módulo en Modo Contenido avisa que sus notas se eligen en Módulos. |
| Convertir los widgets guardados | ✅ [A] | Al arrancar, cada widget pasa a ser un módulo en grilla (regiones por filas, objetos en posiciones, notas a mano como fijas, la selección del primer automático, color como fondo, nombre como título). Cada objeto Widget queda como ancla del módulo nuevo, en el mismo lugar. |
| Copia de respaldo | ✅ [A] | Copia exacta de Portada (y de Módulos, si había) en Respaldo de datos antes de escribir. Idempotente: recargar no duplica. |
| Informe | ✅ [A] | La pantalla Módulos dice qué widgets se convirtieron, lo que no se pudo trasladar (banners o módulos dentro del widget, posiciones de más) y que quedó una copia. |
| Ejemplo | ✅ [A] | El widget de ejemplo “Especial Deportes” es el módulo de ejemplo de la biblioteca, armado con la misma conversión; la Home lo usa. |

**Límites:** un módulo tiene una sola selección automática y una grilla de 12 columnas, así que un widget con varios automáticos o regiones muy distintas se convierte de forma aproximada (el informe lo dice).

## 29. Diseño de secciones (`/disenos-secciones`) y plantilla de cada categoría

Decisiones en ADR 0020. Las páginas de sección de Portada no se tocaron (el usuario eligió decidirlo después).

| Pedido | Estado | Cómo |
|---|---|---|
| Diseñador de secciones como el de notas | ✅ [A] | El mismo editor visual de Diseño de notas (regiones, columnas, elementos, estilos con herencia, deshacer, revisión, escritorio, tablet y móvil), con una sección real de ejemplo y el catálogo de secciones. |
| Elementos | ✅ [A] | Encabezado de la sección (nombre, descripción, imagen, ubicación y subsecciones), Noticias de la sección (lista o tarjetas, por tandas con “Ver más”, saltear las primeras, con o sin subsecciones, imagen, bajada, fecha y autor), banners, módulos reutilizables (con la categoría como contexto), cabecera, pie, separador y espacio. Sin los elementos que necesitan una nota. |
| Listado de plantillas | ✅ [A] | Dos iniciales (“Sección estándar”, predeterminada, y “Sección en tarjetas”). Cuántas secciones usa cada una, ver en una sección, crear, editar, duplicar, activar, predeterminada y eliminar. |
| En la categoría, elegir la plantilla | ✅ [A] | “Plantilla de la sección” en el formulario: una de sección o heredar (dice cuál y de dónde). La tabla muestra la plantilla de cada sección (elegida, heredada o predeterminada). |
| Herencia | ✅ [A] | Subcategoría sin plantilla → la de su categoría superior → la predeterminada. Una plantilla desactivada o eliminada deja de usarse sin romper nada. |
| Vista previa de la sección | ✅ [A] | `/categorias/:id/vista-previa` (ojo en Categorías): la página con su plantilla, de dónde salió, tamaños de pantalla y enlace al editor. Subsecciones y notas enlazan a sus vistas previas. |
| Datos | ✅ [A] | Esquema 3 de las plantillas; lo guardado antes suma las plantillas de sección iniciales sin cambiar las de nota. Las notas no pueden elegir una plantilla de sección. |

### Cómo se usa

1. **Diseñar:** Diseño de secciones › *Nueva plantilla* (o editar una). Arrastrar elementos del catálogo, ajustar el listado y los estilos, elegir abajo una sección de ejemplo. *Guardar*.
2. **Elegir:** Categorías › editar la categoría › “Plantilla de la sección”. Sus subcategorías la heredan si no eligen otra.
3. **Ver:** el ojo de la fila en Categorías abre la página de la sección con su plantilla.

**Pendiente:** el destino de las páginas de sección de Portada, paginación numerada y URLs públicas `/seccion/<slug>`.

## 28. Módulos reutilizables (`/modulos`)

Decisiones en ADR 0019. Un módulo se define una vez y se coloca en Portada y en las plantillas de notas; las colocaciones se guardan aparte.

| Pedido | Estado | Cómo |
|---|---|---|
| Listado | ✅ [A] | Búsqueda, filtros por tipo y estado, crear, editar, duplicar (“X (copia)”), activar o desactivar y eliminar con confirmación (bloqueado mientras esté colocado). Estado vacío real. Cantidad de lugares donde se usa. |
| Generador | ✅ [A] | Nombre (único), descripción, tipo, presentación, noticias con el motor de selección (automático, manual o mixto, filtros, orden, cantidad 1–20), título, qué mostrar en cada tarjeta, columnas, proporción de la imagen y marco. Vista previa con las noticias reales. Aviso al salir con cambios sin guardar. |
| Ejemplo “Últimas noticias” | ✅ [A] | Personalizado, tarjetas, 6 noticias, compartido. |
| Tipos y presentaciones | ✅ [A] / ⏳ | Tipo personalizado con noticias; presentaciones en tarjetas y en grilla. Lista, lista destacada, multimedia, editorial y comercial están tipados pero no se ofrecen. |
| Módulos en grilla | ✅ [A] | Pestaña *Grilla y diseño*: la misma grilla de 12 columnas de Portada (Gridstack), con plantillas, mover y redimensionar, ancho, alto, columna y fila, *Antes/Después*, *Reacomodar*, uso de columnas por fila, escritorio, tablet y móvil (igual, apilado o personalizado), variante, proporción y qué se ve por posición, encabezado, sponsor y diseño. Cada posición se llena con la selección en orden, o tiene una nota fija. La cantidad de noticias es la de posiciones. |
| Imagen, video y HTML | ✅ [A] | Cada posición elige qué muestra: noticia, imagen de la biblioteca (texto alternativo obligatorio, epígrafe y enlace seguro), video de YouTube sin nota (solo el id; el reproductor sin cookies se carga al tocar “Reproducir”) o código HTML. El HTML nunca se ejecuta en el panel (se ve un marcador); se prueba aislado con “Probar aislado” y en el sitio corre en un iframe sandbox. Cargarlo o cambiarlo requiere el permiso “Código HTML en módulos”. |
| Grilla en cada lugar | ✅ [A] | Se ve igual en todos los lugares; cada uno puede cambiar el título u ocultar imágenes o bajadas. El tamaño se adapta al lugar: en una región de 8 columnas o más, escritorio; en una lateral angosta, la distribución de móvil. |
| En Portada | ✅ [A] | Objeto “Módulo reutilizable” en el Administrador de objetos de Modo Template; se ve en Modo Contenido, en la vista previa y en el sitio. Guardar sin elegir módulo está bloqueado. |
| En el diseño de notas | ✅ [A] | Elemento “Módulo reutilizable” con el contexto de la nota (su sección, su autor, sus tags y sin repetirla). La revisión avisa si falta el módulo. |
| Herencia y ajustes | ✅ [A] | Cada lugar hereda del módulo y puede ajustar cantidad, columnas, título y qué se muestra (“Como el módulo (x)”), sin tocar el módulo ni los otros lugares. El ancho de la región y la pantalla limitan las columnas. |
| Mover y duplicar | ✅ [A] | Mover un módulo de región conserva sus ajustes; duplicarlo (objeto, región, template o plantilla) copia los ajustes. |
| Dónde se usa y separar | ✅ [A] | El editor lista cada lugar con su enlace, si está pendiente de guardar, y “Separar”: copia el módulo para ese lugar. |
| Referencias rotas | ✅ [A] | Módulo eliminado o inactivo: aviso en el editor; en el sitio no se muestra. |
| Permiso | ✅ [A] | `modulos.gestionar` (Propietario y Administrador). Los perfiles guardados antes hay que marcarlos en Perfiles y permisos. |
| Datos | ✅ [A] | Repositorio propio con copia de lo ilegible y exportación en Respaldo de datos; datos alterados se normalizan sin perder lo válido. |

### Cómo se usa

1. **Crear el módulo:** Módulos › *Nuevo módulo*. Nombre (por ejemplo, “Últimas noticias”), qué noticias muestra y cuántas, qué se ve en cada tarjeta y en cuántas columnas. La vista previa usa las noticias reales. *Guardar*.
2. **Colocarlo en Portada:** Portada › Modo Template, arrastrar “Módulo reutilizable” desde el Administrador de objetos a la región elegida. En su editor (*Editar*), elegir el módulo y, si hace falta, ajustar cantidad, columnas, título o qué se muestra solo para ese lugar. Guardar la portada.
3. **Colocarlo en una plantilla de notas:** Diseño de notas › abrir la plantilla, arrastrar “Módulo reutilizable” (grupo Módulos) a una columna y elegir el módulo en sus propiedades. Las noticias se eligen con el contexto de cada nota. Guardar la plantilla.
4. **Armarlo en grilla:** en el generador, Presentación › *Grilla* y pestaña *Grilla y diseño*: elegir una plantilla, mover y redimensionar las posiciones, fijar una nota en alguna si hace falta, y configurar encabezado, sponsor y diseño. *Guardar*.
5. **Cambiarlo en todos lados:** editar el módulo en Módulos. “Dónde se usa” lista cada lugar; *Separar* le da a un lugar su propia copia.

**Pendiente:** lista y lista destacada, otros tipos, ajustes por página en Portada y módulos dentro del cuerpo de la nota.

## 27. Usuarios y perfiles (`/usuarios`, `/perfiles`)

Decisiones en ADR 0017 y 0018. Hay inicio de sesión con contraseñas guardadas como hash en el navegador; los permisos solo cambian la interfaz (el servidor tiene que controlarlos).

| Pedido | Estado | Cómo |
|---|---|---|
| Usuarios | ✅ [A] | Alta y edición: nombre, mail (vacío = solo firma), perfil, estado (activo, invitado, bloqueado), secciones y descripción. Búsqueda y filtros por perfil y estado; cantidad de notas de cada uno (enlace a Contenidos). Mail válido y único. |
| Perfiles fijos y editables | ✅ [A] | Propietario, Administrador, Editor, Redactor y Colaborador. Matriz de 17 permisos por módulo que se guarda al marcar; restablecer por perfil. Propietario tiene todo, siempre. |
| En todo el CMS | ✅ [A] | Menú y pantallas según el perfil (con pantalla “sin acceso” que explica por qué); inicio en el primer módulo permitido. Portada (Modo Contenido / Template), Contenidos (crear, editar propias o de otros, publicar, eliminar), Archivos (subir / editar y eliminar), Banners (posiciones / código) y configuración. |
| Por sección | ✅ [A] | Cada usuario puede quedar limitado a algunas categorías (con sus subcategorías): solo elige esas al escribir y las notas de otras secciones se abren en solo lectura. |
| Solo lectura | ✅ [A] | Sin permiso, la nota se abre para leer: aviso con el motivo, campos y cuerpo deshabilitados, sin Guardar. Sin permiso de publicar, “Publicada” y “Programada” no se pueden elegir. |
| Autores = usuarios | ✅ [A] | La nota guarda el id de quien firma; el nombre se toma del usuario (renombrar se ve en todas sus notas). Selector de autor en el editor, filtro por autor por id (los enlaces con el nombre siguen andando), “Mis notas”. |
| Migración de autores | ✅ [A] | Al abrir, los autores de texto pasan a usuarios “solo firma”, con copia previa y aviso. Los nombres parecidos quedan para revisar: “Unificar” (las notas pasan al que queda) o “Son distintas”. Las selecciones guardadas con nombres siguen funcionando. |
| Inicio de sesión | ✅ [A] | Todo el panel requiere sesión; al entrar vuelve a la pantalla pedida. Primer uso: configurar la contraseña del propietario. Mismo mensaje para mail o contraseña incorrectos; espera tras 5 intentos; sesión de 12 horas. Contraseñas solo como hash PBKDF2 con sal (no se exportan). |
| Contraseña provisoria | ✅ [A] | Quien administra la asigna (validada, no se vuelve a mostrar) o quita el acceso; al entrar hay que elegir una propia antes de usar el CMS. La tabla marca a quién le falta. |
| Menú del usuario | ✅ [A] | *Mis datos* (nombre, mail, descripción y cambio de contraseña con la actual) y *Cerrar sesión*. *Ver como* (vista previa de permisos) se elige en Usuarios con el ojo de cada fila; arriba se avisa y se puede volver al usuario propio. Los cambios los sigue haciendo quien inició sesión. |
| Reglas | ✅ [A] | Solo un propietario asigna o cambia a un propietario; siempre queda uno activo; nadie se bloquea ni se elimina a sí mismo; eliminar a quien firma notas exige pasarlas a otra persona. |

**Pendiente (requiere backend seguro):** validar el acceso en el servidor, invitaciones y recuperación por mail, controles en el servidor, registro de actividad, perfiles nuevos y coautores.

## 26. Biblioteca de archivos (`/archivos`)

Decisión en ADR 0016. Imágenes y clips de video que se suben una vez y se usan en todo el CMS por referencia (`media:<id>`).

| Pedido | Estado | Cómo |
|---|---|---|
| Biblioteca con almacenamiento amplio | ✅ [A] | Archivos en IndexedDB (cientos de MB) y sus datos en `localStorage` con su repositorio. Persisten al recargar. Arranca con 10 ilustraciones de ejemplo. |
| Imágenes y clips de video | ✅ [A] | JPG, PNG, WebP, GIF, ICO, SVG, MP4 y WebM, reconocidos por la firma del archivo. SVG con scripts rechazados. Videos de hasta 120 s. Imágenes de hasta 10 MB sin reducir. El mismo archivo no se guarda dos veces. |
| Pantalla Archivos | ✅ [A] | Subir (botón o arrastrar), buscar (nombre, texto alternativo, crédito, etiquetas), filtrar, ordenar. Detalle con nombre, texto alternativo, crédito, etiquetas, medidas, duración, peso y dónde se usa. Espacio del navegador. |
| En todo el CMS | ✅ [A] | El selector de la biblioteca reemplaza a la galería de demostración en la imagen principal, la promo, General (logos, favicon, imagen para compartir), sponsors y logos de grillas, creatividades de banners y categorías. Cada lugar aplica sus reglas y muestra el motivo de lo que no sirve. Al elegir una imagen se proponen su texto alternativo y su crédito. |
| Clip propio en la promo | ✅ [A] | Video de la biblioteca como fondo de la promo, en lugar de YouTube (uno u otro): sin sonido, en loop, sin controles, al entrar en pantalla; no se reproduce en el editor de Portada ni con “reducir movimiento”. |
| Proteger lo que se usa | ✅ [A] | Cada archivo muestra en cuántos lugares se usa y cuáles; uno en uso no se puede eliminar. Eliminar quita también el archivo guardado. |
| Seguridad | ✅ [A] | Referencias con id validado; un clip con otro esquema se descarta; un archivo que ya no existe se muestra vacío sin romper. Se muestran con `<img>`/`<video>`, nunca en línea. |

**Pendiente:** exportar los archivos en Respaldo de datos (hoy se exportan sus datos y se avisa), pasar a la biblioteca las imágenes guardadas antes como data URI, imágenes en el cuerpo, recortes, y almacenamiento en el servidor cuando haya backend.

## 25. Promo de las notas y video de YouTube en loop

Decisión en ADR 0014. La promo es cómo se ve la nota agrupada (portadas, listados, grillas, bloques dentro de otras notas), no la nota en sí.

| Pedido | Estado | Cómo |
|---|---|---|
| Definir la promo al cargar la nota | ✅ [A] | Panel *Promo (agrupada)* en el editor: volanta, título, bajada, imagen (con texto alternativo) y video. Lo vacío se toma de la nota (se ve en los textos de ayuda). Vista de cómo queda agrupada y *Usar todo de la nota*. Límites de largo validados. |
| Se usa en los agrupados | ✅ [A] | Portada (vista del sitio, compacta, grillas, widgets, editor de layout), vista previa y bloques dentro de las notas. La nota en sí no cambia. El Título y Copete Portada de un bloque siguen teniendo prioridad. |
| Video de YouTube en loop, liviano | ✅ [A] | Se pega el enlace (watch, youtu.be, shorts, embed, live; con `t=`). Se guarda solo el id. Técnica “lite”: primero la imagen; el reproductor (sin sonido, en loop, sin controles, youtube-nocookie) se carga recién cuando la promo entra en pantalla. En el editor de portada no se carga (imagen + marca “Video”); con “reducir movimiento” se reproduce al tocar ▶. |
| Seguridad | ✅ [A] | Una promo alterada conserva solo lo válido: imágenes https o de datos, ids de 11 caracteres; nunca URLs ni código para incrustar. |

## 24. Íconos sobre cada nota: editar, cambiar y quitar (Modo Contenido)

| Pedido | Estado | Cómo |
|---|---|---|
| Ícono para editar la nota | ✅ [A] | Lápiz: abre la edición rápida (título, bajada, sección, estado) sin salir de Portada; desde ahí, el editor completo. |
| Cambiar la nota | ✅ [A] | Flechas: abre la búsqueda y la elegida ocupa el mismo lugar. En las grillas conserva la celda y la presentación. Se descartan el título y copete propios de portada (eran de la anterior). No ofrece la misma ni las que ya están en el bloque. También en el clic derecho. |
| Quitar la nota | ✅ [A] | Cruz: la saca del bloque (cambio pendiente hasta guardar). |
| Dónde | ✅ [A] | En todas las notas: listados, destacados, últimas, carruseles y grillas, en la vista del sitio y en la compacta. Aparecen al pasar el mouse o al llegar con el teclado, para no tapar el contenido; en pantallas táctiles, siempre. |
| Notas automáticas | ✅ [A] | Se pueden editar; cambiar y quitar quedan deshabilitados y explican que las eligió el bloque. |

## 23. Modo Contenido con el aspecto del sitio

Pedido: que las portadas en Modo Contenido se vean igual que en la vista previa.

| Pedido | Estado | Cómo |
|---|---|---|
| Misma visual que la vista previa | ✅ [A] | Los bloques se dibujan con las mismas piezas que la vista previa (`SiteBlocks`): ancho, márgenes, separaciones, colores, tipografías, cabecera y pie del sitio (General), destacados, listados en columnas, últimas numeradas, carruseles, grillas con su diseño y widgets. Se comparó tipografía, tamaño, color y ancho con la vista previa. |
| Seguir editando | ✅ [A] | Cada bloque conserva su barra (arrastrar, cupo, *Agregar notas*, *Editar layout*, editar, menú). Cada nota: clic para abrir su editor, clic derecho o ⋯ para el menú de siempre, arrastrar para reordenar (también en filas de tarjetas y carruseles) o moverla a otro bloque. El marco y el ⋯ aparecen al pasar el mouse o con el foco. |
| Lo que el sitio no muestra | ✅ [A] | Las notas no publicadas se ven, marcadas con su estado (la vista previa las oculta); también se marcan las editadas en portada y los copetes o imágenes ocultos. La cabecera y el pie del sitio se ven pero no se usan (inertes). |
| Vista compacta | ✅ [A] | Selector *Como el sitio / Compacta* (las tarjetas del panel, más densas). Se recuerda en este navegador. |

**Diferencias con la vista previa:** Modo Contenido muestra siempre el diseño de escritorio (la vista previa sigue el ancho de la ventana) y suma las barras de los bloques y las regiones. Los bloques grandes ocupan más alto que en la vista compacta: para mover un bloque lejos, el navegador desplaza la pantalla al arrastrar cerca del borde, o se usa *Subir / Bajar / Mover a…* del menú.

## 22. Modo Contenido: tipografía del sitio y “Agregar notas”

| Pedido | Estado | Cómo |
|---|---|---|
| Usar la tipografía asignada en General | ✅ [A] | Títulos y copetes de las notas en los bloques usan las familias de General (titulares y resumen), como ya hacían las grillas; también los títulos dentro de los widgets. Los controles del panel (nombres de bloque, estados, botones) siguen con la tipografía del panel. Si se cambia en General, Modo Contenido lo refleja. |
| Acceso para agregar notas en los bloques en grilla | ✅ [A] | Botón *Agregar notas* en el encabezado de cada grilla manual o mixta (y en el centro cuando está vacía). |
| Que se abra un bloque para buscarlas | ✅ [A] | Diálogo con la misma búsqueda y filtros del panel. Se agregan varias seguidas, se pueden quitar, muestra el cupo (“5 de 8”) y deshabilita *Agregar* con el bloque completo. En las grillas, cada nota entra en el primer lugar libre; el diálogo lleva a *Editar layout*. La lupa de los listados abre el mismo diálogo. |
| Panel Contenidos no abierto | ✅ [A] | Arranca cerrado en todos los anchos. Se abre con el botón *Contenidos* para arrastrar notas a los bloques. |

Los bloques automáticos no ofrecen agregar notas (sus notas se eligen solas).

## 21. Google Fonts en General › Tipografías

Decisión en ADR 0013.

| Pedido | Estado | Cómo |
|---|---|---|
| Listado completo de Google Fonts | ✅ [A] | *Agregar desde Google Fonts*: 1891 familias con alfabeto latino. Búsqueda sin acentos ni mayúsculas, filtro por categoría y 60 a la vista (con *Mostrar más*). |
| Sin cargar todas las fuentes | ✅ [A] | Listar no descarga ninguna fuente. El catálogo (solo nombres) se carga al abrir el selector. La muestra descarga solo la familia elegida, en los pesos marcados y solo con las letras del texto de muestra. |
| Cargar solo las seleccionadas | ✅ [A] | Una fuente se descarga si está activa y asignada a un uso, y solo en los pesos elegidos. Una agregada sin uso o desactivada no se descarga. |
| Elegir pesos e itálicas | ✅ [A] | En el selector y en la tarjeta de cada fuente. Avisa si los titulares usan un peso que no se descarga. |
| Verla antes de guardar | ✅ [A] | La previsualización de General carga las fuentes del borrador. |
| Seguridad | ✅ [A] | La URL se arma sola desde familia y pesos validados, también al leer lo guardado (una URL alterada se ignora). Solo hojas https. |
| Sin conexión | ✅ [A] | La muestra lo avisa; el sitio usa el respaldo, propuesto según la categoría. |

**Pendiente:** servir las fuentes desde el propio dominio en el sitio público (privacidad), cuando haya backend o almacenamiento de archivos.

## 20. Editor de noticias con vista previa en vivo y menú responsivo

Pedido: el diseño de referencia del editor (formulario a la izquierda, vista previa a la derecha con propiedades debajo), con el menú responsivo y la vista previa siempre visible.

| Pedido | Estado | Cómo |
|---|---|---|
| Vista previa visible mientras se edita | ✅ [A] | Desde 1024 px: el formulario a la izquierda (con su propio desplazamiento) y a la derecha la vista previa, que no se mueve al bajar por el formulario. Refleja lo escrito sin guardar. |
| Ancho de la vista previa a gusto | ✅ [A] | Separador arrastrable entre el formulario y la columna derecha (mouse, lápiz o dedo). Con teclado: ← / → de a 32 px (Mayús: 128), Inicio y Fin; Enter o doble clic vuelven al ancho original. Mínimo 320 px para la derecha y 420 px para el formulario; si la ventana se achica, se ajusta solo. Se recuerda en este navegador. |
| Escritorio / Tablet / Móvil | ✅ [A] | La nota se dibuja al ancho de cada dispositivo (1200, 768 y 390 px, los del editor de plantillas) y se reduce para entrar. El elegido se recuerda al pasar de una noticia a otra. |
| Propiedades en una barra lateral derecha | ✅ [A] | Publicación, Clasificación, Diseño de la nota, Imagen principal, Promo, SEO y En portada. En escritorio son íconos en el borde derecho (como el menú izquierdo contraído): al pasar el mouse el panel se abre encima de la vista previa y se cierra al salir; al tocarlo (o al escribir dentro) queda fijo hasta cerrarlo con X, Esc, el mismo ícono o un clic afuera. Guardar no lo cierra. Los íconos marcan errores (número) y datos propios (punto). En pantallas angostas siguen como acordeón. Un error dentro de un panel cerrado lo abre, lo marca y lleva el foco al campo. |
| Menú responsivo | ✅ [A] | Desde 768 px: expandido o solo iconos, con el botón *Contraer/Expandir menú*; en el editor de noticias arranca contraído. Debajo de 768 px se oculta y se abre como menú desplegable desde la barra superior (Escape lo cierra; elegir un módulo también). |
| Pantallas angostas | ✅ [A] | Debajo de 1024 px vuelven las pestañas *Editar / Vista previa* (con los dispositivos), y los paneles van debajo del formulario. Sin desborde horizontal a 390 px. |
| Ver la versión guardada | ✅ [A] | El enlace *Guardada* abre en otra pestaña la vista previa de lo guardado (solo en noticias ya guardadas). |

**No se agregó** lo que aparece en la referencia sin funcionalidad detrás: *Versiones* (no hay historial) y los botones *Galería / Video / Destacado* del cuerpo (el cuerpo todavía no admite esos elementos). Los bloques que sí existen siguen en *Bloques insertados en la nota*.

## 19. Categorías y tags como entidades (`/categorias`, `/tags`)

Decisión en ADR 0012. Las notas guardan `categoryId` y `tagIds`; los nombres se calculan al leer.

| Pedido | Estado | Cómo |
|---|---|---|
| Listados con búsqueda, filtros, orden y cantidad real de notas | ✅ [A] | Búsqueda sin acentos ni mayúsculas; filtros por estado (activa/inactiva) y por uso (con o sin notas); orden por nombre, notas, orden editorial o fecha. |
| Crear y editar con validación | ✅ [A] | Nombre obligatorio y no repetido; dirección (slug) generada del nombre, única y con formato; límites de largo con contador. |
| Jerarquía sin ciclos | ✅ [A] | Padre opcional, hasta 3 niveles; no se ofrece como padre la propia categoría ni sus hijas. El listado muestra el árbol. |
| Imagen con texto alternativo | ✅ [A] | El mismo componente de imágenes del resto del panel (archivo validado o URL https). Opcional. |
| SEO de categorías y orden editorial | ✅ [A] | Título y descripción SEO; subir y bajar dentro del mismo nivel. |
| Activar / desactivar | ✅ [A] | La inactiva no se ofrece para asignar; las notas que la tienen la conservan, marcada “(inactiva)”. |
| Eliminar resolviendo relaciones | ✅ [A] | Categoría: hay que elegir a dónde pasan sus notas, y las hijas pasan al padre. Tag: se quita de sus notas o se reemplaza. Si Portada, un bloque o una plantilla lo usan, no se puede y se dice dónde. |
| Unificar | ✅ [A] | Se elige cuál queda; las notas pasan a esa. También resuelve los posibles duplicados de la migración. |
| Notas por id, y crear un tag desde la nota | ✅ [A] | Selector de sección por árbol y campo de tags con sugerencias; un tag nuevo pasa por las mismas validaciones. Renombrar se ve en todas las notas. |
| Listado de contenidos | ✅ [A] | Muestra sección y tags; filtra por categoría; los enlaces viejos `?seccion=Nombre` siguen funcionando. |
| Motor de selección por ids | ✅ [A] | Portada, grillas, bloques en notas y plantillas filtran por id y muestran nombres. |
| Migración segura, versionada e idempotente | ✅ [A] | Al iniciar: Contenidos v2, Portada v6 y plantillas v2. Copia previa de cada módulo; los nombres que solo difieren en acentos o mayúsculas no se unifican solos, quedan para revisar; repetirla no cambia nada. Los bloques de Portada muestran las mismas notas que antes. |
| Pruebas en el repositorio | ✅ | Vitest (`npm test`, `tests/unit/`), 88 pruebas. |

**Pendiente:** un tag creado desde la nota queda guardado aunque la nota no se guarde; no hay páginas públicas de tag ni historial de slugs.

## 18. Preparación multiempresa (fase A)

Auditoría en `docs/architecture/auditoria-multiempresa.md` y decisión en ADR 0011.

| Pedido | Estado | Cómo |
|---|---|---|
| Persistencia desacoplada y centralizada | ✅ [A] | Los cinco repositorios usan `lib/localStore.ts`; ningún componente toca localStorage. |
| Medio dueño de los datos | ✅ [A] | Cada documento guardado lleva `tenantId` (medio de demostración). Los anteriores se asignan al leer; los de otro medio no se usan ni se pisan. |
| No borrar datos inválidos en silencio | ✅ [A] | Se copian a una copia de respaldo antes de usar los datos de ejemplo, y el aviso dice dónde está. |
| Exportar e importar en JSON | ✅ [A] | *Administración › Respaldo de datos*. Formato versionado con medio y módulos. El import valida y guarda una copia de lo anterior. |
| Versiones de esquema y migraciones | ✅ [A] | Ya existían: Portada v5 con migraciones, Contenidos importa notas viejas, y los demás normalizan al leer. Se probaron datos sin medio, dañados y de otro medio. |
| Ids estables | ✅ [R] | `uid` central con UUID; ningún id sale de títulos o posiciones (detalle en la auditoría). |
| Tipos de dominio | ✅ [R] | `src/domain/index.ts`: medio, usuarios, membresías, roles y nombres del dominio de cada entidad. Los usuarios y perfiles del medio ya funcionan en el panel (sección 27). |
| Las funcionalidades siguen andando | ✅ [A] | Todas las pruebas anteriores pasan. |

## 17. Diseño de notas: plantillas y editor visual

Módulo nuevo en `/disenos-notas` (ADR 0010).

### Criterios de aceptación

| Criterio | Estado | Cómo |
|---|---|---|
| Crear, editar, duplicar y guardar una plantilla | ✅ [A] | Listado y editor. Duplicar crea ids nuevos y la copia no toca el original. |
| Agregar y reordenar elementos arrastrando | ✅ [A] | Del catálogo al lugar exacto, reordenar y pasar a otra columna. Alternativas sin mouse: clic, flechas y “Mover a”. |
| Elementos en regiones identificables | ✅ [A] | Cada región tiene nombre y de 1 a 3 columnas. Se eligen en el lienzo o en la lista del panel. |
| Fondo global de la página | ✅ [A] | Fondo fuera del contenedor y del contenedor, por separado. |
| Tipografías, anchos, alineación y espaciados | ✅ [A] | Fuentes, tamaños, interlineados, anchos de lectura y del contenedor, separaciones, márgenes y alineación del título. |
| Estilos por región y por elemento | ✅ [A] | Fondo, texto, rellenos, márgenes, borde, esquinas y alineación, según el tipo. |
| Herencia y personalizaciones predecibles | ✅ [A] | Cada campo dice de dónde hereda (General, Sistema, Plantilla, Región) o si está personalizado, y se puede volver a heredar. El fondo global no pisa los fondos propios. |
| Una nota elige su plantilla | ✅ [A] | Tarjeta “Diseño de la nota” en el editor de la nota. |
| Cambiar el diseño no borra contenido | ✅ [A] | La nota guarda solo `templateId`; se comparó la nota antes y después. |
| La vista previa usa la estructura y los estilos guardados | ✅ [A] | La vista previa de la nota y la del editor usan el mismo componente, `NoteTemplateView`. |
| Escritorio, tablet y móvil | ✅ [A] | En el editor, lienzo de 1200, 768 y 390 px. En la vista previa de la nota, según su ancho. Columnas apiladas en móvil y, si se elige, en tablet. |
| Notas existentes con diseño | ✅ [A] | Usan la predeterminada, “Nota estándar”, igual a la vista anterior. |
| Persiste al recargar | ✅ [A] | `NoteTemplatesRepository` sobre localStorage. |
| Sin elementos duplicados al guardar o editar | ✅ [A] | Ids únicos. Recargar no cambia nada. |
| Portada y los demás módulos siguen funcionando | ✅ [A] | Todas las pruebas anteriores pasan. |

### Además
- **Avisos al guardar:** la revisión marca falta de Cuerpo o Título, regiones vacías, banner sin posición, contraste bajo y otros casos. Solo la falta de nombre impide guardar. “Ver” lleva al elemento con el problema.
- **Deshacer y rehacer:** también con Ctrl+Z y Ctrl+Y. *Descartar* vuelve a la versión guardada. Salir con cambios pide confirmación.
- **Plantillas en uso:** desactivar o eliminar una pide confirmación. Una desactivada no se ofrece a otras notas; si se elimina, sus notas pasan a la predeterminada. La predeterminada se puede cambiar.
- **Ajustes de una nota:** se pueden ocultar elementos de la plantilla solo en esa nota. La plantilla y las demás notas no cambian.
- **Datos alterados:** las plantillas guardadas con errores se normalizan sin romper la pantalla.

## 16. Bloques en el cursor, “completar con las últimas” y enlaces

Pedidos después de probar la sección 15 (ADR 0009, addendum).

| Pedido | Estado | Cómo |
|---|---|---|
| “Pido 10 y trae 1” | ✅ [A] | No era un límite: “relacionadas” solo trae noticias publicadas que comparten un tag con la nota, y en los datos de demo a veces hay una sola. El resultado ahora dice “1 de 10” y explica por qué. |
| Llegar a la cantidad pedida | ✅ [A] | Opción nueva del motor, “Si los filtros no alcanzan, completar con las últimas publicadas”. Respeta las exclusiones y solo usa publicadas. La vista previa las marca *para completar*. Sirve en notas y en Portada; el resumen del objeto dice “completa con últimas”. Desactivada por defecto. |
| Las noticias de un bloque se pueden cliquear | ✅ [A] | Cada noticia de un bloque insertado es un enlace. En el CMS abre la vista previa de esa noticia; si hay cambios sin guardar, pide confirmación como siempre. |
| Insertar donde está el cursor | ✅ [A] | Botón “Insertar bloque en el cursor” en la barra del texto. El bloque queda como una marca en el cuerpo: se arrastra para moverlo, se borra como cualquier elemento y tiene “Configurar”. Nunca parte un párrafo: va después del párrafo del cursor (antes, si el cursor está al principio). |
| Pasar de un modo de ubicación al otro | ✅ [A] | En “Ubicación”: “En el cursor del texto” / “Mover al cursor del texto”, o un párrafo (eso quita la marca). |
| Casos raros | ✅ [A] | Si se borra la marca, el panel avisa y el bloque no se muestra. Una marca repetida (al copiar y pegar) se muestra una sola vez. Una marca sin bloque se señala en el editor y no se muestra. Quitar el bloque quita su marca. |

## 15. Motor de selección, plantillas por tipo y bloques dentro de las notas

Un único motor (`contenidos/selection.ts`) decide qué noticias muestra cada bloque. Lo usan los objetos de Portada (destacado, listado, últimas, carrusel y grilla) y los bloques insertados en las notas (ADR 0009).

### Criterios de aceptación

| Criterio | Estado | Cómo |
|---|---|---|
| Un bloque manual respeta el orden editorial | ✅ [A] | Pruebas unitarias y Portada. |
| Un bloque automático filtra por autor, categoría y tags | ✅ [A] | Vista previa del editor de objeto y Portada. |
| Incluir y excluir varios valores de cada criterio | ✅ [A] | Selectores múltiples con chips; las inclusiones en azul y las exclusiones en rojo, en recuadros separados. |
| Las exclusiones prevalecen | ✅ [A] | También sobre las fijadas en modo mixto, salvo la excepción editorial explícita. |
| ANY y ALL dan resultados distintos y correctos | ✅ [A] | Valdemora + Transporte: ANY más de 2, ALL exactamente 2. |
| Límite en todos los modos | ✅ [A] | Manual, automático y mixto (unitarias y e2e). |
| Mixto conserva las fijadas y completa sin duplicados | ✅ [A] | Fijadas primero y en orden; las automáticas no repiten. |
| No publicadas fuera de los automáticos | ✅ [A] | Borradores y en revisión nunca; programadas solo si su fecha ya pasó. |
| Se actualiza cuando cambian contenidos o metadatos | ✅ [A] | Agregar un tag a una nota la suma al bloque al volver a Portada. |
| Plantillas con varias regiones y bloques ordenables | ✅ [A] | Ya existía (ADR 0005); se agregó el tipo de página. |
| Páginas que reutilizan plantillas sin compartir configuraciones particulares | ✅ [A] | Configuración particular por página; el template no cambia. |
| Bloques en notas sin duplicarse | ✅ [A] | Ids estables; guardar, reabrir, editar y reordenar no duplica. |
| Persistencia al recargar | ✅ [A] | Portada y Contenidos. |
| El editor de grillas sigue funcionando | ✅ [A] | Las 52 pruebas del editor de layout y las 80 de diseño pasan. |
| Sin backend | ✅ | localStorage a través de los repositorios. |

### Qué se puede configurar

- **Editor de objeto (PRT-003):**
  - si la configuración es del template o particular de la página;
  - modo de selección y cantidad;
  - orden y desplazamiento de las automáticas;
  - inclusiones y exclusiones por autor, sección y tags, con “la sección de la página” como opción;
  - ANY/ALL en los tags;
  - excepción editorial (en mixto).

  La **vista previa** muestra el resultado real con las noticias publicadas, marca fijadas y automáticas, y explica por qué no se muestra cada fijada.
- **Bloques en grilla:**
  - en modo automático o mixto, las automáticas ocupan los lugares libres;
  - el editor de layout muestra un aviso y el resultado completo;
  - en automático no se agregan noticias a mano.
- **Modo Template:** tipo de página del template (portada, sección, tag, autor, artículo o landing).
- **Bloques en notas (CNT-002 → “Bloques insertados en la nota”):**
  - tipos: relacionadas, última de la sección, mismo autor, tags elegidos o banner;
  - por bloque: título, ubicación (al inicio, después de un párrafo o al final), configuración de selección, noticias fijadas y resultado actual;
  - se pueden subir, bajar y quitar (con confirmación);
  - la vista previa de la nota los muestra en su lugar con datos reales, o con un aviso si no hay noticias.

## Detalle por pantalla

> Desde la sección 30 (ADR 0021) ya no hay widgets: lo que sigue sobre widgets describe cómo era hasta el esquema 6 y quedó reemplazado por los módulos reutilizables.

### Modo Contenido (PRT-001)

- Selector de página agrupado en Páginas y Widgets. [A]
- Al editar un widget, un aviso indica en qué páginas se muestra. [A]
- Objetos con tipo, fuente, ocupación (`3/4`, en rojo si excede), icono de automático o de widget. [A]
- Los objetos *Widget* muestran una vista compacta del widget (sus regiones, objetos y notas) y el enlace *Editar contenido del widget*. [A]
- **Clic en una nota abre su editor completo** en Contenidos. Funciona en objetos manuales, automáticos y en las noticias de los bloques en grilla. En el editor de layout, la noticia seleccionada tiene el botón *Editar noticia*, que vuelve al layout. [A]
  - El título es un enlace real: se usa con teclado y se puede abrir en otra pestaña.
  - El botón de acciones y el menú contextual siguen funcionando igual; arrastrar no abre el editor.
  - El editor muestra *Volver a Portada*, que regresa a la misma página y modo. Los cambios sin guardar de Portada se conservan, porque el borrador sigue en memoria. [A]
- **Arrastre nativo:**
  - reordenar objetos [A] y moverlos a regiones compatibles [A], con rechazo y aviso si no entran [A];
  - notas desde el panel [A], entre objetos [A] y dentro de un objeto [A].
- Rechazos con aviso al soltar una nota: objeto lleno [A], automático [A], widget [A] o nota repetida [R].
- Menú del objeto:
  - *Editar objeto*;
  - *Editar columna*;
  - *Subir* / *Bajar*;
  - *Mover a región…* (deshabilitado si la región no es compatible). [A]
- Menú de nota (clic derecho o ⋯):
  - *Editar contenido* (edición rápida que se guarda en Contenidos, con enlace al editor completo) [A];
  - *Publicada*: cambia el estado de la noticia en Contenidos y valida que se pueda publicar [A];
  - *Editar columna*;
  - *Quitar de la columna* [A];
  - *Editar en página* [A];
  - *Ocultar copete* / *Ocultar adjunto*. [R]
- Objetos automáticos: solo notas publicadas, filtradas por sección (fija o la de la página), con orden, desplazamiento y cantidad. [A]

### Panel Contenidos (PRT-004)

- Búsqueda por título o copete. [A]
- Filtros por sección [A], estado (los cuatro estados editoriales) [R], autor [A] y rango de fechas desde/hasta en hora local [A].
- Muestra las noticias creadas o editadas en Contenidos, sin recargar. [A]
- *Limpiar filtros*. [A]
- Objeto de destino y botón “+”. [A]
- Marca “En portada”. [R]

### Editor de objeto (PRT-003)

- **Propiedades:**
  - nombre (obligatorio) [A], tipo (deshabilita los que no entran en la región), estilo [A];
  - fuente manual o automática; orden (manual / más recientes / más antiguas) [A];
  - cantidad 1–20 [A], desplazamiento 0–99 [A];
  - sección (todas, la de la página, o una fija) [A];
  - opciones de copete, imagen, autor y fecha [A].
- **Tipo Widget:** selector de widget, con validación de inclusión circular. [A]
- **Validación de cantidad:** no puede ser menor que las notas asignadas, contra la página actual o contra todas las que usan el template. [A]
- **Pestaña Notas:** reordenar y quitar varias. [R]

### Modo Template (PRT-002)

- Lista de páginas con su template. [A]
- **Administrador de widgets:**
  - *Nuevo*, con descripción, template nuevo o existente y color [A];
  - *Editar* [R];
  - *Eliminar* (deshabilitado mientras el widget esté insertado; con confirmación) [A].
- **Templates:** *Nuevo*, *Duplicar* y *Eliminar* (con confirmación; deshabilitado en uso). [R]
- **Editor de Templates:**
  - *Descripción* (obligatoria) [A];
  - *Plantilla*: si se pierden regiones, pide confirmación y reubica sus objetos. [A]
- **Regiones con Gridstack (una columna):**
  - reordenar [A] y mover entre regiones [A] arrastrando por el asa;
  - rechazo de tipos que no entran [A];
  - objetos nuevos arrastrados desde el *Administrador de objetos* [A] o con *Agregar objeto* [A].
- Objetos: *Editar*, *Duplicar* y *Eliminar* (con confirmación). [A]

### Vista previa (PRT-005)

- Diario ficticio con regiones, tipos de objeto, estilos y opciones. [A]
- Widgets anidados con su color de fondo. [A]
- Oculta las notas no visibles (borradores, en revisión y programadas con fecha futura) e indica cuántas. [R]

### Persistencia

- `PortadaRepository` asíncrona (`load` / `save` / `clear`); hoy implementada con `localStorage`. [R]
- **Esquema v3 con migración automática desde v1 y v2:** conserva lo guardado por el usuario y agrega las entidades de demostración nuevas. Las noticias guardadas en Portada se trasladan a Contenidos, con un aviso. [A]
- Validaciones antes de guardar: templates sin descripción u objetos *Widget* sin widget asignado. [A]

### Diseño y accesibilidad

- Guía de estilo aplicada con tokens centralizados (`docs/design/tokens.md`): colores, Inter local, radios, sombras y controles de 40 px. [R]
- Contraste AA verificado en los pares de color de texto. [R]
- Foco visible con halo azul en campos y botones. [R]
- Menús contextuales navegables con teclado (Enter, flechas, Escape). [A]
- Alternativas por teclado al arrastre: *Subir*, *Bajar* y *Mover a región…* en el menú del objeto. [A]
- Respeta `prefers-reduced-motion`. [R]
- Sin desbordes horizontales a 1024 y 1280 px. [A]

## Limitaciones pendientes

- **Modo Contenido no tiene drag and drop táctil** (Modo Template sí, por Gridstack).
- **No se pueden crear páginas nuevas**: las páginas de sección vienen en los datos de demostración. El *Administrador de páginas* con los campos documentados (URL, estado, SEO, etc.) sigue pendiente.
- No hay deshacer/rehacer; *Descartar* revierte todo lo que no se guardó.
- No hay sincronización entre pestañas ni control de concurrencia: gana la última escritura.
- Los widgets anidados se muestran hasta 2 niveles en el editor y 3 en la vista previa (no hay ciclos: se validan).
- Los widgets no tienen imagen de fondo (*Archivo* en la documentación), solo color, porque falta el módulo Archivos.
- Opción *Recarga* del menú de nota: no implementada.
- Las pruebas unitarias están en el repositorio (`npm test`); las de punta a punta todavía no (ver `next-steps.md`).
- **Duplicar un objeto manual crea una copia vacía:** las notas no se copian, porque son de cada página.
- Eliminar o duplicar un objeto desde Modo Contenido modifica el **template**, y por lo tanto todas las páginas que lo usan. La confirmación lo indica.
- **El resumen de guardado es por entidad** (qué página, template u objeto cambió). No muestra el detalle campo a campo ni permite guardar solo una parte.
- **Contenidos:**
  - no hay historial de versiones ni bloqueo de edición concurrente;
  - no hay workflow con permisos: cualquiera puede publicar;
  - *Programada* no ejecuta ninguna tarea: la noticia se considera visible cuando llega su fecha, al calcularlo en el navegador.
- **Imágenes y videos subidos:** van a la biblioteca de archivos (IndexedDB, ADR 0016), en este navegador. Las imágenes guardadas antes como data URI siguen en `localStorage` hasta que se migren. Con backend, irán a un almacenamiento de archivos.
- **El cuerpo no admite** imágenes internas, videos, tablas ni insertar otras noticias.
- **El editor (TipTap) pesa unos 426 KB** (135 KB comprimido). Se carga solo al abrir el editor.
- **Selección y bloques en notas:**
  - no hay “prioridad editorial” (el modelo de noticias no tiene ese dato);
  - en las grillas, las automáticas usan 4 columnas fijas;
  - en tablet/móvil “personalizado”, las automáticas se apilan;
  - las páginas de tag y de autor todavía no existen (el tipo de template las prepara);
  - no hay encuestas, trivias, galerías ni video para insertar.
- **Banners:**
  - no hay sitio público: el código nunca se ejecuta, salvo en la prueba aislada;
  - los permisos son simulados;
  - no hay campañas, segmentación, informes ni refresco;
  - todavía no se pueden poner banners dentro de los bloques en grilla (entre las noticias);
  - los snippets que necesitan el contexto de la página requieren un adaptador propio;
  - las imágenes van a la biblioteca de archivos (en este navegador, ADR 0016).
- **Diseño, encabezado y sponsor de grillas:**
  - el diseño es por página: no hay “copiar a otras páginas”;
  - los logos (hasta 200 KB) van a la biblioteca de archivos (en este navegador, ADR 0016);
  - en las vistas previas los enlaces no navegan;
  - el evento de clic de sponsors (con nombre, id y posición del sponsor) está listo, pero nadie lo mide todavía;
  - el texto del grupo es común a todos los sponsors del bloque;
  - el tema oscuro del sitio no cambia un fondo propio.
- **Módulo General:**
  - logotipos, favicon e imagen Open Graph subidos se guardan en el navegador (100–500 KB);
  - el favicon y el título no se aplican a la pestaña del CMS;
  - los colores de la cabecera son fijos (no cambian con el tema oscuro);
  - los menús y enlaces del sitio no navegan en las vistas previas;
  - no hay sitemap ni cambios de indexación;
  - las integraciones con credenciales privadas quedan pendientes de un backend seguro;
  - los identificadores de analítica se guardan, pero no se cargan scripts.
- **Estructura de regiones:**
  - se aparta del producto documentado (allí las regiones las define desarrollo);
  - el alto de una región indica filas de la estructura, no píxeles: la altura real depende del contenido;
  - no hay estructura distinta para tablet o móvil: por debajo de 1024 px, las regiones se apilan.
- **Bloques en grilla:**
  - admiten huecos dentro de una fila (se informan, no se bloquean);
  - en la vista previa, las noticias no publicadas dejan su lugar vacío;
  - el arrastre del lienzo no funciona con el teclado (alternativa: el panel de propiedades);
  - los anchos de tablet y móvil del lienzo son aproximados;
  - no hay vista previa por dispositivo dentro de la vista previa de Portada (depende del ancho de la ventana).
- **La selección automática es local:** autor, sección, tags y fechas sobre las noticias del navegador. No hay popularidad ni recomendaciones.
- **Adaptación a pantallas chicas:** pensada para tablet horizontal o vertical. En celulares es usable, pero no está optimizada; el arrastre nativo no funciona con el tacto.
