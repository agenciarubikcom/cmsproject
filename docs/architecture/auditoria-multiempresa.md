# Auditoría frente a la arquitectura multiempresa

- Fecha: 2026-10-12
- Referencia: especificación “Arquitectura y modelo de datos del CMS multiempresa”, recibida el 2026-10-12.
- Decisión asociada: ADR 0011.

**Alcance:** se comparó el prototipo con la arquitectura objetivo y se aplicó solo la **fase A** (preparar el prototipo). Lo demás queda como plan.

**Sin backend:** no se agregaron API, PostgreSQL, Prisma ni autenticación.

## 1. Estado actual

### Estructura

```text
src/
  app/          rutas, providers y permisos SIMULADOS
  components/   layout y piezas de interfaz (ui/)
  config/       menú de módulos
  domain/       contratos de dominio (nuevo, ADR 0011)
  lib/          utilidades: ids, slugs, color, imágenes, tenant y localStore (nuevos)
  features/
    portada/       páginas, templates, regiones, objetos y grillas
    contenidos/    notas, cuerpo TipTap, motor de selección y bloques en notas
    notetemplates/ plantillas de notas (ADR 0010)
    general/       configuración del sitio
    banners/       posiciones publicitarias
    datos/         respaldo: exportar, importar y copias (nuevo, ADR 0011)
```

### Persistencia

Hay cinco documentos en localStorage. Cada uno tiene un repositorio asíncrono, con interfaz `load`/`save`/`clear`:

| Documento | Clave | Versión de esquema | Repositorio |
|---|---|---|---|
| Portada | `redaccion-cms.portada.v1` | 5, con migraciones 1 → 5 | `PortadaRepository` |
| Contenidos | `redaccion-cms.contenidos.v1` | 1, e importa las notas viejas de Portada | `ContenidosRepository` |
| General | `redaccion-cms.general.v1` | 1, con normalización por valores predeterminados | `SettingsRepository` |
| Banners | `redaccion-cms.banners.v1` | 1 | `BannersRepository` |
| Diseño de notas | `redaccion-cms.note-templates.v1` | 1 | `NoteTemplatesRepository` |

Los componentes nunca accedieron a localStorage directamente. Antes de este cambio, cada repositorio repetía su propia lectura y escritura. Desde ADR 0011, todos pasan por `lib/localStore.ts`.

### Modelos y relaciones

- **Ids:** salen de una utilidad central, `lib/ids.ts` (`uid`), con prefijo legible y `crypto.randomUUID`. Los datos de ejemplo tienen ids legibles y fijos (`nota-001`, `nt-estandar`, `bnr-home-superior`).
  - Ningún id se deriva de títulos, slugs ni posiciones.
  - La única excepción: al reparar datos dañados se generan ids de reemplazo (`emb-3`, `reg-2`). Solo pasa si el id guardado falta o está repetido.
- **Nota** (`Note`):
  - id, volanta, título, bajada, cuerpo (JSON de TipTap), estado, `date`, `createdAt`, `updatedAt`, slug, SEO;
  - imagen con alt y crédito;
  - bloques insertados (`embeds`), `templateId` y `designOverrides`.
- **Sección y tags ya son referencias por id** (ADR 0012). **El autor sigue siendo texto**: es la mayor diferencia que queda con la arquitectura (ver plan).
- **Portada:**
  - templates con regiones y objetos;
  - páginas (`PortalPage | WidgetPage`) que referencian un template y asignan notas **por id** (`PortadaItem.noteId`);
  - banners **por id** (`PortadaObject.banner.positionId`).
- **Plantillas de notas:** plantilla → regiones → columnas → elementos, con ids estables. Las notas las referencian por id.
- **Imágenes:** URL o data URI dentro de la nota, el banner o la configuración. No hay entidad Asset ni almacenamiento de objetos.
- **Slugs:** únicos entre notas (`uniqueSlug`). No hay historial de slugs ni redirecciones.
- **Borrado:**
  - notas: borrado definitivo, bloqueado si están en la portada;
  - posiciones de banner: protegidas si están en uso;
  - plantillas de notas: con confirmación, y sus notas pasan a la predeterminada.
  - No hay archivado ni borrado lógico.
- **Fechas:** ISO 8601 en UTC. `Note.date` es a la vez la fecha de publicación y la de programación, según el estado. La interfaz las muestra en hora local.
- **Permisos:** dos perfiles simulados (administrador de publicidad y editor), solo para el código de los banners. No hay usuarios ni membresías.

## 2. Tabla de diferencias y plan

| Área | Estado actual | Diferencia con la arquitectura | Cambio mínimo recomendado | Riesgos | Dependencias |
|---|---|---|---|---|---|
| Medio (tenant) | **Hecho (ADR 0011):** cada documento guardado lleva `tenantId` (medio de demostración). Los anteriores se asignan al leer. Los de otro medio no se usan y quedan en respaldo. | En la base, cada **fila** debe tener `tenantId`; hoy lo tiene cada **documento**. | Al migrar, copiar el `tenantId` del sobre a cada entidad. | Creer que esto aísla: no lo hace (está escrito en la interfaz y en el código). | API con contexto de medio desde la sesión y el dominio. |
| Persistencia | **Hecho:** una sola capa (`lib/localStore.ts`), repositorios asíncronos y contratos tipados. | Ninguna para el prototipo. | Reemplazar `localStore` y cada repositorio por un cliente HTTP con la misma interfaz. | Los stores guardan documentos enteros; la API conviene que sea por entidad. | API de cada módulo. |
| Datos inválidos | **Hecho:** nada se pierde en silencio. Se copian a `<clave>.respaldo` y se pueden descargar o descartar en *Respaldo de datos*. | — | — | Hay una sola copia por módulo, así que la siguiente reemplaza a la anterior. | — |
| Exportar e importar | **Hecho:** JSON con formato, versión, medio y módulos. El import rechaza otro medio y lo que no conoce, y guarda una copia de lo anterior. | — | Usar el mismo formato para la carga inicial en PostgreSQL. | Archivos grandes por las imágenes en data URI (tope de 20 MB). | Script de migración (fase C). |
| Ids | UUID con prefijo desde `uid`; ids de ejemplo legibles. | En PostgreSQL conviene `uuid`. | Conservar los ids como `text`, o mapearlos con una tabla de equivalencias si la base exige `uuid`. **No cambiar ids sin migración.** | Los ids de ejemplo no son UUID. | Esquema Prisma. |
| Autores | Texto en `Note.author`. | Debería ser una entidad `Author` separada del usuario de acceso (con varios autores por nota). | Fase B: crear `Author` con id, generar autores desde los textos existentes y pasar la nota a `authorIds`, conservando el nombre en la migración. | Los mismos nombres escritos distinto duplican autores; hace falta revisión manual. | Pantalla de autores; motor de selección (filtra por nombre). |
| Categorías (secciones) | **Hecho (ADR 0012):** entidad `Category` con padre, orden, imagen y SEO; `Note.categoryId`, `Page.categoryId` y filtros por id. | Coincide (la arquitectura la llama `primaryCategoryId`). | Renombrar el campo al pasar a la base, si se prefiere. | — | — |
| Tags | **Hecho (ADR 0012):** entidad `Tag` con slug único; `Note.tagIds`. Los duplicados por acentos o mayúsculas quedan para revisar. | Coincide. | Tabla intermedia `note_tag` en PostgreSQL. | — | — |
| Imágenes | Data URI o URL dentro de cada entidad. | Debería ser un `Asset` con metadatos en la base y el archivo en almacenamiento S3. | Fase B o C: biblioteca de archivos; la nota guarda `imageAssetId` + alt y crédito. | El tamaño de localStorage; las imágenes duplicadas. | Módulo Archivos; almacenamiento. |
| Plantillas de notas | Plantilla → regiones → columnas → elementos, con `schemaVersion` y asignación por id con ajustes acotados. | Coincide con `ArticleTemplate`, `TemplateRegion` y `TemplateBlock`. Falta `slug` y `status` explícito (hoy es `active`). | Agregar `slug` cuando haya URLs o API; mapear `active` → `status`. | — | — |
| Portada y páginas | Templates, páginas, objetos y asignaciones en un documento con esquema 6 y migraciones. | Faltan `Page.status` y slug propio; las regiones y objetos están en un documento. | Mantener; al pasar a la base, una tabla por entidad (template, región, objeto, asignación). | Documento grande; ediciones simultáneas. | Fase C. |
| Configuración del sitio | Un documento por medio. | Coincide con `SiteSettings` por `tenantId`. | — | — | — |
| Banners | Posiciones con variantes; código nunca ejecutado en el panel. | Coincide con `Banner`. | — | Validar el código en el servidor. | Permisos reales. |
| Usuarios y roles | Dos perfiles simulados, solo para los banners. | Faltan `User`, `Membership`, los roles y el administrador de plataforma. | Tipos ya definidos en `src/domain` (sin uso todavía). Implementarlos con autenticación en la fase C. | Confiar en la interfaz como seguridad. | API y autenticación. |
| Slugs | Únicos entre notas, sin historial. | Hacen falta unicidad `(tenantId, slug)` y redirecciones. | Guardar los slugs anteriores al cambiar uno publicado (fase B). | Enlaces rotos. | Sitio público. |
| Borrado | Borrado definitivo con protecciones. | Hay que distinguir archivar, despublicar y eliminar, y evaluar borrado lógico. | Agregar `archivedAt`/`deletedAt` a las notas cuando exista la papelera (fase B). | Borrados accidentales. | — |
| Fechas | `date` cumple dos funciones. | Debería haber `publishedAt` y `scheduledAt` separados. | Separarlas en la migración a la base (`status` + fecha). | Cálculo del estado programado. | Publicación en el servidor. |
| Auditoría | No hay. | `AuditLog` (fase de endurecimiento). | — | — | API. |

## 3. Qué se cambió en esta etapa

Ver ADR 0011:
- `lib/tenant.ts`, `lib/localStore.ts` y `lib/storageKeys.ts`;
- los cinco repositorios, que pasan por `localStore`;
- `features/datos/` (*Respaldo de datos*);
- `src/domain/index.ts`.

## 4. Catálogos globales (sin `tenantId`)

Son código, no datos de un medio:
- tipos de objeto de Portada;
- tipos de elemento de las plantillas de notas;
- estados editoriales;
- fuentes del sistema y redes predefinidas.

Si un medio necesitara personalizarlos, pasarían a tablas con `tenantId`.

## 5. Siguiente fase recomendada

**Fase B:** Categoría y Tag ya están hechas (ADR 0012). Falta **Autor** con id y slug por medio, por el mismo camino:
- una migración local que las genere desde los textos actuales, con una revisión de duplicados;
- repositorios propios;
- la nota con referencias.

Después, la biblioteca de **archivos** (Asset). Con eso, el modelo del prototipo queda alineado con las tablas de la fase C.
