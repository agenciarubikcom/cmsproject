# ADR 0042: grilla y diseño reutilizable en plantillas de notas y secciones

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-11-01
- **Relacionadas:** ADR 0004 (bloques en grilla), 0007 (diseño de encabezado y sponsor), 0010 (plantillas de notas), 0019 (módulos reutilizables), 0020 (diseño de secciones), 0034 (fondos a todo el ancho).

## Contexto

El editor de plantillas de notas y de secciones resolvía la composición solo con regiones de columnas (`TemplateRegion.columns`). Eso alcanzaba para disposiciones lineales, pero se quedaba corto frente a necesidades editoriales donde una misma región necesitaba:

- distribuir bloques en una grilla libre;
- conservar varias pilas de elementos dentro de una misma región;
- reutilizar el mismo panel de diseño visual ya existente en los módulos reutilizables;
- seguir permitiendo arrastrar elementos desde el catálogo sobre el lienzo de la plantilla.

Ya existía un sistema probado para esto en Portada y en Módulos: layout en 12 columnas (`GridCell`, `TileLayout`, `BlockLayoutConfig`) y diseño desacoplado (`BlockDesign`).

## Decisión

Cada región de una plantilla puede operar en dos modos:

- `columnas`: comportamiento histórico;
- `grilla`: la región pasa a usar celdas posicionables y el panel completo de diseño reutilizado de los módulos.

### Modelo

`TemplateRegion` se amplía de forma aditiva con:

- `mode?: 'columnas' | 'grilla'`
- `grid?: { cells, config, design }`

Donde:

- `cells` es una colección de `RegionCell { id, layout, elements }`
- `layout` reutiliza `TileLayout`
- `config` reutiliza `BlockLayoutConfig`
- `design` reutiliza `BlockDesign`

La versión del esquema sube a **4**. La normalización:

- conserva plantillas antiguas en modo columnas;
- valida ids, elementos y estilos como antes;
- normaliza la grilla con las mismas reglas base de Portada/Módulos;
- si una región guardada en grilla no trae celdas válidas, arma una base inicial a partir de sus columnas existentes.

### Render

Una región en modo grilla se dibuja con:

- `BlockFrame` para colores, encabezado, sponsor y responsive;
- `GridCellsView` para ubicar cada celda;
- la misma pila de `ElementContent` dentro de cada celda.

Así la región hereda el lenguaje visual de las grillas existentes sin duplicar componentes.

### Edición

En el panel de propiedades de una región aparece el selector:

- `Columnas`
- `Grilla`

En modo grilla:

- se puede aplicar una plantilla de distribución inicial;
- se pueden agregar y quitar celdas;
- cada celda expone posición y tamaño base en escritorio;
- el editor reutiliza `BlockDesignPanel` para Encabezado, Sponsor, Diseño y Responsive;
- las celdas del lienzo siguen siendo zonas válidas para soltar elementos desde el catálogo.

## Consecuencias

- Las plantillas ganan la misma flexibilidad estructural y visual que los módulos reutilizables.
- El cambio es aditivo: una plantilla vieja sigue funcionando sin migración manual.
- Los recorridos que antes asumían `regions -> columns -> elements` pasan a usar contenedores genéricos para cubrir columnas y celdas.
- El costo de mantenimiento baja porque la lógica de layout y diseño se reutiliza en lugar de duplicarse.

## Limitaciones

- La edición detallada de la grilla se apoya en controles de propiedades de la región; no introduce un segundo modelo visual aparte.
- Al cambiar una región de grilla a columnas, el contenido vuelve a una única columna en orden de lectura para no perder elementos.
