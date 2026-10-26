# ADR 0020: diseño de secciones y plantilla de cada categoría

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-18
- **Relacionadas:** ADR 0010 (diseño de notas), 0012 (categorías), 0019 (módulos reutilizables).

## Contexto

El usuario pidió: “Las categorías son secciones. Me gustaría tener un diseñador de secciones similar al diseño de notas y, en la categoría, poder seleccionar la plantilla a utilizar.” También aclaró que “la portada es la página de inicio (home); las categorías son secciones”.

Hoy Portada tiene, además de la Home, cinco páginas de sección (Ciudad, Economía, Ciencia, Cultura y Deportes), armadas a mano. Al consultarle qué hacer con ellas, el usuario eligió **“No tocarlas todavía”**: siguen en Portada como hasta ahora y se decide después.

Para la herencia eligió: una subcategoría usa la plantilla de su categoría superior; si ninguna eligió, la predeterminada.

## Decisión

### Mismo motor que Diseño de notas

Una plantilla de sección es una `NoteTemplate` con `pageType: 'seccion'`. Vive en la misma colección (`redaccion-cms.note-templates.v1`) y se edita con el mismo editor visual: regiones, columnas, elementos y estilos con herencia, deshacer, revisión y vista por tamaño de pantalla. Lo que cambia es:

- el **catálogo**: cada tipo declara en qué plantillas se usa (`pages`, con `catalogFor` y `allowedIn`). Al normalizar, un elemento de nota en una plantilla de sección (o al revés) se descarta;
- el **ejemplo**: una sección real (categoría) en lugar de una nota;
- la **ruta**: `/disenos-secciones` (listado) y `/disenos-secciones/:id` (editor). Una plantilla abierta desde la ruta de la otra clase redirige a la suya;
- el **dibujo**: `NoteTemplateView` recibe `note` o `section`. Sigue siendo el único componente de presentación.

### Elementos de una sección

| Elemento | Qué muestra |
|---|---|
| Encabezado de la sección (`seccion-encabezado`) | Nombre (h1, con los estilos de título), descripción, imagen, ubicación (secciones superiores) y subsecciones como enlaces. Todo sale de la categoría. |
| Noticias de la sección (`seccion-listado`) | Las publicadas de la categoría, con o sin sus subsecciones, de la más reciente a la más antigua, con el **motor de selección** (`selectNotes`, ADR 0009). Lista o tarjetas (2 a 4 por fila, menos en columnas angostas, tablet y móvil); noticias por tanda; saltear las primeras; imagen, bajada, fecha y autor; botón **“Ver más”**. |
| Banner, módulo reutilizable | Los mismos de las notas. El módulo usa como contexto la categoría de la sección (“la del lugar”). |
| Cabecera y pie del sitio, separador, espacio | Los mismos de las notas. |

No se ofrecen en una sección los elementos que necesitan una nota (título, cuerpo, metadatos, imagen principal, tags) ni la “Lista de noticias” de las notas, porque esta toma su contexto de una nota.

### Datos

- **Esquema 3** de las plantillas, con `defaultSectionId`: la predeterminada de secciones, siempre activa y que no se puede eliminar.
- **Datos guardados antes** (esquema 2, sin plantillas de sección): al leerlos se suman las dos plantillas iniciales (“Sección estándar” y “Sección en tarjetas”). Las de nota no cambian.
- Las predeterminadas se validan por clase: una nota nunca usa una plantilla de sección (`templateFor`) ni puede elegirla, y una categoría nunca usa una de nota.
- `Category.templateId` es opcional y se normaliza al leer (sin migración de Categorías).

### Plantilla de cada sección (`resolveSectionTemplate`, pura)

1. La que eligió la categoría, si existe, es de sección y está activa.
2. Si no, la de la categoría superior más cercana que haya elegido una (“heredada de X”).
3. Si ninguna eligió, la predeterminada de secciones.

Corta a los 32 niveles, así que un ciclo en datos alterados no lo cuelga. Desactivar o eliminar una plantilla elegida no rompe nada: esa sección vuelve a la heredada o a la predeterminada.

### Pantallas

- **Diseño de secciones** (`/disenos-secciones`): tarjetas con la cantidad de secciones que usan cada plantilla (elegida, heredada o predeterminada), enlace para verla en una sección, editar, duplicar, activar o desactivar, usar como predeterminada y eliminar (con aviso de qué categorías la eligieron).
- **Categorías:** el formulario tiene “Plantilla de la sección”. La opción vacía dice qué se heredaría (“Heredar: X (de Deportes)” o “(predeterminada)”). La tabla tiene la columna “Plantilla” (elegida, heredada de X o predeterminada) y el ojo “Ver la sección”.
- **Vista previa de una sección** (`/categorias/:id/vista-previa`): la página con su plantilla, indica de dónde salió, se ve a ancho disponible o en escritorio, tablet y móvil, y enlaza al editor de la plantilla. Los enlaces de las subsecciones y de las notas llevan a sus vistas previas.

Permiso: el mismo `disenos.gestionar`, ahora “Diseño de notas y secciones”. La vista previa la ve quien gestiona categorías o diseños.

## Consecuencias

- Una sección del sitio tiene una página automática sin armarla a mano: alcanza con elegir su plantilla, o heredarla.
- Hay **dos formas de ver una sección** mientras no se decida qué hacer con las páginas de sección de Portada: la página armada a mano en Portada y la página automática de la categoría. Este prototipo no tiene sitio público, así que no hay una regla de cuál se publica. Cuando se decida, las opciones son:
  - quitar las páginas de sección de Portada, con una copia previa y pasando sus enlaces a la sección;
  - dejar que la página de Portada, si existe, mande sobre la plantilla.
- Los módulos reutilizables colocados en una plantilla de sección se listan en el módulo como “Diseño de secciones · …”.

## Pendiente

- Decidir el destino de las páginas de sección de Portada (ver Consecuencias).
- Paginación por número de página (hoy “Ver más”), orden alternativo y una pieza “destacada” propia de la sección.
- URLs públicas (`/seccion/<slug>`) cuando haya sitio público.
- Plantillas para tags y autores con el mismo motor.
