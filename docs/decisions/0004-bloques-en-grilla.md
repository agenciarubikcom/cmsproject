# ADR 0004: bloques en grilla de 12 columnas con un editor de layout propio

- Estado: aceptada
- Fecha: 2026-10-12
- Sprint: “Editor visual de layouts editoriales con Gridstack”

## Contexto

El sprint pide diseñar visualmente la distribución de las noticias **dentro** de un bloque, en una grilla de 12 columnas, con estos requisitos:
- drag and drop y redimensionamiento;
- plantillas de distribución;
- configuración por noticia;
- variantes para escritorio, tablet y móvil;
- persistencia.

Ya existía Gridstack en Modo Template (ADR 0002): una grilla de una columna por región, para ordenar objetos.

## Decisión

1. **Tipo de objeto nuevo `grilla` (“Bloque en grilla”).** Los tipos existentes (destacado, listado, últimas, carrusel) no cambian. Un objeto puede convertirse en grilla desde su editor: sus notas reciben una posición libre.
2. **El layout es de la página, no del template**, igual que las notas asignadas. Se guarda en el documento de Portada:
   - **Cada elemento** (`PortadaItem` en `page.assignments[objectId]`) tiene:
     - `id` propio: una noticia puede repetirse al duplicar;
     - `layout`: celda de escritorio `{x, y, w, h}`, celdas opcionales de tablet y móvil, variante, proporción de imagen y visibilidad de imagen, título, bajada y sección.
   - **El orden del arreglo** es el orden de lectura en escritorio (fila y después columna).
   - **La configuración del bloque** (`page.blockLayouts[objectId]`) guarda la plantilla elegida, la inicial (para *Restaurar*) y el modo de tablet y de móvil.
   - El esquema sube a **v4**. La migración agrega el bloque de ejemplo a la Home.
3. **12 columnas en los tres tamaños.** Tablet y móvil tienen tres modos:
   - *igual que escritorio*;
   - *apilado*: una por fila;
   - *personalizado*: celdas propias.

   Las celdas de cada tamaño se validan por separado. Si una configuración de tablet o móvil es inválida, se muestra apilada y se avisa; **escritorio nunca se ve afectado**.
4. **Un editor de layout en una pantalla propia** (`/portada/layout?pagina=…&bloque=…`), con **una sola grilla Gridstack de 12 columnas**:
   - **No se anida dentro de la grilla del template.** Así, arrastrar una noticia no puede mover objetos ni regiones del template padre, y no hay que coordinar eventos entre grillas anidadas. En Modo Contenido, el bloque se muestra con CSS grid, sin Gridstack.
   - Gridstack funciona en modo `top` (gravedad hacia arriba), con asas de redimensionar `e, w, s, se` siempre visibles, sin aceptar elementos externos, con ancho mínimo 1 y alto máximo 8.
5. **React sigue siendo la fuente de verdad**, igual que en ADR 0002:
   - Al terminar cada gesto (evento `change`), se leen las celdas y el editor arma el layout con funciones puras (`blockLayout.ts`).
   - El reducer lo vuelve a validar (`setBlockLayout`: ids únicos, capacidad, celdas enteras dentro de las 12 columnas y sin solapamientos) y la grilla se monta de nuevo desde el estado.
   - Durante el gesto, el indicador de ancho se actualiza con el evento `drag/resize`, sin escribir en el store.
6. **Las ediciones desde el panel** (ancho, alto, columna, fila, *Antes/Después*) usan `resolveCollisions`: ubica la celda pedida, baja las que chocan y compacta. Es la misma regla que aplica Gridstack, así el teclado y el mouse dan resultados equivalentes.
7. **La vista previa** usa CSS grid con variables `--d-*`, `--t-*` y `--m-*` por tarjeta, y media queries de 600 y 1024 px. El editor fuerza un tamaño concreto con estilos en línea.

## Alternativas descartadas

- **Grilla de Gridstack anidada dentro del objeto en Modo Template**: más frágil (eventos de arrastre que se propagan al padre, `acceptWidgets` cruzados) y mezclaría estructura (template) con contenido (notas de la página).
- **Cambiar la cantidad de columnas por tamaño** (por ejemplo, 6 en tablet): Gridstack lo permite, pero obliga a convertir posiciones entre grillas distintas. Con 12 columnas en todos los tamaños, las mismas reglas valen para todos.
- **Otra librería** (react-grid-layout, dnd-kit): no hizo falta. Gridstack resolvió de forma estable mover, redimensionar y ajustar a columnas enteras.

## Consecuencias

- ✅ Cumple los criterios: plantilla, redimensionar desde el borde, columnas enteras, nunca más de 12 por fila, agregar, quitar, duplicar, reordenar, guardar y restaurar al recargar, y tablet y móvil por separado.
- ✅ La presentación (variante, visibilidad) es del elemento: **no modifica la noticia original**.
- ⚠️ La grilla admite huecos (por ejemplo, una fila con 9 de 12 columnas). No se bloquea el guardado: se indica el uso de columnas por fila.
- ⚠️ El bloque en grilla es siempre de fuente manual.
- ⚠️ En la vista previa, las noticias no publicadas se ocultan y dejan su lugar vacío.
- ⚠️ El ancho simulado del lienzo de tablet (720 px) y móvil (380 px) es aproximado.
