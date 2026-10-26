# ADR 0016: biblioteca de archivos (imágenes y clips de video) en IndexedDB

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-14

## Contexto

Cada imagen subida se guardaba como data URI dentro de lo que la usaba: la nota, el logo de General, el sponsor de una grilla, la creatividad de un banner o la imagen de una categoría. Eso tenía cuatro problemas:

- **No se reutilizaban:** la misma foto en dos notas se guardaba dos veces.
- **No había lugar:** `localStorage` admite unos 5 MB para todo el CMS, así que las fotos se reducían a 450 KB y aun así entraban pocas.
- **El texto alternativo y el crédito no viajaban con la imagen.**
- **La “Galería” era de demostración.**

Además, la promo con video (ADR 0014) dependía de YouTube. El clip propio quedaba pendiente porque no había dónde guardar archivos.

El usuario eligió:

- IndexedDB como almacenamiento;
- imágenes y clips de video como tipos de archivo;
- integración en todo el CMS desde el primer día.

Siguen vigentes las restricciones del proyecto: sin backend, sin base de datos y sin carga a S3.

## Decisión

### Dónde se guarda

- **Contenido binario: IndexedDB** (`lib/mediaDb.ts`, base `redaccion-cms-archivos`, almacén `blobs`). Guarda `Blob`s sin pasarlos a texto y admite cientos de MB. Solo el repositorio de Archivos usa este archivo. Cada registro lleva el medio (`tenantId`), y un archivo de otro medio no se entrega. No es aislamiento ni seguridad, como el resto del prototipo (ADR 0011).
- **Datos de cada archivo: `localStorage`**, como los demás módulos, a través de `lib/localStore` (clave `redaccion-cms.archivos.v1`, esquema 1). Así se aprovechan el sobre con el medio, la copia de respaldo de lo que no se puede leer, la exportación de Respaldo de datos y la normalización al leer.

  | Grupo | Campos |
  |---|---|
  | Identidad | id, nombre |
  | Tipo | `image`/`video`, formato, MIME verificado |
  | Medidas | peso, ancho y alto, duración |
  | Descripción | texto alternativo por defecto, crédito, etiquetas |
  | Control | huella SHA-256, origen, fechas |
- **Repositorio:** `features/archivos/storage.ts` (`mediaRepository`). Con un backend, se reemplaza sin tocar las pantallas.

### Cómo se usa: por referencia

- Donde antes iba una imagen (URL https o data URI), ahora también puede ir **`media:<id>`** (`lib/mediaRef.ts`). Los validadores de imagen guardada la aceptan: `isSafeImageSource`, `sanitizeStoredImage`, General, promo y categorías.
- **Para mostrarla**, todo lugar que muestra una imagen guardada usa **`MediaImg`** (`components/ui/MediaImg.tsx`). Resuelve la referencia a una URL de objeto (`blob:`) con `useMediaUrl` (`lib/mediaUrl.ts`). Hay una URL por archivo y por sesión, y se libera al eliminarlo. Lo que no es referencia se muestra tal cual. Si el archivo ya no existe, ocupa su lugar un espacio vacío, sin romper la página.
- **Con un backend**, la referencia se resolverá a la URL pública del archivo sin cambiar los datos guardados.

### Subir

`inspectMediaFile` revisa cada archivo antes de guardarlo:

- **Tipo:** se decide por la firma del archivo, no por la extensión ni por lo que declara el navegador.
  - Imágenes: JPG, PNG, WebP, GIF, ICO y SVG.
  - Videos: MP4 (`ftyp`) y WebM (EBML).
- **SVG:** se analizan con `inspectSvg` y se rechazan si tienen scripts, eventos o referencias externas. Se muestran siempre con `<img>`.
- **Videos:** tienen que poder leerse (duración y tamaño) y durar hasta 120 s, porque son clips de fondo.
- **Pesos máximos:** 10 MB por imagen y 40 MB por video. Las imágenes ya no se reducen: se guarda el original.
- **Duplicados:** con la huella SHA-256, el mismo archivo no se guarda dos veces; se reutiliza el que ya está.

Si los datos no se pueden guardar, el archivo recién subido se borra, para que no quede huérfano.

### Pantalla Archivos (`/archivos`)

- Subir (botón o arrastrar y soltar, varios a la vez).
- Buscar por nombre, texto alternativo, crédito o etiqueta (sin distinguir acentos), filtrar por tipo y ordenar.
- Espacio usado y disponible del navegador.
- Detalle del archivo:
  - vista;
  - nombre, texto alternativo, crédito y etiquetas;
  - tipo, medidas, duración, peso y fecha;
  - **dónde se usa**, con enlaces.
- **Un archivo en uso no se puede eliminar.** Los usos se calculan recorriendo los datos de cada módulo y juntando las referencias `media:` de cualquier campo (`usage.ts`). Así, un campo nuevo que guarde una imagen queda cubierto solo.

### Selector de la biblioteca (`MediaPicker`)

- Reemplaza a la “Galería” de demostración en:
  - la imagen principal y la de la promo (`ImageField`);
  - todos los `ImageInput`: logos y favicon de General, imagen para compartir, sponsors y logos de grillas, creatividades de banners e imagen de categorías.
- Se elige un archivo o se sube uno nuevo, que queda en la biblioteca y se usa enseguida.
- Cada lugar aplica sus reglas de formato y peso (`MediaAccept`). Lo que no sirve aparece deshabilitado y con el motivo, por ejemplo “Formato JPG no admitido acá”. Los videos no aparecen donde va una imagen, ni las imágenes donde va un video.
- Al elegir la imagen principal, se proponen el texto alternativo y el crédito del archivo si la nota no los tiene. En la promo, el texto alternativo.
- “Subir” en `ImageInput` valida primero las reglas del lugar (`readImageFile`) y después guarda en la biblioteca.
- La URL https sigue disponible como alternativa.

### Clip propio en la promo

- `NotePromo.clip` guarda `media:<id>` de un video de la biblioteca. Excluye a `video` (YouTube): elegir uno quita el otro y lo avisa.
- `PromoMedia` lo muestra como video de fondo, igual que el de YouTube:
  - sin sonido, en loop y sin controles ni íconos;
  - se carga recién cuando la promo está por entrar en pantalla;
  - la imagen lo tapa hasta que empieza a reproducirse;
  - si el navegador lo pausa, se reanuda;
  - no se reproduce en el editor de Portada ni con “reducir movimiento”.
- No carga nada de YouTube. Es la “alternativa más liviana” que había quedado pendiente en el ADR 0014.

### Datos de ejemplo

Sin biblioteca guardada, se arranca con las 10 ilustraciones de la antigua galería. Sus archivos van a IndexedDB, pero sus datos no se guardan hasta el primer cambio, como los ejemplos de los demás módulos.

## Consecuencias

- Las imágenes se suben una vez, con texto alternativo y crédito, y se reutilizan en todo el CMS. `localStorage` deja de llenarse con imágenes nuevas.
- **Compatibilidad:** las imágenes guardadas antes como data URI o URL https siguen funcionando. No se migran solas.
- **Respaldo de datos** exporta los datos de la biblioteca, no los archivos, y lo avisa. Importar en otro navegador deja los archivos como “Falta el archivo”.
- **Borrar los datos del sitio** en el navegador también borra IndexedDB.
- **Pendiente:**
  - exportar e importar los archivos en sí (por ejemplo, un .zip);
  - pasar a la biblioteca las imágenes guardadas antes como data URI y liberar `localStorage`;
  - imágenes y videos dentro del cuerpo de la nota;
  - recorte y punto de interés de las imágenes;
  - recortar un clip;
  - imagen de fondo de los widgets;
  - con backend: subida a un almacenamiento de archivos y URLs públicas para el sitio (S3 sigue fuera de alcance).
