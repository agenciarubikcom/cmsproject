# ADR 0007: diseño, encabezado y sponsor de los bloques en grilla

- Estado: aceptada
- Fecha: 2026-10-12
- Sprint: “Evolución del editor de grillas: Header, colores inteligentes y sponsors”

## Contexto

Los bloques en grilla (ADR 0004) solo definían la distribución de las noticias. El sprint pide que cada grilla tenga su propia configuración visual (fondo, colores automáticos, borde, espaciado), un encabezado (título y/o logo, con enlace) y un sponsor. Nada de eso puede cambiar las celdas de las noticias ni el comportamiento de Gridstack.

## Decisión

1. **Dato aparte del layout:** `Page.blockDesigns[objectId] = { appearance, header, sponsor }`, al lado de `Page.blockLayouts`. Es por página, como el layout, así que la misma grilla puede tener otro sponsor en otra página.
   - Una acción propia (`setBlockDesign`) lo cambia sin tocar `assignments` ni `blockLayouts`.
   - Por eso cambiar el fondo, el encabezado o el sponsor no puede mover, reordenar ni redimensionar las noticias.
   - Deshacer cambios del bloque y Restaurar layout inicial no tocan el diseño, y Descartar en el panel de diseño no toca el layout.
2. **Sin migración:** el campo es opcional y se normaliza al leerlo (`normalizeBlockDesign`).
   - Si falta, se usan los valores predeterminados. El encabezado predeterminado reproduce el título que ya tenían las grillas: el nombre del objeto en mayúsculas, con línea inferior.
   - Si un valor es inválido, se usa el predeterminado; si es un número, se lo acota al rango.
   - Las imágenes se revalidan: los SVG guardados se vuelven a inspeccionar.
   - No hace falta subir la versión del esquema: los documentos guardados siguen siendo válidos tal cual.
3. **Colores automáticos (WCAG):** se calcula la **luminancia relativa** del fondo, con canales sRGB linealizados y ponderados 0,2126 / 0,7152 / 0,0722.
   - El texto es blanco o negro, el que logre más contraste: (L1 + 0,05) / (L2 + 0,05). Del lado oscuro se usa #111111 si alcanza 4,5:1; si no, negro puro.
   - El texto secundario (metadatos, sección, bajada, texto del sponsor) es el texto mezclado con el fondo. Si queda por debajo de 4,5:1, se acerca al color del texto hasta llegar.
   - Los enlaces usan el color del texto y se subrayan al pasar el puntero, salvo que se elija otro color; un color manual de enlaces sin contraste suficiente genera un aviso.
   - El foco usa `currentColor`.
   - Los separadores y bordes de las tarjetas usan el texto al 25 %.
   - Los modos “texto claro”, “texto oscuro” y “manual” se respetan hasta volver a automático.
   - Sin fondo propio (transparente) se usan los colores del tema del sitio (General).
4. **Sin interferencia con el sitio:** el bloque redefine las variables `--site-*` (texto, secundario, acento, enlaces, tarjetas, bordes, primario) en su propio contenedor. Las tarjetas, títulos y metadatos las heredan, y las reglas globales del sitio (definidas en `:root`) no las pisan.
   - Con fondo propio, las tarjetas toman el color del bloque, así que el texto siempre se lee sobre el fondo con el que se calculó.
   - El encabezado con fondo personalizado recalcula el color de su título sobre ese fondo.
5. **Encabezado y sponsor fuera de la grilla:** `BlockFrame` dibuja el marco, el encabezado y el sponsor alrededor de la grilla: en el editor Gridstack, en la vista previa y en Modo Contenido. No son noticias, no se cuentan para el máximo del objeto y no ocupan columnas.
   - En móvil, el sponsor ubicado a la derecha o a la izquierda pasa a una fila propia, sin solaparse.
   - El sponsor se puede ocultar por dispositivo.
6. **Enlaces:**
   - Internos: una página del portal o una sección, elegidas de una lista. Se resuelven a rutas del sitio público (`/cultura`, `/seccion/ciencia`).
   - Externos: solo http y https, normalizados. `javascript:`, `data:`, `vbscript:` y `file:` se rechazan.
   - Un enlace inválido o sin destino no se dibuja y bloquea el guardado con un mensaje.
   - Pestaña nueva usa `rel="noopener noreferrer"`. Los sponsors llevan además `rel="sponsored"`.
   - En las vistas previas del CMS los enlaces no navegan, pero muestran su destino.
7. **Imágenes (logos y sponsors):**
   - Se comprueba la firma real del archivo (PNG, JPG, WebP) y su tamaño, hasta 200 KB.
   - Los SVG se analizan: se rechazan los que tienen `<script>`, `<foreignObject>`, animaciones, atributos `on*`, referencias externas, `@import` o `url()` externas, o entidades XML.
   - No se intenta “limpiarlos”: se rechazan con un motivo claro.
   - Las imágenes se muestran siempre con `<img>`, donde el navegador no ejecuta scripts del SVG; esto es una segunda barrera.
   - Por URL solo se admite https. Si la imagen no carga, se avisa.
   - El control es el mismo que usa General (`components/ui/ImageInput`), así que General también ganó la validación de firma y de SVG.
8. **Medición de clics de sponsors, preparada:** cada clic emite el evento `cms:sponsor-click` en `window` con el nombre del sponsor, la página, el objeto, el destino y el contexto (`sponsorTracking.ts`). No hay analítica todavía.
9. **Guardado:** el panel edita el borrador de Portada y se ve en vivo. *Guardar* abre el mismo diálogo de Portada (que describe “diseño, encabezado o sponsor de bloques en grilla”). *Descartar* vuelve el diseño del bloque a lo guardado, con confirmación.

## Ampliación: varios sponsors por bloque (2026-10-12)

- `sponsor` pasó a ser un **grupo**: `{ enabled, label, position, alignment, devices, items[] }`. Cada elemento de `items` (hasta 6) tiene `id`, `visible`, `name`, `logo` y `link`.
- El texto (“Patrocinado por”), la ubicación y la visibilidad por dispositivo son comunes. El logo y el enlace son de cada sponsor, y cada logo es un enlace independiente con `rel="sponsored"`.
- Los logos se muestran en orden, separados, y bajan de línea si no entran. En móvil el grupo pasa a su propia fila, igual que antes.
- **Compatibilidad:** un sponsor guardado con el formato anterior (`name`, `logo` y `link` en el propio sponsor) se convierte al leerlo en un grupo con ese sponsor como primero. Los ids que faltan o se repiten se reemplazan y se ignoran los que pasen de 6. No hace falta migración ni cambio de versión de esquema; el formato nuevo se escribe la próxima vez que se guarda.
- Validación por sponsor: nombre interno, logo, texto alternativo y enlace válido. Un grupo activo sin sponsors también bloquea el guardado.
- El evento `cms:sponsor-click` ahora incluye `sponsorId` y `position` (1 = primero), para distinguir los clics de cada sponsor.

## Consecuencias

- ✅ Gridstack y la distribución no cambian: verificado con las celdas antes y después de cada cambio de diseño, después de guardar y recargar, y con datos alterados.
- ✅ Las grillas existentes siguen funcionando sin migración.
- ⚠️ El diseño es por página. Si se quiere el mismo sponsor en varias páginas, hay que configurarlo en cada una (no hay “copiar diseño a…” todavía).
- ⚠️ Las imágenes se guardan como data URI en el navegador hasta que exista el módulo Archivos.
- ⚠️ El tema oscuro del sitio no cambia el fondo de un bloque con fondo propio (es una elección explícita del editor).
