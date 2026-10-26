# ADR 0021: los widgets de Portada pasan a ser módulos reutilizables

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-18
- **Relacionadas:** ADR 0004 (bloques en grilla), 0019 (módulos reutilizables), 0020 (diseño de secciones).
- **Reemplaza:** la parte de widgets de Portada (páginas `kind: 'widget'`, objeto “Widget”, administración en Modo Template).

## Contexto

El usuario pidió: “Podemos unificar lo que es módulo y widgets, dado que cumplen la misma función.” Las dos cosas servían para lo mismo: un bloque que se arma una vez y se coloca en varios lugares. El widget era una minipágina de Portada, con su template, sus regiones y sus objetos, y solo se podía insertar en Portada. El módulo (ADR 0019) se coloca en Portada, en las plantillas de notas y en las de secciones, y desde ADR 0019 tiene su propia grilla de 12 columnas con noticias, imágenes, videos y HTML.

Opciones que eligió:

- **“Los widgets pasan a ser módulos”**: el widget desaparece como concepto y queda un solo tipo de bloque reutilizable.
- Las notas de un ex widget se eligen **“en el editor del módulo”** (posiciones fijas y selección), no en Modo Contenido.
- Los widgets guardados se **“convierten con copia de respaldo”**.

## Decisión

### Qué sale de Portada

- **Esquema 7.** Ya no existen las páginas de widget (`Page` es solo `PortalPage`), el tipo de objeto `widget` (ni `widgetId`), los colores de widget, la administración de widgets en Modo Template ni el aviso “todavía no se inserta” de Modo Contenido.
- **Modo Template** muestra en su lugar la sección “Módulos reutilizables”, con un enlace a Módulos. Un módulo se coloca con el objeto “Módulo reutilizable” de la paleta, como antes.
- **Modo Contenido:** al soltar una nota sobre un módulo, el aviso dice que sus notas se eligen en Módulos (`validatePlaceNote`).

### Conversión de un widget (`convertWidgets`, pura)

Cada widget se convierte en un **módulo en grilla** (`presentation: 'grid'`) con id estable `mod-<id del widget>`, el nombre del widget (sin repetir nombres) y la descripción “Convertido del widget …”. La conversión es aproximada, porque un módulo en grilla no es una minipágina con regiones:

| En el widget | En el módulo |
|---|---|
| Regiones | Se recorren por filas. Dentro de cada región, sus objetos se toman de arriba abajo, en la columna y el ancho de la región. |
| Destacado | Una posición grande por noticia (superpuesta si la región es ancha). |
| Listado, Últimas noticias | Filas de texto, o imagen a la izquierda si el listado mostraba imágenes. |
| Carrusel | Posiciones en fila. |
| Bloque en grilla | Sus celdas, escaladas al ancho de la región. |
| Notas ubicadas a mano | Notas fijas en sus posiciones. |
| Objetos automáticos | La selección del módulo es la del primer objeto automático. “La sección de la página” pasa a ser “la del lugar” donde se coloque. |
| Color del widget | Fondo del bloque, en un tono suave. |
| Nombre del widget | Título del encabezado del bloque. |
| Banners, módulos o widgets dentro del widget | No se convierten. El informe los nombra, porque se pueden colocar aparte. |

- Más de 20 posiciones: se quitan las últimas y se informa.
- Cada objeto “Widget” de un template pasa a ser un objeto “Módulo reutilizable” anclado al módulo nuevo, con el mismo id, nombre y lugar. Si apuntaba a un widget que no existía, queda como módulo sin elegir y se informa.

### Cuándo se convierte

- **Al leer** Portada (migración `v6ToV7`), el documento queda sin widgets. Las definiciones nuevas viajan aparte (`pendingModules`, `widgetReport`), porque Módulos es otro repositorio.
- **Al arrancar** (`runWidgetsStartupMigration`, en `main.tsx`, después de Categorías y Usuarios y antes de dibujar), con datos guardados de la v2 a la v6:
  1. copia exacta de Portada y de Módulos en Respaldo de datos (`<clave>.respaldo`);
  2. suma los módulos convertidos a la biblioteca;
  3. guarda Portada en v7 sin los datos de paso.
- Es **idempotente**: los ids son estables, así que repetirla no duplica nada. Nunca lanza: un error queda en el informe y Portada se sigue leyendo como siempre.
- Si no había widgets, no escribe nada y Portada migra como antes, con su aviso de formato.
- **Informe:** la pantalla Módulos muestra qué widgets se convirtieron, lo que no se pudo trasladar y que quedó una copia.

### Datos de ejemplo

El widget de ejemplo “Especial Deportes” es ahora el módulo de ejemplo `mod-wdg-deportes`. Se arma con la misma conversión, así el ejemplo y la migración coinciden. La Home de ejemplo lo usa en el objeto `obj-widget-deportes`.

Por eso, sin datos guardados, la biblioteca de módulos arranca con ese módulo (estado `demo`), que se guarda con el primer cambio. Si la Portada guardada lo usa y falta en la biblioteca, se vuelve a sumar.

## Consecuencias

- Hay un solo bloque reutilizable, y se puede colocar en Portada, en las notas y en las secciones.
- Lo que el widget hacía y el módulo todavía no hace:
  - un widget podía tener **varias regiones con objetos de distinto tipo**: el módulo lo aproxima con su grilla de 12 columnas;
  - un widget podía tener **varios automáticos con criterios distintos**: el módulo tiene una sola selección, y las notas de los demás automáticos se pierden. Se puede fijar notas a mano o colocar otro módulo al lado.
- Las notas de un ex widget ya no se arrastran en Modo Contenido: se eligen en el editor del módulo.
- Un respaldo exportado antes de este cambio (Portada v6 con widgets) que se importe desde Respaldo de datos se convierte en el siguiente arranque.

## Pendiente

- Varias selecciones dentro de un mismo módulo, si hace falta recuperar los widgets con varios automáticos.
- Revisar con el usuario los ex widgets convertidos: el informe dice qué quedó afuera.
