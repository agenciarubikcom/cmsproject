# ADR 0036: tamaños de las fotos en WebP y `srcset`

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-26
- **Relacionadas:** ADR 0016 (biblioteca), 0023 (archivos en la API), 0026 (sitio), 0029 (caché).

## Contexto

El usuario pidió la optimización de imágenes: hasta ahora se servía el archivo original tal como se había subido, y una foto de 5 MB llegaba entera al celular del lector.

## Decisión

- **Versiones en el servidor:** con `?w=<ancho>`, las rutas de archivos (`/api/media/:id/file` del panel y `/api/public/media/:id/file` del sitio) sirven la foto achicada en **WebP**.
  - El ancho se lleva al estándar más chico que lo cubre: 320, 640, 960, 1280 o 1920 (`variantWidth`, `src/lib/imageSizes.ts`).
  - Se genera con `sharp` la primera vez (respetando la orientación EXIF, calidad 78, nunca más ancha que el original) y se guarda en `storage/media/<medio>/_v/<id>-<ancho>.webp` (`MediaVariants`, `server/media/variants.ts`). Si dos pedidos llegan juntos, se genera una sola vez.
  - Solo fotos (JPEG, PNG y WebP). Los SVG, los GIF (pueden ser animados) y los videos se sirven tal cual.
  - El contenido de un id nunca cambia (ADR 0023), así que una versión sirve para siempre. Cuando se borra el archivo, se borran sus versiones.
- **En el navegador (`MediaImg`):** con la API o en el sitio, una foto de la biblioteca lleva `srcset` con sus tamaños (`imageSrcSet`) y `width`/`height`, que reservan su lugar y evitan saltos.
  - **`sizes`:** el que indique la pieza. Si no indica uno: con carga diferida, `auto` (el ancho que mide en pantalla); si no, el de la pantalla.
  - **Carga diferida:** en el sitio, las imágenes se cargan diferidas por defecto.
  - **Imagen principal de la nota:** se pide enseguida y con prioridad (`loading="eager"`, `fetchpriority="high"`). Es la que suele medir Google como «Largest Contentful Paint».
  - **Sin medidas conocidas:** si la foto no tiene ancho guardado (por ejemplo, las que pasó `db:mover-imagenes` antes de este cambio), se ofrecen todos los tamaños.
- **Imagen para compartir (`og:image`):** la versión de 1280 px.
- **`db:mover-imagenes`:** ahora guarda también las medidas de las fotos.

## Verificación

- **Confirmado, con la base local:** la foto de 111 KB se sirve en 11 KB (320 px), 27 KB (640 px) y 61 KB (1280 px). En el sitio, con una ventana de 746 px, el navegador eligió la de 960 px (44 KB), pedida con prioridad y sin errores.
- **Pruebas (`tests/unit/imageVariants.test.ts`):**
  - el `srcset`;
  - una foto de 2400 px se sirve en WebP de 640, de 320 (también sin sesión) y como mucho de 1920;
  - las versiones quedan en disco y se borran con el archivo;
  - los SVG se sirven tal cual.

## Pendiente (propuesto)

- **`sizes` más justos:** en las piezas con ancho fijo conocido (miniaturas de listados, tarjetas de grilla), para que el navegador elija aún mejor sin esperar a medir.
- **Medidas de las fotos viejas:** las que figuran con medidas 0 × 0 se pueden completar leyéndolas con `sharp`.
