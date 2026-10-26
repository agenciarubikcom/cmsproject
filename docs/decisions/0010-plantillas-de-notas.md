# ADR 0010: plantillas de notas y editor visual

- Estado: aceptada
- Fecha: 2026-10-12
- Sprint: “Editor visual de templates de notas”

## Contexto

La vista previa de una nota tenía un diseño fijo: volanta, título, bajada, autor, imagen, cuerpo y tags, uno debajo del otro, con los estilos de General. Las plantillas de Portada (ADR 0005) sirven para portadas, secciones y widgets, no para notas.

El pedido: plantillas reutilizables para la página de una nota, con:
- regiones y columnas;
- elementos ubicables;
- estilos de página, región y elemento con herencia;
- vista previa responsive;
- asignación a las notas, sin mezclar diseño y contenido.

## Decisión

### 1. Módulo propio: “Diseño de notas” (`features/notetemplates`)

- **Persistencia:** las plantillas viven en `NoteTemplatesRepository` (clave `redaccion-cms.note-templates.v1`), con el mismo patrón que Banners.
- **Separado de Portada:** las plantillas de Portada no se tocan.
- **Rutas:** `/disenos-notas` (listado) y `/disenos-notas/:id` (editor). En el menú, bajo Editorial.

### 2. Modelo: plantilla → regiones → columnas → elementos

- **Plantilla:** id, nombre, descripción, tipo `articulo`, activa, regiones, estilos de página y fechas.
- **Región:** de 1 a 3 columnas cuyos anchos suman 12. Tiene nombre, estilos, visibilidad por tamaño de pantalla y comportamiento en tablet (mantener o apilar). En móvil las columnas siempre se apilan, con el orden configurable.
- **Elemento:** una instancia de un tipo del catálogo, con id propio, configuración, estilos y visibilidad. Dos instancias nunca comparten configuración: duplicar hace una copia profunda con ids nuevos.
- **Catálogo:** solo elementos con datos o módulos reales detrás.
  - Contenido de la nota: volanta, título, bajada, autor y fechas, sección, tags, imagen principal y cuerpo. El cuerpo incluye sus bloques insertados (ADR 0009).
  - Módulos: listas de noticias (relacionadas, de la sección o del autor, con el motor de selección) y banner.
  - Estructura: cabecera y pie del sitio, separador y espacio.
  - **No se ofrecen** video, galería, encuesta, línea de tiempo ni HTML libre: el CMS todavía no tiene esos contenidos, y HTML libre no sería seguro.
- **Sin posicionamiento libre:** regiones y columnas en lugar de coordenadas absolutas, para que la adaptación a tablet y móvil sea predecible.
- **Normalización al leer** (`normalizeTemplate`):
  - ids únicos (los repetidos se reemplazan);
  - tipos desconocidos descartados;
  - colores solo HEX;
  - números dentro de rangos;
  - anchos de columnas reajustados a 12 (`fitSpans`).

  **Al guardar** también se normaliza, así lo guardado tiene siempre la misma forma que lo que se lee. “Cambios sin guardar” compara con `canonicalJson`, que no depende del orden de las claves.

### 3. Estilos: cascada de cinco niveles

1. **Valores base:** los de General (colores, fuentes, tamaños, anchos). Donde General no tiene un dato, un valor fijo del sistema (interlineado del título 1,25, bajada 18 px, metadatos 12 px y separaciones de 24 y 16 px).
2. **Plantilla** (`PageStyles`):
   - fondos de la página (fuera del contenedor) y del contenedor;
   - texto, texto secundario, enlaces, bordes y acento;
   - las cuatro fuentes;
   - tamaños e interlineados de título, bajada, cuerpo y metadatos;
   - anchos de lectura y del contenedor;
   - separaciones, margen lateral y alineación del título.
3. **Región:** fondo, texto, relleno, separación entre elementos, “fondo a todo el ancho” y “contenido a todo el ancho”.
4. **Elemento:** fondo, texto, letra, alineación, márgenes, relleno, borde y esquinas, solo los que tienen sentido para su tipo.
5. **Nota** (`Note.designOverrides.hiddenElements`): elementos de su plantilla que no se muestran en esa nota. Cambiar de plantilla descarta estos ajustes, porque se referían a otros elementos.

Cada nivel deja vacío lo que hereda:
- **En el editor:** cada campo dice “Hereda de General / Sistema / Plantilla / Región” o “Personalizado · heredar”, con un botón para volver a heredar.
- **Fondos independientes:** cambiar el fondo global no pisa los fondos propios de regiones o elementos.
- **Sin CSS libre:** los valores tipados se aplican como variables CSS controladas (`--site-*` y `--nt-*`) o como propiedades en línea.
- **Contraste:** se calcula con `lib/color.ts`. Si queda por debajo de 4,5:1, avisa en el campo y en la revisión antes de guardar, pero no lo impide: la decisión es editorial.

### 4. Un solo componente de presentación

`NoteTemplateView` dibuja una nota con una plantilla. Lo usan:
- la vista previa de la nota (Contenidos), que elige el tamaño de pantalla según su ancho;
- la vista previa del editor;
- el lienzo del editor, que solo agrega marcos de selección y zonas para soltar.

No hay dos implementaciones visuales distintas.

- **Elementos sin contenido:** en el sitio, si una nota no tiene volanta o imagen, no se muestran. En el editor aparecen como recuadros punteados que dicen qué falta.
- **Tamaños de letra en pantallas chicas:** una regla única, para no pedir un valor por tamaño. En tablet los mayores de 20 px quedan al 90 %, y en móvil al 80 %, con un mínimo.

### 5. Editor visual

- **Tres zonas:** catálogo, lienzo y propiedades. Arriba van nombre, estado, editar o vista previa, escritorio/tablet/móvil, deshacer y rehacer, revisión, duplicar, descartar y guardar.
- **Arrastre:** HTML5 nativo, como en Modo Contenido (ADR 0001).
  - Se puede arrastrar del catálogo al lugar exacto, reordenar y pasar de una columna a otra.
  - Sin mouse: clic en el catálogo agrega después de lo seleccionado. También hay flechas, “Mover a” y la lista de regiones del panel.
  - Supr quita el elemento seleccionado.
- **Deshacer y rehacer:** hasta 60 pasos. Los cambios seguidos de un mismo campo cuentan como uno. No hay historial de versiones.
- **Antes de guardar** hay una revisión:
  - sin nombre: es error y no deja guardar;
  - el resto son avisos que no impiden guardar: falta Cuerpo o Título, elementos únicos repetidos, regiones vacías u ocultas en todo tamaño, Cuerpo en columna angosta, banner sin posición o con posición borrada o desactivada, ancho de lectura mayor que el contenedor, contraste bajo.
- **Nota de ejemplo:** el diseño se ve con una nota real elegible. La plantilla no guarda ningún contenido.

### 6. Asignación a las notas

- **Referencia:** `Note.templateId` (opcional). Vacío, ausente o de una plantilla eliminada se muestra con la **predeterminada**. Las notas existentes quedan con “Nota estándar”, que reproduce el diseño anterior.
- **Cambiar de plantilla** solo cambia la referencia: el contenido no se toca.
- **Modificar una plantilla** cambia todas las notas que la usan, salvo sus ajustes propios.
- **Desactivar** una plantilla en uso pide confirmación. Las notas que la tienen la conservan con un aviso, y deja de ofrecerse a otras.
- **Eliminar** también pide confirmación y dice cuántas notas la usan. Esas notas pasan a la predeterminada.
- **La predeterminada** no se puede desactivar ni eliminar, y se puede cambiar.

### 7. Plantillas iniciales

Todas están armadas con elementos reales y son editables:
- Nota estándar (predeterminada);
- Imagen a ancho completo;
- Nota con columna lateral (8/4, con banner y listas);
- Análisis o entrevista (titular sobre fondo de color, tipografía serif).

## Consecuencias

- ✅ El diseño de las notas se configura sin tocar código, y el contenido sigue solo en las notas.
- ✅ Las notas existentes se ven igual que antes. Las pruebas anteriores de la vista previa pasan sin cambios; solo se ajustó una espera en una prueba de bloques.
- ⚠️ Los ajustes por nota son solo mostrar u ocultar elementos. No hay estilos por nota.
- ⚠️ No hay imagen de fondo ni tamaños de letra distintos por tamaño de pantalla: se usa la regla única.
- ⚠️ Las regiones se reordenan con flechas, no arrastrándolas.
- ⚠️ El sitio público todavía no existe. Cuando exista, tiene que usar `NoteTemplateView`.
