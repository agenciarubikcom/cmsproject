# ADR 0014: promo de las notas y video de YouTube “lite”

- Estado: aceptada
- Fecha: 2026-10-13
- Relacionadas: ADR 0003 (Contenidos y Portada), ADR 0009 (bloques en notas), ADR 0013 (Google Fonts)

## Contexto

Una **promo** es cómo se presenta una nota cuando aparece agrupada: en portadas, listados, grillas y bloques dentro de otras notas. No es la nota en sí.

El pedido:
- poder definir, al cargar la nota, un contenido propio para la promo: un título más llamador, otra bajada u otra foto;
- poder usar un video de YouTube en loop que no pese en la carga, con una solución tipo *lite-youtube-embed*.

Ya existía un nivel más específico: el **Título y Copete Portada** de cada bloque, que solo vale para esa portada.

## Decisión

### 1. La promo vive en la nota

- **Dónde:** `Note.promo`, opcional, en `contenidos/promo.ts`.
- **Campos:** volanta, título, bajada, imagen (con texto alternativo) y video. Todos son opcionales: lo vacío se toma de la nota.
- **Edición:** se edita en el editor de noticias, en el panel *Promo (agrupada)*. El panel incluye la vista de cómo se ve agrupada y el botón *Usar todo de la nota*.
- **Esquema:** es un campo opcional que se normaliza al leer (`normalizePromo`), así que no cambia el esquema de Contenidos.

### 2. Prioridad al mostrar

`Título/Copete Portada del bloque` > `promo` > `nota`.

- **Funciones de Portada:** `displayTitle`, `displayCopete`, `displayKicker` (volanta de la promo, o la sección) y `displayMedia` aplican esa prioridad.
- **Dónde se aplica:** en todos los lugares que muestran notas agrupadas:
  - bloques del sitio (`SiteBlocks`), grillas (`GridTile`), tarjetas compactas y widgets;
  - el editor de layout;
  - los bloques dentro de las notas (`NoteEmbedView`).
- **Lo que no cambia:** la nota en sí (su página, el SEO, el listado de Contenidos) sigue usando sus propios datos.

### 3. Video de YouTube con la técnica “lite”

- **Qué se guarda:** solo `{ provider: 'youtube', id, start? }`. El id se valida con 11 caracteres (`[A-Za-z0-9_-]`). Nunca se guarda una URL ni código para incrustar.
- **Enlaces aceptados** (`parseYouTube`): `watch?v=`, `youtu.be/`, `/shorts/`, `/embed/`, `/live/`, `m.` y `music.`, con `t=` o `start=` para el segundo de inicio.
- **`PromoMedia`:** primero muestra solo una imagen (la de la promo, la de la nota o la miniatura del video), y el reproductor después, según el modo:
  - `poster`: nunca carga el reproductor y muestra solo la imagen, sin marca; el aviso “Video de YouTube…” aparece al pasar el mouse. Se usa en Modo Contenido, en el editor de layout y en las miniaturas de los bloques dentro de una nota.
  - (Hubo un modo `click`, que cargaba el reproductor al tocar un ▶ propio. Se quitó: es un video de fondo y no lleva íconos.)
  - `loop`: lo carga cuando la promo está por entrar en pantalla (`IntersectionObserver`, 200 px antes). Se usa en la vista previa del sitio, en el futuro sitio público y en la vista de la promo del editor. Con “reducir movimiento” activado en el sistema, queda la imagen fija.
- **El reproductor:**
  - va sin sonido, en loop, sin controles ni videos relacionados;
  - se carga desde `youtube-nocookie.com`;
  - no recibe clics, así que la promo sigue llevando a la nota;
  - cubre el recuadro como `object-fit: cover`.
- **Solo el video, sin textos de YouTube** (pedido del usuario: que no se mezcle con los títulos). El reproductor muestra el título del video y el canal arriba y su logo abajo, y YouTube ya no permite ocultarlos con parámetros (`showinfo` y `modestbranding` fueron dados de baja). Se combinan tres medidas:
  - **La imagen tapa el arranque.** La imagen queda encima del reproductor hasta que este avisa que está reproduciendo, y recién ahí se desvanece. Así no se ven la carga ni el título inicial. El aviso usa `enablejsapi=1` y `postMessage`. Se aceptan solo mensajes con origen `youtube-nocookie.com` que vengan de ese iframe, y de cada mensaje solo se lee un número (`youTubePlayingFromMessage`). No se carga la API de YouTube (`iframe_api`). Si el video nunca arranca (autoplay bloqueado, sin conexión), queda la imagen.
  - **Recorte.** El reproductor es 80 px más alto arriba y abajo que el video. El video ocupa justo el recuadro, y las franjas donde YouTube pone el título y el logo quedan fuera, recortadas.
  - **Sin interacción.** El reproductor no recibe el mouse (`pointer-events: none`), así que no aparecen los textos que YouTube muestra al pasar por encima. También van `iv_load_policy=3` (sin anotaciones) y `fs=0`.
  - En el sitio, el panel no agrega texto sobre el video. La marca “Video” se ve solo en el panel (modo `poster`).
- **Tramo del loop** (pedido del usuario: “necesito unos 30 seg nada más”). `PromoVideo.length` guarda cuántos segundos del video se repiten, desde `start`.
  - Es un número entero entre 3 y 120.
  - Sin valor son 30 segundos. Eso incluye las promos guardadas antes de que existiera el tramo, que en la primera versión se repetían enteras: el usuario lo vio así y se corrigió.
  - `0` es la elección explícita de repetir el video entero, con el loop de YouTube.
  - En el editor se elige en “Tramo que se repite”.
  - Al cargar el reproductor, el panel le pide que avise su estado y repite el pedido cada 250 ms, durante 10 s como mucho, hasta que conteste, como hace la API de YouTube.
  - El reproductor se carga con `end = start + length` y sin el loop de YouTube, porque `loop=1` vuelve al segundo 0 e ignora `start`.
  - El panel escucha el segundo actual (`infoDelivery.currentTime`). Al llegar al final del tramo, o si el video termina, manda `seekTo(start)` y `playVideo` por `postMessage`. No se carga `iframe_api`.
  - La imagen no vuelve en el salto, para que no parpadee. Sí vuelve si el video termina o se reinicia, para tapar la pantalla final.
  - **Qué se descarga:** YouTube nunca descarga el video entero. Transmite por partes y pide solo un poco más adelante de lo que se reproduce. Con un tramo, el reproductor no avanza más allá del final, así que lo que se baja ronda los segundos del tramo, más el reproductor de YouTube, que se carga igual (~1 MB, una vez por página y luego en caché).
  - **Bajar el clip desde YouTube** (consultado por el usuario: pegar la URL y guardar 30 s en MP4 automáticamente): no se hace. Las condiciones de YouTube no permiten descargar videos fuera de su reproductor, salvo el dueño desde YouTube Studio. Además, el navegador no puede hacerlo, porque necesitaría un servidor. El camino previsto es partir del archivo original del medio, o del que el dueño baja de YouTube Studio.
  - **Alternativa más liviana, pendiente de backend:** un clip propio de 30 s en MP4/WebM, sin sonido y en `<video loop muted playsinline>`, pesa entre 1 y 3 MB y no carga nada de YouTube. Requiere subir y alojar archivos (módulo Archivos/S3), que hoy está fuera del alcance.
- **Línea de tiempo para elegir el tramo** (pedido del usuario), en `SegmentTimeline`.
  - La duración del video la avisa el reproductor de la vista de la promo (`infoDelivery.duration`), sin API de YouTube ni claves. Mientras no la avisa, se puede escribir el inicio a mano (“Empieza en”, como `1:05`).
  - La barra va de 0 al final del video y marca el tramo; el tramo se mueve con el mouse o con el teclado. El control real es un deslizador nativo, accesible e invisible sobre la barra, que muestra el foco.
  - El tramo nunca se pasa del final: el inicio máximo es la duración menos el tramo.
  - El cambio se aplica al soltar el mouse, o medio segundo después de la última tecla, para no recargar el reproductor en cada paso. La vista de la promo vuelve a cargar con el tramo nuevo.
  - Se guardan solo dos números: `start` y `length`. El enlace del campo se actualiza con `?t=`.
- **Sin íconos del reproductor** (pedido del usuario: que no se vean los de play y pausa). Con `controls=0`, YouTube igual muestra un ▶ grande si no arranca, la rueda de carga, el ícono de pausa si el navegador lo pausa, y la pantalla final.
  - El video solo se ve mientras está reproduciendo (estado 1). En cualquier otro estado la imagen lo tapa.
  - La excepción es la carga breve, de hasta 1,5 s, al volver al inicio del tramo: ahí se sigue viendo el último cuadro, así no parpadea.
  - Si el navegador lo pausa (pestaña en segundo plano, ahorro de energía), el panel lo reanuda con `playVideo`, porque nadie puede pausarlo: no recibe clics.
  - **Ningún ícono propio** (pedido del usuario: “es un video que funciona como de fondo”). Se quitaron la marca “▶ Video” de Modo Contenido y el ▶ que aparecía con “reducir movimiento”. En el panel, el aviso queda como texto al pasar el mouse.
  - **Accesibilidad:** con “reducir movimiento” activado en el sistema, el video no arranca y queda la imagen fija. Pendiente, a decidir: WCAG 2.2.2 (*Pausar, detener, ocultar*, nivel A) pide que un contenido en movimiento de más de 5 segundos que arranca solo pueda pausarse. Hoy solo se respeta “reducir movimiento”. Si el sitio público tiene que cumplir esa pauta, la opción discreta sería un control de pausa que aparezca solo con el foco del teclado.
- **Por qué no el paquete `lite-youtube`** (justinribeiro/lite-youtube, propuesto por el usuario): la carga sería la misma, porque lo pesado es el reproductor de YouTube y se carga igual en los dos casos. Además, para saber cuándo arranca el video, ese paquete carga `iframe_api`, que suma peso. Y su reproductor vive en un *shadow DOM*, lo que complica el recorte y la imagen encima. Se mantiene el componente propio con la misma técnica.
- **Conexión anticipada:** al acercar el mouse se precalienta la conexión (`preconnect`), como hace lite-youtube-embed.
- **Sin dependencias nuevas:** es la misma técnica que *lite-youtube-embed*, en un componente propio de React.

## Consecuencias

- Una misma nota puede tener una promo llamadora y seguir con su título informativo en su página. Cada portada puede seguir ajustando el texto por bloque.
- Una portada con varios videos solo carga los reproductores de las promos que se ven. En el editor no se carga ninguno.
- **Privacidad:** al reproducirse el video, el navegador se conecta a YouTube (youtube-nocookie no deja cookies hasta reproducir). La miniatura sale de `i.ytimg.com`.
- **Pendiente:**
  - otros proveedores de video (Vimeo, propios), cuando haya módulo Archivos;
  - promos distintas por portada o por bloque, más allá del Título y Copete Portada;
  - verificar en el servidor que el video existe y es público;
  - confirmar con YouTube real los avisos de estado y el alto de las franjas recortadas. Las pruebas usan un reproductor simulado, porque el entorno de pruebas no tiene acceso a YouTube. Si YouTube cambia su protocolo, se sigue viendo la imagen: nunca el título.
