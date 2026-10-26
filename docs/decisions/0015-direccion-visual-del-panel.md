# ADR 0015: dirección visual del panel (“Sala de redacción”) y unificación de estilos

- **Estado:** aceptada. Etapa 1 implementada (base, listados, General y menú). Las etapas 2 (formularios y editor de notas) y 3 (Portada y editores de diseño) están pendientes.
- **Fecha:** 2026-10-13

## Contexto

El usuario pidió una visual más moderna para el panel y estilos unificados. Una revisión del código y de las pantallas encontró:

- **Tamaños de letra:** 12 tamaños distintos, entre ellos 9, 10, 11, 13 y 15 px escritos a mano.
- **Alturas de controles:** cinco (28, 32, 36, 40 y 44 px).
- **Sombras:** seis.
- **Encabezados:** cada pantalla armaba el suyo, distinto de los demás.
- **Estados:** chips con estilos distintos en cada módulo.
- **Etiquetas:** algunas en mayúsculas y otras no.
- **Desplegables:** la flecha cambiaba según el navegador.
- **Botones:** campos y botones armados a mano en lugar de los componentes.

Se mostraron tres direcciones sobre la misma pantalla (Contenidos) y el usuario eligió la **A, “Sala de redacción”**. También decidió dejar visibles los módulos “pronto” del menú y avanzar por etapas.

## Decisión

### Tokens (`src/index.css`)

- **Tipografía:** Schibsted Grotesk (variable), servida localmente con `@fontsource-variable/schibsted-grotesk`. Es una grotesca creada para un grupo de medios: le da al panel un carácter editorial sin perder legibilidad en tablas y formularios. Inter sigue en el proyecto porque es una de las fuentes del **sitio** (General).
- **Escala de letra:**

  | Uso | Tamaño | Clase |
  |---|---|---|
  | Títulos de pantalla | 24 | `text-2xl` |
  | Texto | 14 | `text-sm` |
  | Etiquetas de campo | 13 | `text-label` (nueva) |
  | Metadatos y ayudas | 12 | `text-xs` |
  | Marcas densas del editor | 11 | `text-2xs` (nueva) |

  No se escriben tamaños a mano (`text-[11px]`).
- **Colores:** superficies claras y frías, tinta casi negra y un solo azul para la interacción.

  | Token | Antes | Ahora |
  |---|---|---|
  | `canvas` | `#F7F7F8` | `#F2F3F5` |
  | `ink` | `#191919` | `#16181D` |
  | `ink-secondary` | `#6B6B71` | `#5B616E` (6,2:1 sobre blanco) |
  | `line` | `#DADADD` | `#DCDFE5` |

  Los estados conservan sus pares de contraste.
- **Forma:** controles con 6 px de radio y superficies con 10 px. Las superficies van **sin sombra**, con borde `line`; la sombra queda para lo que flota (menús, modales, notificaciones).
- **Desplegables:** flecha propia en `@layer base`, igual en todos los navegadores.

### Componentes

- **Botones:** `Button` y los enlaces con aspecto de botón usan `buttonClass` (`uiStyles.ts`). Alturas de 36 px (`md`, la misma que los campos) y 32 px (`sm`).
- **Campos:** `control` (exportado de `Field.tsx`) es la clase de todos los campos, también los sueltos de los filtros. Etiquetas en tipo oración: `Field caps` ya no pone mayúsculas.
- **`PageHeader`:** título, descripción, acciones y pestañas en una franja blanca con borde inferior. Las pestañas usan `tabClass`.
- **`StatusLabel`:** estado como punto de color más texto, en tablas y listas. `Badge` queda para marcas sueltas (por ejemplo “Predeterminada” o “Home”), con alto de 24 px y radio de control.
- **Superficies y filtros:** `surfaceClass` para tablas, barras de filtros y secciones; `filterLabelClass` para las etiquetas de los filtros.
- **Interruptor:** activar o desactivar una posición de Banners se ve como interruptor. La semántica no cambia (`aria-checked`, mismo `data-testid`).
- **Menú y barra superior:**
  - módulos “pronto” en gris, con la marca como texto;
  - el aviso “Prototipo local” como punto más texto;
  - el usuario como iniciales.
- **Cifras:** con esta fuente, `tabular-nums` separa de más los números con signos (fechas, “728×90”). Se usa solo en columnas de cifras puras (contadores, tamaños).

## Etapas

1. **Hecha:**
   - tokens y tipografía;
   - componentes base;
   - menú y barra superior;
   - encabezados de Contenidos, Banners, Categorías, Tags, Diseño de notas, Datos y General;
   - filtros, tablas y estados de esas pantallas;
   - secciones de General.
2. **En curso.**
   - **Hecho** (pedido del usuario): los paneles de propiedades del editor de noticias (`note-panels`).
     - **Acordeón:** cada nota abre con todos los paneles cerrados (pedido del usuario) y abrir uno cierra los demás. Al ir a un campo, o al guardar con errores, se abre el panel del primer campo con error que esté en un panel; los otros paneles muestran cuántos errores tienen.
     - Si el panel abierto no entra completo, su encabezado sube al tope de la columna (`lib/scrollIntoContainer`, que mueve solo esa columna).
     - **Dos columnas** cuando la columna derecha mide 36rem o más, con una *container query* (`@container` en `note-panels`). Como la columna derecha se puede ensanchar o angostar, el formato se adapta solo. Así quedan:
       - Promo: textos e imagen | video, tramo y vista de la promo;
       - Clasificación: sección | autor;
       - Imagen principal: texto alternativo | crédito.
     - Las demás se mantienen en una columna, porque sus campos no entran en la mitad: Publicación (fecha con “Ahora”), Diseño y SEO.
     - Títulos de los paneles en tipo oración.
   - **Hecho** (pedido del usuario): diseño de los bloques insertados en la nota (`NoteEmbedView`, lo que ve el lector).
     - El título del bloque usa la tipografía de títulos del sitio (General), tal como se escribió (antes iba en la de metadatos y en mayúsculas).
     - Las noticias del bloque van separadas: divisores finos y aire arriba y abajo. Antes quedaban pegadas, porque el estilo del cuerpo pone en 0 los márgenes de la lista.
     - Imagen 4:3 de 96 px, título de la noticia más grande y metadatos debajo.
   - **Pendiente:**
     - encabezado del editor de noticias;
     - etiqueta en mayúsculas de “Cuerpo”;
   - editor de banners;
   - diálogos.
3. **Pendiente:**
   - Portada (Modo Contenido, Modo Template, vista previa y editor de layout);
   - editor de plantillas de notas.

   Estas pantallas usan muchos `text-[10px]`/`text-[11px]`, que pasarán a `text-2xs`/`text-xs`.

## Consecuencias

- Cambiar un token cambia todo el panel. El sitio (“El Diario Demo”) no se toca: usa los tokens `site-*` de General.
- Las pantallas de las etapas 2 y 3 ya toman la fuente, los colores, los campos y los botones nuevos, pero conservan su estructura y sus tamaños hasta su etapa.
- Las pruebas de punta a punta siguen pasando sin cambios (779 en desarrollo y en producción): los cambios son visuales y conservan textos, roles y `data-testid`.

## Actualización 2026-10-17: propiedades de la nota en una barra lateral derecha

A pedido del usuario, en escritorio los paneles de propiedades del editor de noticias dejaron de ir debajo de la vista previa. Ahora son una barra de íconos en el borde derecho, simétrica al menú izquierdo contraído.

- Al pasar el mouse por un ícono, su panel se abre encima de la vista previa (40rem como máximo, con dos columnas por *container query*) y se cierra al salir.
- Al tocarlo, o al escribir dentro, queda fijo. Se cierra con X, Esc, el mismo ícono o un clic afuera; la barra superior del editor no lo cierra, así Guardar deja los errores a la vista.
- La vista previa en vivo ocupa ahora todo el alto de la columna derecha.
- En pantallas angostas (menos de 1024 px) los paneles siguen como acordeón debajo del formulario.
