# ADR 0028: plantillas, módulos, menús y banners en tablas propias

- **Estado:** aceptada e implementada en dos etapas: plantillas, módulos, menús y banners (2026-10-25) y Portada (2026-10-26). General sigue como documento.
- **Fecha:** 2026-10-26
- **Relacionadas:** ADR 0023 (backend local, etapa 4: documentos), 0024 (respaldo), 0019 (módulos), 0022 (menús), 0008 (banners), 0010 y 0020 (plantillas).

## Contexto

En la etapa 4 (ADR 0023), Portada, plantillas, módulos, menús, banners y General quedaron en la base como **un documento JSON por módulo**, con una sola versión. Eso tenía tres limitaciones:

- **Conflictos de más:** si dos personas editaban ítems distintos del mismo módulo (dos plantillas, dos menús), la segunda recibía un conflicto aunque no se pisaran.
- **Todo en cada guardado:** cambiar un ítem volvía a mandar y escribir el documento entero.
- **Sin consultas:** la base veía un solo bloque y no podía responder, por ejemplo, qué colocaciones tiene un módulo.

El usuario eligió hacerlo **por etapas** («Por etapas (Recomendado)»):

1. Esta etapa: plantillas, módulos, menús y banners.
2. Después: Portada, que tiene páginas, estructura, asignaciones y layouts muy entrelazados.
3. General sigue como documento: es un único objeto, y una tabla no aporta nada.

## Decisión

### En la base

- **Una tabla por colección**, con una fila por ítem:

  | Tabla | Documento | Campo | Columnas para consultar |
  |---|---|---|---|
  | `note_templates` | `noteTemplates` | `templates` | `page_type`, `active` |
  | `reusable_modules` | `modulos` | `modules` | `type`, `active` |
  | `module_placements` | `modulos` | `placements` | `module_id` (con índice) |
  | `menus` | `menus` | `menus` | — |
  | `banner_positions` | `banners` | `positions` | `key`, `enabled` |

- **Columnas comunes:** `tenant_id`, `id`, `position` (lugar en la lista), `name`, `data` (el ítem completo, como lo usa el panel), `version`, `updated_at` y `updated_by`.
- **Lo que no es un ítem** queda en `documents`, con su propia versión: la plantilla predeterminada (`defaultId`, `defaultSectionId`), la asignación de menús por tipo de página y `schemaVersion`.
- **Configuración compartida:** qué campo va a qué tabla está en `server/documents/collections.ts` (`COLLECTIONS`). El panel tiene la misma lista (`COLLECTION_FIELDS` en `src/lib/remoteDocuments.ts`), y una prueba controla que coincidan.

### API

- **`GET /api/documents`:** entrega los documentos armados, como siempre, y además la versión de cada ítem (`items`).
- **`PATCH /api/documents/:module`** (solo los de colecciones):
  - **Qué recibe:** los cambios de cada campo, cada ítem con la versión que se editó y su posición.
  - **Lo que no es un ítem** (`meta`) va solo si cambió, y entonces se controla su versión.
  - **Conflictos:** hay 409 solo si cambió el mismo ítem, o `meta`. La respuesta trae los ids en conflicto.
  - **Respuesta:** la versión nueva de cada ítem y la de `meta` (`null` si no se mandó).
- **`PUT`:** queda solo para Portada y General. Para un documento de colecciones responde 400.
- **`DELETE`** (volver a los de ejemplo): borra también los ítems.
- **Permisos:** se controlan sobre el **documento armado**, antes y después del cambio, con las mismas reglas de siempre (`documentProblem`). Por ejemplo:
  - una colocación de módulo alcanza con tener sesión;
  - una definición de módulo exige `modulos.gestionar`, y su HTML, `modulos.codigo`;
  - el código publicitario de una posición exige `banners.codigo`.
- **Sitio público y `db:import`:** usan los documentos armados (`loadDocuments`) o reparten los ítems en sus tablas (`replaceItems`).

### Panel

- **Stores y repositorios sin cambios.** Siguen guardando el documento entero a través de `lib/localStore`, y esperan con `remoteSaved`.
- **El cambio está en `src/lib/remoteDocuments.ts`:** compara con lo último confirmado y manda solo los ítems que cambiaron. Usa `lib/sync`, como las notas, y suma la posición de cada ítem: mover un ítem también es un cambio.
- **Versión de `meta`:** si no se mandó, el panel conserva la que tenía y no adopta una ajena. Así no puede pisar después un cambio de otra persona que no vio.

### Migración `0004_colecciones.sql`

- **Qué hace:** pasa cada ítem de los documentos guardados a su tabla, en el mismo orden y con versión 1, y saca esas listas de `documents`.
- **Ítems problemáticos:** un ítem sin id se descarta, y si un id está repetido queda el primero.
- **Prueba:** `tests/unit/documentCollections.test.ts` la corre sobre datos de ejemplo.
- **En la base local:** se aplicó el 2026-10-25, después de una copia (`db:backup`). El sitio entrega lo mismo que antes: 5 plantillas, 2 módulos, 2 colocaciones, 1 menú y 4 banners.

## Errores encontrados (confirmados y corregidos)

1. **Orden de las claves.** PostgreSQL (`jsonb`) devuelve las claves de un objeto en otro orden que el panel, y el panel arma objetos nuevos al normalizar. Comparando el texto JSON, un ítem sin cambios parecía cambiado: el primer guardado mandaba todos los ítems y chocaba con cualquier otro panel abierto.
   - **Arreglo:** `stableJson` (`lib/sync.ts`) compara con las claves ordenadas, en las colecciones y también en las notas.
   - **Cómo apareció:** con la prueba de punta a punta `tests/unit/panelDocuments.test.ts`, que usa dos paneles con los repositorios reales contra la API de prueba.
2. **Firma del código de banners.** Dependía del orden de las variantes (`desktop`, `mobile`), así que a quien no tenía `banners.codigo` se le podía negar editar, por ejemplo, el nombre de una posición con código. Este error es anterior a este ADR. Ahora se ordena por dispositivo y el código se compara con `stableJson`.
3. **Volver a los de ejemplo.** Con los ítems fuera de `documents`, la regla de módulos habría comparado listas vacías, y cualquiera con sesión podría haber borrado los módulos. Ahora `DELETE` controla el permiso sobre el documento armado.

## Pruebas

- `tests/unit/apiDocuments.test.ts`:
  - versiones por ítem;
  - ítems distintos que no chocan;
  - el mismo ítem desactualizado (409 con su id);
  - `meta` con su versión, orden y borrado;
  - pedidos mal formados;
  - permisos sobre el documento armado (colocaciones, módulos, banners con código, volver a los de ejemplo).
- `tests/unit/documentCollections.test.ts`: qué manda el panel y la migración de datos.
- `tests/unit/panelDocuments.test.ts`: dos paneles reales guardan a la vez, con conflictos solo en lo mismo.

## Segunda etapa: Portada (2026-10-26)

El usuario confirmó seguir con Portada («vamos por la portada si»).

- **Tablas:** el documento tiene tres colecciones y cada una va a su tabla:

  | Tabla | Campo | Columnas para consultar |
  |---|---|---|
  | `portada_templates` | `templates` (estructuras) | `name` (la descripción), `page_type` |
  | `portada_objects` | `objects` (bloques) | `type` |
  | `portada_pages` | `pages` | `slug`, `template_id` (con índice), `category_id` |

  En `documents` queda solo `schemaVersion`. La unidad es una fila por página, con sus asignaciones, diseños y excepciones adentro: es lo que se edita junto.
- **Bloques como mapa por id:** en el documento, `objects` es un mapa por id, no una lista (`RECORD_FIELDS`, en el panel y en la API). Su orden no significa nada, y `jsonb` lo cambia, así que van con posición 0, se ordenan por id y no cuentan como «movidos».
- **Cambios de varias piezas:** un cambio que toca varias piezas va en un solo pedido y una sola transacción. Por ejemplo, agregar un bloque crea el objeto nuevo y cambia la estructura.
- **Integridad (`portadaBroken`, `server/documents/rules.ts`):** al guardarse por separado, dos personas podrían dejar referencias rotas sin pisarse (una borra un bloque, otra lo vuelve a poner en la estructura). El servidor rechaza con 409 lo que el cambio rompe:
  - una página que apunta a una estructura que ya no existe;
  - una estructura que usa un bloque inexistente;
  - dos páginas con la misma dirección.

  Lo que ya estaba roto antes no bloquea a nadie.
- **Inferido (sin efecto visible):** una asignación de notas a un bloque que otra persona borró al mismo tiempo puede quedar guardada en la página, sin bloque. No se dibuja, porque el sitio y el panel leen las asignaciones de los bloques de la estructura. No se valida.
- **`PUT` de Portada:** ya no se acepta (400); se guarda con `PATCH`.
- **Migración `0005_portada.sql`:** se aplicó en la base local, con copia previa (`backups/2026-10-26_115618`). Resultado: 6 páginas, 2 estructuras y 13 bloques. El sitio dibuja la portada, la sección y la nota igual que antes.
- **Pruebas:**
  - `apiDocuments`: Portada por ítems, cambios desactualizados que pasan y los tres casos de integridad;
  - `documentCollections`: los bloques sin «movidos» y la migración 0005;
  - `panelDocuments`: la Portada de ejemplo real, primer guardado, dos paneles con páginas distintas y conflicto en la misma.
- **Nota:** entre que la API tomó el código nuevo y se aplicó la migración, la API pública respondió error unos segundos. En adelante, la migración se aplica antes de levantar el código nuevo.

## Pendiente (propuesto)

- **Probar en el navegador:** guardar desde el panel no se probó en el navegador integrado, porque no pudo abrir `localhost:5173`. Lo cubre la prueba de punta a punta con los repositorios reales.
