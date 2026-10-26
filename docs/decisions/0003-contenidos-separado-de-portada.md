# ADR 0003: las noticias pasan a un módulo Contenidos con repositorio propio

- Estado: aceptada
- Fecha: 2026-10-12
- Sprint: “Administrador de contenidos y editor de noticias”

## Contexto

Hasta el esquema 2, las noticias se guardaban dentro del documento de Portada (`PortadaData.notes`). Portada tiene un modelo de **borrador + Guardar**: todo cambio queda pendiente hasta confirmar el diálogo de guardado.

El sprint pide un administrador de contenidos y un editor de noticias. Además, las noticias creadas o modificadas tienen que aparecer en el selector de Portada. Si se cambia el título original, se deben conservar los títulos alternativos de portada.

Mantener las noticias dentro de Portada traía tres problemas:

1. Editar una noticia dejaría “cambios sin guardar” en Portada, y *Descartar* en Portada desharía ediciones hechas en Contenidos.
2. Las imágenes subidas agrandan un único documento que se reescribe completo en cada guardado de Portada.
3. En el backend, `Note` y `Page` son tablas distintas: conviene que el frontend ya respete esa frontera (`next-steps.md`, P1 §4).

## Decisión

- **Módulo `features/contenidos`** con sus propios tipos (`Note`, `NoteStatus`, `RichTextDoc`), reglas (`selectors.ts`), datos de demostración y `ContenidosRepository` (asíncrono, en `localStorage` con la clave `redaccion-cms.contenidos.v1`).
- **Cada noticia se guarda al confirmar su formulario.** El borrador de edición vive en el editor (con aviso al salir sin guardar), no en un borrador global.
- **Portada guarda solo referencias** (`PortadaItem.noteId`) y sus textos propios (Título y Copete Portada). El esquema de Portada pasa a **v3**: `PortadaDoc` (lo que se guarda) ya no tiene `notes`. En memoria, `PortadaData.notes` es una copia de solo lectura que el store de Portada sincroniza desde Contenidos (acción `syncNotes`). Por eso los selectores y componentes de Portada no cambiaron.
- **El provider de Contenidos envuelve al de Portada** (`App.tsx`), para que Portada cargue después y pueda migrar.
- **Migración:** la primera vez que no hay datos de Contenidos, `importLegacyNotes()` lee las noticias del documento de Portada v1/v2 y las convierte:
  - `pendiente` pasa a `revision`;
  - se completa el cuerpo, las etiquetas y el slug.

  Después, la migración v2→v3 de Portada quita `notes` del documento.
- **El cuerpo se guarda como JSON de TipTap** (`RichTextDoc`), no como HTML. La vista previa lo muestra con un renderizador propio a elementos de React (`RichTextView`), sin HTML crudo y sin cargar el editor. Los enlaces se filtran a `http(s)`/`mailto`.
- Las acciones de Portada sobre la noticia original se guardan **al instante en Contenidos** y no ensucian el borrador de Portada:
  - *Publicada* (menú de la nota);
  - *Editar contenido* (edición rápida).

## Consecuencias

- ✅ El título original y los títulos de portada están en entidades distintas. Cambiar uno no toca el otro, y la integración lo verifica con pruebas automáticas.
- ✅ La API futura queda clara: `GET/PUT /notes` y `GET/PUT /portada`, con referencias por id.
- ⚠️ Una noticia eliminada que siguiera referenciada en Portada desaparecería de los bloques sin aviso. Por eso **no se permite eliminar una noticia ubicada en la portada** (en el borrador actual de páginas y widgets). Si igual queda una referencia huérfana (por ejemplo, por *Restaurar noticias de ejemplo*), `resolveItems` la ignora.
- ⚠️ El resumen de guardado de Portada ya no lista noticias: se guardan aparte.
- ⚠️ *Restaurar datos de ejemplo* ahora es independiente en cada módulo.
