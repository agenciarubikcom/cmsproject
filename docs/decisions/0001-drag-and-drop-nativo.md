# ADR 0001 — Drag and drop nativo en lugar de Gridstack para Portada

- Estado: aceptada (sprint 1); reemplazada parcialmente por la [ADR 0002](0002-gridstack-en-modo-template.md) para Modo Template.
- Fecha: 2026-10-11

## Contexto

La especificación propone Gridstack.js para el drag and drop “cuando sea adecuado” y pide evaluar su compatibilidad con React y con el modelo de regiones antes de adoptarlo.

Según la documentación pública, las regiones son **columnas de ancho fijo y alto variable** definidas por el template, y cada región apila objetos verticalmente. El editor no debe permitir cambiar libremente la estructura.

## Evaluación

- Gridstack resuelve grillas 2D con posición (x, y) y tamaño (w, h) libres y redimensionables. Eso es justo lo que el modelo **no** debe permitir.
- Para usarlo habría que bloquear el redimensionado y el movimiento horizontal, sincronizar su estado interno con React y anidar grillas (región → objeto → notas). Se agrega complejidad sin ganar funcionalidad.
- Las operaciones necesarias son listas ordenadas: reordenar, mover entre listas compatibles e insertar desde una paleta. La API nativa de HTML5 (`draggable`, `dragover`, `drop`) las cubre sin dependencias.

## Decisión

Usar drag and drop nativo con un hook propio (`useDropList` en `src/features/portada/dnd.tsx`) para:

- objetos dentro de regiones y entre regiones compatibles;
- notas dentro de objetos, entre objetos y desde el panel Contenidos;
- objetos nuevos desde el Administrador de objetos (Modo Template).

Gridstack no se instaló. Si en el futuro hace falta una grilla libre (por ejemplo, un dashboard de reportes), puede incorporarse en ese módulo.

## Consecuencias

- Sin dependencias extra y con control total de reglas y validaciones.
- El arrastre nativo no funciona en pantallas táctiles. Si se necesita soporte móvil, evaluar `@dnd-kit` en vez de Gridstack.
- Para teclado hay alternativas: *Subir* y *Bajar* en el menú del objeto, y reordenar en la pestaña Notas del editor.
