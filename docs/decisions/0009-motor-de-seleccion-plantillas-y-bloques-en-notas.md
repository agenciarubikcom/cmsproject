# ADR 0009: motor de selección de contenidos, plantillas por tipo y bloques dentro de las notas

- Estado: aceptada
- Fecha: 2026-10-12
- Sprint: “Plantillas, regiones y bloques dinámicos”

## Contexto

La estructura plantilla → regiones → bloques ya existía:
- templates con regiones editables (ADR 0005);
- objetos ordenables por región;
- páginas que comparten template.

La selección de noticias, en cambio, era limitada: manual, o automática por una sola sección. Las grillas eran siempre manuales y las notas no podían insertar bloques. El pedido es un motor único de selección (manual, automático y mixto, con inclusiones, exclusiones, ANY/ALL, orden y límite), reutilizable en grillas, otros bloques y bloques dentro de notas, más excepciones por página que no toquen el template compartido.

## Decisión

### 1. Un solo motor, sin interfaz (`contenidos/selection.ts`)

`selectNotes(notes, config, { pinned, context, liveOnlyPinned })` decide **qué** noticias muestra un bloque. Cómo se presentan queda a cargo de cada bloque.

- **Modos:**
  - **manual:** las fijadas, en su orden;
  - **automático:** las que cumplen los filtros;
  - **mixto:** primero las fijadas (en su orden) y después las automáticas hasta el límite, sin duplicados.
- **Inclusiones:** autores, secciones y tags, con varios valores cada uno. Un criterio vacío no restringe.
  - Autor y sección son únicos por noticia, así que con varios valores siempre es “alguno”.
  - Los tags tienen **ANY** (alguno) o **ALL** (todos).
- **Exclusiones:** autores, secciones y tags. **Siempre ganan** sobre las inclusiones.
  - En **mixto** también se aplican a las fijadas, salvo que se marque la **excepción editorial** (`pinnedIgnoreExclusions`).
  - Las fijadas que no se muestran se informan con su motivo.
  - En **manual** no se aplican: lo elegido manda.
- **Orden de las automáticas:** publicación (más recientes o más antiguas primero) o actualización. No hay “prioridad editorial” porque el modelo de noticias no tiene ese dato: no se inventó.
- **Cantidad y desplazamiento:** el límite se respeta en todos los modos.
- **Elegibilidad:** las automáticas son solo publicadas, o programadas cuya fecha ya pasó (`isLive`).
  - En el **editor**, las fijadas se muestran aunque no estén publicadas, para poder corregirlas.
  - En la **vista del sitio** (`liveOnlyPinned`), no se muestran.
- **Contexto:** el valor especial `@contexto` significa “la de la página o la nota”.
  - En Portada es la sección de la página; reemplaza al viejo “sección de la página”.
  - En una nota es su sección, su autor o sus tags. La propia nota nunca se muestra.
  - Si el contexto no tiene el dato, el criterio no da resultados: no se amplía en silencio a “todas”.
- **Robustez:**
  - campos ausentes se tratan como vacíos;
  - la comparación no distingue mayúsculas;
  - las noticias nunca se modifican;
  - sin resultados no hay errores.
- **Actualización:** los resultados se calculan en cada render con las noticias actuales, así que siguen los cambios de contenido y metadatos.

### 2. Portada: los objetos usan el motor (`portada/objectSelection.ts`)

- **Modelo:** `ObjectSource` suma `'mixta'`. Los filtros nuevos van en `PortadaObject.selection` (inclusiones, exclusiones, ANY/ALL, orden, excepción). Modo, cantidad y desplazamiento siguen en `source`, `count` y `offset`.
- **Compatibilidad sin migración:** si un objeto no tiene `selection`, se toma de los campos viejos `section` y `order` (`legacySelection`). El documento guardado sigue siendo válido y no cambia la versión de esquema.
- **`resolveItems`:** usa el motor en todos los objetos de noticias. La vista previa de Portada pasa `site: true`: solo publicadas y nunca más que el límite.
- **Grillas automáticas o mixtas:**
  - las fijadas conservan su celda;
  - las automáticas ocupan el primer lugar libre (4 columnas), en orden (`appendGridItem`);
  - el editor de layout ubica las fijadas y muestra el resultado completo con las automáticas, en modo de solo lectura;
  - el diseño de la grilla (ADR 0007) no cambia.
- **Configuración particular por página:** `Page.selectionOverrides[objectId]` reemplaza modo, cantidad, desplazamiento y filtros **solo en esa página**.
  - Se elige en el editor del objeto (“Del template” o “Particular de esta página”) y la tarjeta muestra la marca *particular*.
  - Volver a “Del template” la borra.
  - El template compartido nunca se modifica sin querer.
- **Tipo de página del template:** `Template.pageType` puede ser portada, sección, tag, autor, artículo o landing. Los templates anteriores se toman como “portada”. Orienta a quien edita; no cambia el render.

### 3. Bloques dentro de una nota (`contenidos/embeds.ts`)

- **Modelo:** `Note.embeds[]` (opcional). Cada bloque tiene id estable, tipo, título, “después del párrafo N”, configuración de selección, fijadas y, para banner, la posición.
  - El cuerpo (`body`, JSON de TipTap) **no se toca**: los bloques no se insertan en el texto.
- **Tipos:** relacionadas (tags de la nota), últimas de la misma sección, otras del mismo autor, noticias con tags elegidos y banner (posición del módulo Banners).
  - Los de noticias usan el mismo motor; solo cambian los valores iniciales.
  - Encuesta, trivia, galería y video no se ofrecen: el CMS todavía no tiene esos contenidos.
- **Ubicación:** después del párrafo N de primer nivel (0 = al inicio). Si la nota tiene menos párrafos, va al final. Con varios en el mismo lugar, se respeta el orden de la lista. `RichTextView` los dibuja en esos lugares sin modificar el documento.
- **Normalización al abrir:** ids únicos, tipos válidos, valores completos y como máximo 8. Reabrir, editar o guardar no duplica bloques.

## Consecuencias

- ✅ Un único lugar para las reglas de selección, probado aparte: 28 pruebas unitarias y 36 de punta a punta.
- ✅ Los datos anteriores funcionan sin migración. Las pruebas previas pasan; solo hubo que adaptar una prueba de Portada al formulario nuevo.
- ⚠️ La “prioridad editorial” no existe hasta que el modelo de noticias la tenga.
- ⚠️ En las grillas, las automáticas usan un tamaño fijo (4 columnas). Elegir el tamaño de cada lugar automático queda pendiente.
- ⚠️ En tablet y móvil “personalizado”, las automáticas no tienen celda propia y caen al apilado.
- ⚠️ Las páginas de tag y de autor todavía no existen como páginas: el tipo de template las prepara.

## Addendum (2026-10-12): insertar en el cursor, completar y enlaces

Pedidos después de probar la primera versión.

- **“Pido 10 y trae 1”:** el motor funcionaba bien. “Relacionadas” solo trae noticias publicadas que comparten un tag con la nota, y en los datos de demo a veces hay una sola.
  - El resultado del panel ahora dice “N de M” y explica por qué faltan.
  - Se agregó al motor `fillWithLatest` (opcional, desactivado por defecto): si los filtros no alcanzan, completa con las últimas publicadas. Respeta las exclusiones y no aplica al modo manual.
  - Las que se suman así se marcan (`filler`) y se ven como *para completar*. En Portada se guarda en `ObjectSelection.fillWithLatest` (opcional).
- **Enlaces:** cada noticia de un bloque insertado es un enlace. En el CMS lleva a la vista previa de esa noticia.
- **Insertar en el cursor:** `NoteEmbed.placement` puede ser `'parrafo'` (lo de antes) o `'texto'`. Las notas anteriores se leen como `'parrafo'`.
  - **Cambio respecto de la decisión original:** con `'texto'`, en el cuerpo queda una marca: un nodo TipTap `noteEmbed` atómico, con solo `attrs.id`. La configuración sigue en `Note.embeds` y el texto editorial no cambia.
  - La marca **nunca parte un párrafo**: va después del párrafo del cursor, o antes si el cursor está al principio. Si el párrafo está vacío, lo reemplaza.
  - Se arrastra para moverla y se borra como cualquier elemento. Desde el panel se puede mover al cursor o pasar a “después del párrafo”, lo que quita la marca (`removeAnchors`).
  - `RichTextView` dibuja el bloque donde está la marca, una sola vez por id. Una marca sin bloque no muestra nada, y en el editor se señala para borrarla.
  - Si el panel quita una marca del documento, el editor carga el cuerpo nuevo: compara contra el último documento que emitió, así que no hay bucles.
