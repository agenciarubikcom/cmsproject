# ADR 0027: imágenes guardadas dentro de las notas → biblioteca

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-25
- **Relacionadas:** ADR 0016 (biblioteca de archivos), 0023 (backend local), 0024 (respaldo), 0026 (sitio con SSR).

## Contexto

El usuario vio el código fuente de una nota del sitio y preguntó por qué había tanto script («Este script es enorme»). Medido en `/economia/el-puerto-de-valdemora-recibira-cruceros-desde-la-proxima-temporada`:

- **Confirmado:** el HTML pesaba 428 KB. 251 KB eran los datos para hidratar (`window.__reactRouterContext.streamController…`), que son lo publicado que devuelve el `loader` de `root.tsx`. El arranque (`import("…entry.client")`) y las marcas de *streaming* de React pesan unos pocos bytes.
- **Confirmado:** de esos 251 KB, 165 KB eran imágenes guardadas como **data URI dentro de `note.image`**. Una foto subida antes de la biblioteca (ADR 0016) pesaba 145 KB, y las ilustraciones SVG de ejemplo, ~1 KB cada una. Los cuerpos de todas las notas sumaban solo 23 KB.

Una imagen dentro de la nota viaja con ella a todos lados (hidratación de cada página, API del panel, respaldos) y el navegador no la puede guardar en caché aparte.

## Decisión

Pasar esas imágenes a la biblioteca con un comando, en lugar de recortarlas al entregar los datos:

- **Comando:** `npm run db:mover-imagenes` (y `-- --prueba`, que solo informa) corre `moveLegacyImages` (`server/media/legacy.ts`).
- **Qué mueve:** recorre `note.image` y `note.promo.image`. El contenido de cada data URI (base64 o texto codificado, como los SVG de ejemplo, con `decodeDataImage`) se verifica igual que una subida (`inspectUpload`: firma, peso, SVG sin código ni recursos externos).
- **Dónde queda:** el contenido va a `storage/media/` y a `media_files` + `media`. El nombre es el título de la nota, con el texto alternativo y el crédito de la imagen. La nota guarda solo `media:<id>`.
- **Repetidas:** la misma imagen (misma huella SHA-256) queda una sola vez, aunque ya estuviera en la biblioteca.
- **Seguridad de los datos:**
  - toma los mismos bloqueos que las rutas (`contenidos` y `archivos`);
  - sube la versión de cada nota cambiada, así un panel abierto recibe un aviso de conflicto y nunca pisa nada;
  - hace una copia previa (`db:backup`, motivo `antes-de-mover-imagenes`);
  - es idempotente;
  - lo que no pasa la verificación se deja como está y se informa.
- **Qué no toca:** el `updatedAt` de las notas, porque no es un cambio editorial.

## Resultado (confirmado)

- Se movieron 25 imágenes (118 KB): la foto y 24 ilustraciones de ejemplo.
- HTML de la misma nota: **428 KB → 121 KB**. Datos para hidratar: **251 KB → 101 KB**.
- `GET /api/public/site`: 251 KB → 105 KB.

## Pendiente (propuesto)

- **Lo que queda (105 KB):**
  - documentos: 42 KB (plantillas 13, Portada 11, módulos 6, banners 6, General 5);
  - notas sin imágenes: 40 KB, de los que 23 KB son cuerpos;
  - datos de archivos: 15 KB.
- **Siguiente paso:** ADR 0026, etapa 4: datos por página. El sitio mandaría el cuerpo solo de la nota que se ve, y solo los documentos que usa la página. Hay que cuidar que lo que se dibuja con las otras notas (por ejemplo, el tiempo de lectura) no dependa del cuerpo.
- **Notas de ejemplo:** las de `createDemoContenidos` (y «Restaurar ejemplos») siguen trayendo ilustraciones data URI. Después de restaurarlas, conviene volver a correr el comando.
- **Inferido:** si falla la transacción después de escribir un archivo, el archivo queda en disco sin datos (como una subida incompleta) y no se usa.
