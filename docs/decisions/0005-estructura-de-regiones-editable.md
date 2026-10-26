# ADR 0005: estructura de regiones editable por template (12 columnas)

- Estado: aceptada
- Fecha: 2026-10-12
- Pedido: “que cuando armo un template pueda ajustar las regiones igual a la forma que se hace la grilla”.

## Contexto

Hasta el esquema 4, las regiones de un template salían de cuatro **plantillas fijas** (8+4, 6+3+3, 6+6, 12), todas de una sola fila. Eso respetaba la documentación pública de Thinkindot: las regiones las define desarrollo, tienen ancho fijo y alto variable, y no se crean desde el panel.

El usuario pidió poder ajustarlas visualmente, igual que en el editor de layout de los bloques en grilla (ADR 0004).

## Decisión

1. **Cada template guarda su estructura** (`Template.regionLayout`). Cada región tiene `id`, `name`, columna `x`, fila `y`, ancho `span` (1–12) y alto `h` (1–6 filas de la estructura).
   - `plantillaId` pasa a indicar de qué plantilla partió, o `personalizada` si se editó a mano.
   - Todas las vistas leen la estructura con `templateRegions(template)` (`regionLayout.ts`).
   - El esquema sube a **v5**. La migración copia en cada template la estructura de su plantilla.
2. **Las plantillas pasan a ser puntos de partida.** Están las cuatro originales y tres nuevas: cabecera + 8+4, dos regiones apiladas con un lateral de dos filas, y 4+4+4. Las plantillas reutilizan los ids `principal` y `secundaria`, para que al cambiar de una a otra los objetos se queden en su región.
3. **El alto de una región** indica cuántas filas de la estructura ocupa. La altura real sigue dependiendo del contenido (alto variable, como en el original). En pantalla es una grilla CSS de 12 columnas con filas automáticas. Por debajo de 1024 px, las regiones se apilan en orden de lectura.
4. **Editor de estructura en Modo Template** (*Editar estructura de regiones*):
   - Usa la misma grilla Gridstack genérica que el editor de layout (`GridCanvas.tsx`): mover, cambiar el ancho por los costados y el alto por el borde inferior, guías de columnas e indicador “8/12 · col 1–8 · alto 1”.
   - **Reemplaza a las grillas de objetos mientras está abierto**, así nunca hay grillas anidadas (mismo criterio que ADR 0004).
5. **Reglas, validadas en el editor y en el reducer** (`setRegionLayout`):
   - las regiones no se superponen y quedan dentro de las 12 columnas;
   - hay al menos una región y todas tienen nombre;
   - **una región no puede ser más angosta que lo que necesitan sus objetos** (por ejemplo, 6 columnas si tiene un carrusel). Gridstack lo impide al arrastrar (`gs-min-w`) y el reducer lo vuelve a verificar;
   - al eliminar una región, o al aplicar una plantilla que no la tiene, sus objetos pasan a la primera región, en orden de lectura, donde entren. Si no entran en ninguna, el cambio se rechaza.
6. **Deshacer cambios** de la estructura vuelve a lo guardado, incluida la ubicación de los objetos. Se guarda con el *Guardar* de Portada.

## Consecuencias

- ✅ Se pueden armar estructuras de varias filas (cabecera a todo el ancho, laterales altos, franjas), además de las columnas fijas.
- ✅ El Modo Contenido, el Modo Template, la vista previa y los widgets incrustados muestran la misma estructura.
- ⚠️ **Se aparta del producto documentado**, donde las regiones las define desarrollo. Lo pidió el usuario y queda registrado en `assumptions.md` como propuesta propia.
- ⚠️ Como antes, la estructura es del template: si varias páginas lo usan, el cambio las afecta a todas (el editor lo avisa).
- ⚠️ Puede haber huecos dentro de una fila de la estructura: se informan, no se bloquean.
