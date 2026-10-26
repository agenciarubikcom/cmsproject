# ADR 0012: categorías y tags como entidades

- Estado: aceptada
- Fecha: 2026-10-12
- Especificación: `especificacion-categorias-tags-claude.md` (pedido del usuario)
- Relacionadas: ADR 0003 (Contenidos), 0009 (motor de selección), 0011 (multiempresa)

## Contexto

Hasta ahora la sección y las etiquetas de una nota eran textos (`Note.section`, `Note.tags`), con un catálogo fijo `SECTIONS` en el código. Portada filtraba por nombre y las páginas de sección guardaban el nombre. Esto trae varios problemas:
- no se puede renombrar sin romper filtros;
- “Educación” y “educacion” son dos cosas distintas;
- no hay jerarquía, imagen ni SEO;
- no hay forma de borrar o unificar con control.

La auditoría multiempresa (fase B) proponía pasar a entidades. Ese paso se hace ahora, sin backend.

## Decisión

### 1. Entidades y documento propio

- **Dónde viven:** `features/taxonomy`, en un documento `redaccion-cms.taxonomy.v1` (esquema 1: `{categories, tags, review}`), por medio (`tenantId`, ADR 0011).
- **Category:** id, nombre, slug único, descripción, imagen y texto alternativo, `parentId`, activa, orden, título y descripción SEO, fechas.
- **Tag:** lo mismo, sin padre, orden ni SEO.
- **Reglas:** son funciones puras en `model.ts`:
  - nombre obligatorio y no repetido (sin distinguir mayúsculas ni espacios);
  - slug único con formato `a-z0-9-`;
  - límites de largo;
  - jerarquía de hasta 3 niveles sin ciclos (`wouldCycle`, `descendantIds`).
- **Al leer lo guardado** (`normalizeTaxonomy`):
  - se corrigen ids repetidos, padres inexistentes y ciclos;
  - un slug repetido se renombra con sufijo y queda **para revisar**, nunca se fusiona solo;
  - las imágenes con esquemas peligrosos se descartan.
- **Imágenes:** se reutiliza `ImageInput` (PNG, JPEG, WebP o SVG sin scripts, hasta 300 KB, o una URL https), y se muestran solo con `<img>`.

### 2. La nota guarda ids; los nombres se derivan

- **Lo guardado:** `Note.categoryId` y `Note.tagIds` son la fuente de verdad.
- **Al leer:** `section` y `tags` se calculan con `withTaxonomyNames(note, index)`, para que vistas, vista previa y SEO sigan funcionando igual.
- **Al guardar:** `toStoredNote` los quita.
- **Esquema:** Contenidos pasa al esquema 2 (`StoredNote`).
- **Si falta la entidad:** un id sin entidad (borrada en otra pestaña, por ejemplo) se ignora al mostrar, pero se conserva.

### 3. Activa / inactiva

- **Inactiva:** deja de ofrecerse para asignar (selectores de la nota, del listado y de Portada).
- **No rompe nada:** las notas que ya la tienen la conservan y siguen mostrándose. En los selectores aparece marcada “(inactiva)” cuando es el valor actual.
- **Es el camino recomendado** cuando algo está en uso fuera de las notas.

### 4. Eliminar y unificar sin pérdidas silenciosas

- **Notas asociadas:**
  - en una categoría, hay que elegir a cuál pasan (toda nota necesita sección);
  - en un tag, se quita de esas notas o se reemplaza por otro.
  - Se reasignan con `updateNotes` del store de Contenidos (una sola escritura).
- **Subcategorías:** pasan al padre de la eliminada, y se avisa antes.
- **Referencias fuera de las notas** (página de sección de Portada, filtros de objetos y de configuraciones particulares, enlaces de encabezado de grillas, bloques insertados en notas, plantillas de notas): **bloquean** la eliminación, con la lista de dónde se usa (`taxonomyReferences`).
- **Unificar:** se elige cuál se conserva, las notas pasan a esa y las demás se eliminan. Se usa también para resolver los duplicados para revisar.

### 5. Migración de textos a ids, al iniciar

`runStartupMigrations()` corre en `main.tsx` antes de dibujar, para que ningún módulo vea datos viejos.

**Qué convierte:**
- Contenidos v1→v2, incluidas las noticias heredadas de Portada ≤2;
- Portada v5→v6:
  - `Page.categoryId`;
  - `BlockLink.categoryId`;
  - `PortadaObject.section` con id;
  - filtros de selección con ids (`@contexto` se conserva);
- plantillas de notas v1→v2 (filtros de sus bloques).

**Cómo resuelve los nombres** (`NameResolver`):
- el mismo nombre, limpio de espacios, es la misma entidad (las de ejemplo conservan sus ids `cat-00x` y `tag-0xx`);
- un nombre nuevo crea la entidad;
- nombres distintos que dan el mismo slug (“Educación” y “educacion”) crean **dos** entidades y un ítem de revisión, porque no se adivina.

**Seguridad:**
- copia de respaldo (`quarantine`) de cada documento antes de escribirlo;
- si algo falla, se informa y no se escribe ese documento;
- es idempotente: una segunda ejecución no cambia nada (probado).

**Avisos:** las notificaciones de actualización de Portada y de noticias trasladadas se conservan a través del informe (`lastTaxonomyMigration`).

### 6. El motor de selección compara ids

- **Ids en la selección:** `SelectionContext` usa `categoryId` y `tagIds`, y las opciones de los filtros son `{value: id, label}` (`selectionOptions`, `useSelectionOptions`).
- **Lo que no cambia:** las reglas del ADR 0009 (ANY/ALL, exclusiones, límite).
- **Al renombrar:** renombrar una categoría o un tag no cambia ningún filtro.
- **Autores:** siguen por nombre (pendiente).

### 7. Datos de ejemplo

- **Ids fijos:** la taxonomía de ejemplo tiene ids fijos.
- **`ensureDemo`:** vuelve a agregar solo las entidades de ejemplo **en uso**. Portada asegura las categorías, y Contenidos las categorías y los tags. Así, un tag unificado o borrado a mano no reaparece al recargar.

### 8. Pruebas en el repositorio

- **Vitest** (`npm test`, `tests/unit/`): motor de selección, marcas del cuerpo, plantillas, almacenamiento y taxonomía.
- **Taxonomía:** reglas, normalización, migración completa con almacenamiento simulado, idempotencia y referencias.
- **E2E:** siguen siendo scripts de Playwright (Python) fuera del repositorio.

## Consecuencias

- Renombrar es seguro; los slugs quedan listos para URLs de sección y de tag.
- Crear un tag desde el editor de la nota lo guarda en la taxonomía al momento, aunque la nota no se guarde (queda sin uso, visible con el filtro “Sin notas”).
- Sigue habiendo una sola copia de respaldo por módulo: una migración posterior reemplaza la anterior.
- Para PostgreSQL: tablas `category` (con `parent_id`) y `tag`, con `UNIQUE (tenant_id, slug)`, y `note_tag` como tabla intermedia. Los ids actuales se conservan como `text`.
