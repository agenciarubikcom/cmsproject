# ADR 0034: fondos a todo el ancho de la pantalla y anchos de lectura libres

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-26
- **Relacionadas:** ADR 0006 (General), 0007 (diseño de los bloques en grilla), 0010 (plantillas de notas), 0026 (sitio).

## Contexto

El usuario pidió:

- «que el cabezal cuando tiene color, el ancho sea completo y el contenedor se mantenga, lo mismo con los módulos y el footer»;
- que el ancho máximo del cuerpo de las notas pudiera ser 1440 px («quizás estaría bien poder tener un campo para poner el ancho que quiera»).

Todo el sitio está dentro del contenedor de General (`--site-container`), así que los fondos se cortaban en ese ancho. El campo del ancho del cuerpo ya existía, pero con tope en 1200 px.

## Decisión

### Fondos hasta los bordes

- **Técnica:** la clase `site-bleed` (`src/index.css`) pinta el fondo hasta los bordes de la pantalla con una sombra del mismo color (`--bleed`), recortada arriba y abajo (`clip-path`).
  - El contenido sigue en el contenedor.
  - No cambia la disposición ni genera scroll horizontal.
  - Solo rige dentro de `.site-root` (`SiteFrame`), así que las vistas previas del panel quedan en su lienzo.
- **Dónde se aplica:**
  - **Cabecera, navegación y pie** del sitio (`SiteChrome`), siempre.
  - **Bloques en grilla de Portada y módulos en grilla** con color de fondo, cuando ocupan todo el ancho de la página (región de 12 columnas). En una columna angosta, el fondo taparía la de al lado.
    - Opción del diseño del bloque: «Fondo a todo el ancho de la pantalla» (`BlockAppearance.fullBleed`), activada por defecto. Es un campo opcional que se normaliza al leer.
  - **Regiones «a todo el ancho» de las plantillas de notas y secciones:** antes se cortaban en el contenedor; ahora llegan al borde.
- **Inferido:** en tablet y celular las regiones de Portada se apilan, pero el fondo hasta el borde se decide por el ancho en escritorio. Un bloque en una columna angosta no lo lleva en ningún tamaño.

### Anchos

- **General › Layout › «Ancho máximo del cuerpo de las notas»:** ahora acepta hasta 2400 px. La validación de siempre le impide superar el ancho del contenedor.
- **Editor de plantillas:** el «Ancho de lectura» (antes, hasta 1000 px) y el «Ancho del contenedor» (antes, hasta 1600 px) también llegan a 2400 px.

## Verificación

- **Confirmado, en el sitio con una pantalla de 1900 px:**
  - cabecera, navegación y pie miden 1440 px (el contenedor) y su fondo llega a los bordes, con sus colores;
  - no hay scroll horizontal;
  - de los 3 bloques con color de la portada, los 2 que ocupan todo el ancho llevan el fondo hasta el borde, y el de una columna, no.
- **Pruebas, lint y build:** pasan.
- **Para hacer en el panel:** para llevar el cuerpo de las notas a 1440 px, cambiá el campo en General › Layout. En la base local está en 1200 y el contenedor, en 1440.
