# ADR 0002: Gridstack en Modo Template, drag and drop nativo en Modo Contenido

- Estado: aceptada (sprint 2). Reemplaza parcialmente la [ADR 0001](0001-drag-and-drop-nativo.md).
- Fecha: 2026-10-11

## Contexto

En el sprint 2 se pidió aprovechar Gridstack “cuando corresponda, sin permitir disposiciones incompatibles con el template”. La ADR 0001 había descartado Gridstack para todo el editor. El motivo era que su modelo de grilla 2D libre (posición y tamaño) choca con regiones de ancho fijo definidas por el template.

## Análisis

| Pantalla | Qué se arrastra | ¿Encaja Gridstack? |
|---|---|---|
| Modo Template | Objetos dentro de regiones y entre regiones; objetos nuevos desde el Administrador de objetos | **Sí.** Las tarjetas tienen alto uniforme, y cada región puede ser una grilla de una columna. |
| Modo Contenido | Objetos de alto variable (incluyen sus notas) y notas dentro de objetos | **No.** Gridstack trabaja con filas de alto fijo y no tiene listas anidadas de notas. |

## Decisión

1. **Modo Template usa Gridstack 14** (`src/features/portada/TemplateGrid.tsx`):
   - Cada región es una grilla de **una sola columna** (`column: 1`) en modo `list`, sin redimensionar (`disableResize`). Los objetos solo se pueden apilar y reordenar; nadie puede crear columnas ni cambiar anchos.
   - `acceptWidgets` rechaza los tipos de objeto que no entran en el ancho de la región. Por ejemplo, el carrusel y el widget requieren 6/12 columnas o más.
   - El Administrador de objetos usa `GridStack.setupDragIn` para arrastrar objetos nuevos.
   - **React sigue siendo la fuente de verdad.** Tras cada arrastre, `TemplateLayoutProvider` lee la disposición de todas las grillas y envía una única acción `setTemplateLayout`. El reducer valida otra vez la compatibilidad y que no se pierdan objetos, y las grillas se vuelven a montar desde el estado (`key`). Así React y Gridstack nunca se disputan el DOM.
   - Modo Template se carga de forma diferida, así que Gridstack (~100 KB) no entra en el paquete inicial.
2. **Modo Contenido sigue con drag and drop nativo** (`useDropList`), como establecía la ADR 0001.
3. Las dos formas de mover objetos aplican la misma regla de compatibilidad (`isTypeAllowedInRegion`) y tienen la misma alternativa por teclado: menú del objeto → *Subir*, *Bajar*, *Mover a región…*.

## Consecuencias

- Mover objetos se resuelve con dos mecanismos distintos según el modo. Quedan documentados y comparten reglas y acciones del reducer.
- Volver a montar las grillas después de cada arrastre es imperceptible con las cantidades actuales de objetos (menos de 20 por región).
- **Pruebas automatizadas:** el gestor de drag de Playwright se cuelga con el arrastre externo de Gridstack (`setupDragIn`). Las pruebas envían los eventos de mouse directamente por CDP (`Input.dispatchMouseEvent`). En un navegador real funciona con normalidad.
- Gridstack admite pantallas táctiles en Modo Template; Modo Contenido sigue sin soporte táctil.
