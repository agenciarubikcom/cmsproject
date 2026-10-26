# ADR 0035: páginas de tags y de autores con plantilla de sección, y fondos a todo el ancho en columnas angostas

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-26
- **Relacionadas:** ADR 0020 (Diseño de secciones), 0030 (tags, autores y búsqueda), 0034 (fondos a todo el ancho), 0026 (tamaño de pantalla por CSS).

## Contexto

El usuario eligió de los pendientes:

- «Un diseño propio para las páginas de tags y de autor.»
- «Fondo a todo el ancho también para bloques en columnas angostas cuando, en el celular, ocupan toda la pantalla.»

Hasta ahora, las páginas de tags y de autores eran un listado fijo, sin el diseño del medio.

## Decisión

### Tags y autores con plantilla de sección

- **Qué usan:** las páginas `/tag/…` y `/autor/…` se dibujan con una plantilla de **Diseño de secciones** (`NoteTemplateView` con `section`), como una sección. Así tienen cabecera, encabezado, listado, módulos, banners y pie, con el mismo editor.
- **Cómo funciona (`listingSubject`, `section.ts`):**
  - un tag o un autor se presenta como una «sección» equivalente: nombre, descripción (la del tag o la bio del autor) e imagen (la del tag), sin superiores ni subsecciones;
  - el listado (`sectionListSelection`) filtra por ese tag o esa firma con el motor de selección, en lugar de por categoría;
  - el encabezado agrega una marca «Tag» o «Autor».
- **Qué plantilla usan:**
  - en **Diseño de secciones**, el recuadro «Páginas de tags y de autores» elige una plantilla para cada uno;
  - se guarda en `NoteTemplatesData.tagTemplateId` y `authorTemplateId`, campos opcionales que se normalizan al leer (solo plantillas de sección);
  - vacío, o una plantilla inactiva, usa la predeterminada de secciones (`listingTemplate`).
- **Paginación:** sigue la del listado de la plantilla («Ver más» y cantidad por tanda). Se quitó la de `?pagina=` de estas páginas; queda solo en la búsqueda, que conserva su listado simple.
- **Sin cambios:** los 404 (tag inexistente o inactivo, o sin noticias publicadas; autor sin noticias), el mapa del sitio y las direcciones.

### Fondo a todo el ancho en columnas angostas

- **Por tamaño de pantalla:** «ocupa todo el ancho de la página» pasa a decidirse en cada tamaño (`fullWidth: PerViewport<boolean>`):
  - una región de 12 columnas ocupa todo el ancho siempre;
  - una angosta, solo en tablet y en celular, donde las regiones se apilan.
- **CSS:** `bleedClasses` usa `site-bleed` si es en todos los tamaños y, si no, `rb-bleed-<tamaño>`, cuyas reglas arma `responsiveCss` con los cortes de General. Solo dentro de `.site-root`.

## Verificación

- **Confirmado, en el sitio:**
  - con 1500 px, el bloque con color de una columna angosta no lleva el fondo hasta el borde, y los de ancho completo sí;
  - con 375 px, los tres lo llevan, sin scroll horizontal;
  - `/tag/valdemora` (10 noticias) y `/autor/diego-saravia-demo` (5) se dibujan con la plantilla `st-estandar`, con cabecera, encabezado y pie, sin errores de hidratación.
- **Pruebas:** `tests/unit/siteListings.test.ts` cubre el listado filtrado por tag y por autor, la elección de plantilla y las clases por tamaño.
- **Sin probar en el navegador:** el recuadro de Diseño de secciones del panel, porque requiere iniciar sesión.
