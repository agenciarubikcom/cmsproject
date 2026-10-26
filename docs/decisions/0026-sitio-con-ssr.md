# ADR 0026: el sitio público se dibuja en el servidor (SSR)

- **Estado:** aceptada. **Etapa 1 implementada** (2026-10-25); en la práctica también salen del servidor las secciones y las páginas de Portada (ver abajo).
- **Fecha:** 2026-10-25
- **Relacionadas:** ADR 0025 (sitio público, primera versión), 0023 (API local), 0010 y 0020 (plantillas), 0022 (menús).
- **Reemplaza (cuando se implemente):** el armado del sitio en el navegador de ADR 0025.

## Contexto

El usuario vio el código fuente del sitio y preguntó si estaba bien que no hubiera nada de SEO. No lo está:
- el servidor manda un HTML vacío y la página se arma con JavaScript;
- las redes (WhatsApp, Facebook, X, LinkedIn) no ejecutan JavaScript, así que al compartir una nota no muestran título, bajada ni imagen;
- los buscadores indexan peor y más lento.

Se compararon dos caminos:
- **inyectar solo los metadatos y el contenido principal** en el HTML: rápido, pero deja dos versiones de cada página para mantener;
- **dibujar toda la página en el servidor (SSR).**

El usuario eligió «la mejor opción a futuro»: **SSR completo, por etapas**.

## Diagnóstico del código actual (2026-10-25)

- **Piezas visuales del sitio** (`SiteLayout`, `BlockGridView`, `BlockFrame`, `NoteTemplateView`, `SectionElements`, `SiteChrome`, `ModuleView`, `RichTextView`): no usan `window`, `document` ni `localStorage` al dibujarse. **Sirven tal cual en el servidor.**
- **Los diez stores** (Archivos, General, Categorías, Usuarios, Contenidos, Banners, Plantillas, Módulos, Portada y Menús) **cargan sus datos en un efecto** y mientras tanto muestran «Cargando…». En el servidor los efectos no corren: dibujarían solo eso. **Es el cambio principal.**
- **Tres ajustes puntuales:**
  - `useMediaUrl` resuelve la dirección de un archivo en un efecto, así que en el servidor las imágenes saldrían vacías. En el sitio la dirección es fija (`/api/public/media/<id>/file`) y puede salir directamente al dibujar;
  - `useSiteBreakpoint` mide la ventana, y el servidor no la conoce. Dibujar «escritorio» y corregir en el navegador produce saltos y diferencias al hidratar. **El tamaño se resuelve con CSS:** la grilla de bloques ya tiene sus reglas por media query (`.block-grid`) cuando no se fuerza un tamaño;
  - `PromoMedia` usa APIs del navegador solo en efectos o después de que el video arranca: no traba.

## Decisión propuesta

### Tecnología: React Router 7 en modo *framework*

- **Por qué:** el proyecto ya usa React Router 7.18 y Vite, así que es la misma base. Suma lo que falta: datos por ruta en el servidor (`loader`), metadatos por ruta (`meta`), dibujo en el servidor e hidratación, y respuestas con su código HTTP (404 de verdad).
- **Alternativas descartadas:**
  - Next.js: otra estructura completa;
  - Astro: un segundo sistema al lado de React.
- **Alcance:** solo el sitio. El panel sigue siendo una app de navegador, como hoy.

### Cómo llegan los datos

- **En el servidor:** cada ruta pide lo que necesita en su `loader`, en el mismo proceso que la API, sin pasar por HTTP. Así sigue rigiendo un solo filtro de «solo lo publicado» (`server/public`).
- **Stores con datos ya cargados:** cada store acepta datos iniciales y, si los recibe, dibuja con ellos sin esperar ni mostrar «Cargando…».
  - **En el sitio:** los datos salen del `loader`.
  - **En el panel:** todo sigue igual.
  - Es un cambio acotado y parejo en los diez stores, con una prueba que verifique que ninguno queda en «Cargando…» en el servidor.
- **En el navegador:** se hidrata con los mismos datos que se usaron en el servidor (sin pedirlos de nuevo). Al navegar entre páginas, los `loader` traen lo nuevo.

### Qué lleva cada página en el HTML del servidor

- Título y `description`.
- URL canónica.
- Open Graph y Twitter Card (título, bajada, imagen y tipo `article`).
- `lang`.
- **En las notas:** JSON-LD `NewsArticle` (titular, imagen, fechas, autor, medio).
- **En todas:** el contenido completo, accesible sin JavaScript.

Además:
- `sitemap.xml`, con las notas publicadas y las secciones, y `robots.txt`;
- 404 con código HTTP 404 para lo que no existe o no está publicado.

### Caché y publicación

- **Caché en memoria por página**, que se invalida cuando el panel guarda algo que la afecta (noticias, Portada, plantillas, menús, banners, General).
- **Lo que no se guarda en caché:** el banner y el HTML aislado se arman en el navegador después de hidratar y solo con consentimiento, como hoy. El código publicitario nunca corre en el servidor.

### Etapas

1. **Base y notas:**
   - modo framework en el sitio y stores con datos iniciales;
   - imágenes y tamaño de pantalla resueltos para el servidor;
   - `/nota/<slug>` dibujada en el servidor con todos los metadatos y JSON-LD;
   - `sitemap.xml`, `robots.txt` y 404 reales.
   - Desde acá, compartir una nota en redes ya funciona.
2. **Secciones:** `/seccion/<slug>` en el servidor.
3. **Home y páginas de Portada:** grilla, módulos y banners, con el tamaño resuelto por CSS.
4. **Caché con invalidación al publicar,** y medición de tiempos.

Cada etapa deja el sitio funcionando. Lo que todavía no está en el servidor sigue armándose en el navegador.

### Cómo corre

- **En desarrollo:** el sitio pasa a ser su propio servidor de Node con SSR, en el mismo puerto 5175, y `npm run dev` lo sigue levantando.
- **Para publicar:** `react-router build` genera el servidor y los archivos del navegador.
- **Probar como en producción:** `npm run build` y después `npm run start:site`, con la API corriendo (`npm run dev:api`). El sitio compilado queda en http://localhost:5175. El servidor es propio (`server/site.ts`); ver «Servidor de producción» más abajo.

## Para decidir

1. **Direcciones de las notas.** Recomiendo mantener **`/nota/<slug>`**: es estable aunque la nota cambie de sección, y ya es la que usa el sitio. La alternativa `/<sección>/<slug>` agrega la sección a la dirección, pero cambia cuando la nota se mueve (habría que redirigir).
2. **Dirección pública para la URL canónica y Open Graph.** Recomiendo usar *General › Información › Dirección del sitio* (`siteUrl`). Si está vacía, se usa la local (`http://localhost:5175`), con un aviso.
3. **Arrancar por la etapa 1** (base y notas).

## Decisiones del usuario (2026-10-25)

1. **Direcciones de las notas: `/<sección>/<slug>`**, en lugar de la recomendada `/nota/<slug>`. La sección es la propia de la nota, aunque sea una subcategoría.
2. **Base canónica:** la de General: `seo.canonicalBase`, si no `info.siteUrl`, si no la local.
3. **Arrancar por la etapa 1.**

## Implementación (etapa 1)

### Lo que cambió respecto de la propuesta

- **Datos por HTTP interno, no en el mismo proceso:** el servidor del sitio es su propio proceso (React Router dev / `react-router build`), así que los `loader` piden lo publicado a la API interna (`API_URL`, por defecto `http://127.0.0.1:3001/api/public/site`), con una caché de 10 s (`siteData.server.ts`). Sigue habiendo un solo filtro de «solo lo publicado» (`server/public`).
- **Todas las páginas salen del servidor desde ya:** al darles a los stores sus datos ya cargados, la Home, las páginas de Portada y las secciones también se dibujan completas en el servidor, no solo las notas. Las etapas 2 y 3 quedan para ajustar lo que falta (ver *Pendiente*).

### Piezas

- **Configuración:** `react-router.config.ts` (`appDirectory: src/site`, `ssr: true`, salida en `dist-site/`, *future flags* de v8 activados) y `vite.site.config.ts` (`reactRouter()`, modo `public`, proxy de `/api` para el navegador, dependencias declaradas en `optimizeDeps`).
- **`src/site/routes.ts`:**

| Ruta | Módulo | Qué hace |
|---|---|---|
| `/` y `/:slug` | `routes/page.tsx` | Páginas de Portada (404 si no existe) |
| `/seccion/:slug` | `routes/section.tsx` | Sección activa (404 si no existe) |
| `/:section/:slug` y `/nota/:slug` | `routes/note.tsx` | Noticia publicada. **301** a su dirección canónica si la sección no coincide o es una dirección vieja; 404 si no está publicada |
| `/sitemap.xml`, `/robots.txt` | `routes/sitemap.ts`, `routes/robots.ts` | Mapa del sitio y robots. Se permite `/api/public/media/`, que piden las redes para la imagen al compartir |
| `*` | `routes/not-found.tsx` | 404 de verdad |

- **`root.tsx`:**
  - `Layout`: `<html lang>` y, en `<head>`, `<Meta/>`, el estilo `--site-*` y las fuentes de General;
  - `loader`: lo publicado y General; `shouldRevalidate: false`, así se trae una vez y las rutas validan en el servidor al navegar;
  - `ErrorBoundary` con el aspecto del sitio y `noindex`.
- **`SiteProviders.tsx`:** los diez stores con `preloaded`. Los de documentos usan las cargas sincrónicas nuevas de sus repositorios (`loadPortadaNow`, `loadSettingsNow`, etc.).
- **`seo.ts`** (puro): `noteMeta` (título con la plantilla, descripción, canónica, Open Graph de artículo, Twitter Card, `article:*`, autor y JSON-LD `NewsArticle`), `pageMeta`, `shareImage` (biblioteca o https; nunca data URI), `siteBase` y `sitemapXml`.
- **Direcciones:** `notePath(nota, categorías)` (puro) y `useNoteHref()`. `RESERVED_CATEGORY_SLUGS` (`seccion`, `nota`, `api`, `assets`) en `validateCategory`, que aplican el panel y la API.
- **Ajustes para el servidor:**
  - el estilo y las fuentes de General no usan el portal sin `document`;
  - `useMediaUrl` da la dirección pública al dibujar;
  - `useSiteBreakpoint` arranca como escritorio en el sitio y se ajusta al montar, así la hidratación coincide;
  - el consentimiento se lee con `useSyncExternalStore`;
  - se borraron `site.html`, `src/site/main.tsx` y `SiteApp.tsx`.

### Verificación

- **Código fuente de una nota** (`curl`, con el servidor de `npm run dev`): título con la plantilla, `description`, canónica `https://eldiariodemo.example/economia/…`, `og:*` de artículo con imagen absoluta, Twitter Card `summary_large_image`, `article:*`, autor, JSON-LD `NewsArticle` y el contenido completo, sin «Cargando…». La Home y la sección salen completas, con 13 y 5 enlaces a noticias.
- **Códigos HTTP:**
  - `/nota/<slug>` y `/<otra-sección>/<slug>` → **301** a la canónica;
  - noticia en revisión, dirección inexistente, nota o sección inexistente → **404**;
  - `sitemap.xml` con 33 direcciones absolutas y `robots.txt` con el mapa.
- **Navegador:**
  - hidrata sin diferencias entre servidor y navegador (**corregido después**: ver «Errores encontrados al probar la versión compilada»);
  - la navegación interna cambia de nota sin recargar y actualiza título, canónica y Open Graph;
  - en pantalla angosta pasa al diseño móvil después de hidratar.
- **Pruebas:** `tests/unit/siteSsr.test.tsx`. Cubre metadatos, imagen para compartir, base canónica, sitemap, nombres reservados y **el sitio completo dibujado con `renderToString` sin «Cargando…»**. También `tests/unit/publicSite.test.ts` (`notePath`).
- **Problema encontrado y resuelto:** Vite reoptimizaba dependencias al cargar la página y respondía «Outdated Optimize Dep» al punto de entrada, así que la página no se hidrataba. Se declararon las dependencias en `optimizeDeps.include`.

### Pendiente

- **Aviso conocido y ajeno al compilar** (`The envFile option is deprecated`): lo emite @react-router/dev 7.18 en sus compiladores internos con Vite 8. Se va con React Router 8, que también afecta al panel.
- ~~Tamaño de pantalla~~: resuelto con CSS (ver «Tamaño de pantalla por CSS»).
- ~~Caché con invalidación al publicar~~ (etapa 4): resuelta con la versión de lo publicado y el borrado de la caché de Cloudflare (ADR 0029).
- ~~Datos por página~~: resuelto en parte (ver «Datos por página»).
- ~~Servidor de producción~~: resuelto con `server/site.ts` (ver abajo).

### Datos por página (2026-10-26)

El usuario pidió seguir con los pendientes, en este orden: datos por página, tamaño por CSS, caché, páginas de tags, autor y búsqueda, y vista previa de borradores.

- **Qué viaja al navegador:** el `loader` de `root.tsx` manda `browserSite(site)` (`siteData.server.ts`, una copia por cada carga de la API):
  - las notas sin `body` ni `embeds`, porque en el sitio solo los usa la nota que se ve;
  - los archivos sin nombre interno, etiquetas de la biblioteca, huella, peso ni fechas.
- **La nota que se ve:** la ruta de la nota (`routes/note.tsx`) manda su `content` (cuerpo y bloques), y `NoteView` lo suma a la nota del store. Al navegar a otra nota, su `loader` (`.data`) trae el suyo.
- **El servidor no cambia:** sigue usando todo para validar, armar el SEO y el mapa del sitio.
- **Medido (confirmado), datos para hidratar:**

  | Momento | Tamaño |
  |---|---|
  | Antes de mover las imágenes a la biblioteca (ADR 0027) | 251 KB |
  | Después de moverlas | 101 KB |
  | Con datos por página | 81 a 84 KB |

  Las páginas comprimidas pesan entre 27 y 30 KB.
- **Lo que queda (propuesto):** unos 42 KB son los documentos (plantillas 13, Portada 11, banners 6, módulos 6, General 5, menús 1), que casi toda página usa: la cabecera resuelve menús que enlazan páginas de Portada, y las plantillas pueden tener módulos y banners. Mandar solo los que usa cada página exige que cada ruta sepa cuáles necesita. No se hizo, porque la mejora (unos 10 KB comprimidos) no justifica el riesgo hoy.
- **Prueba:** `siteSsr.test.tsx` («datos por página»).

### Tamaño de pantalla por CSS (etapa 3, 2026-10-26)

- **Problema (confirmado):** el servidor dibujaba escritorio y el navegador corregía al montar, lo que producía un salto en el celular. Adivinar el dispositivo en el servidor no sirve con una caché compartida: el usuario va a usar Cloudflare, y le daría a un celular el HTML de escritorio.
- **Decisión:** las piezas del sitio aceptan `'auto'` (`ViewBreakpoint`, `src/features/general/site/responsive.ts`).
  - Dibujan una sola vez y dejan en variables CSS lo que cambia en cada tamaño (`rbVars`: `--gc-d`, `--gc-t`, `--gc-m`…), con su clase (`rb-gc`, `rb-gtc`, `rb-pi`, `rb-ord`, `rb-fs`, `rb-nts`, `rb-nss`, `rb-gr`).
  - Lo que no se ve en un tamaño lleva `rb-hide-<tamaño>`.
  - `responsiveCss` arma las media queries con los breakpoints de General, y `root.tsx` las pone en el `<head>` (`#site-responsive`), junto con las de las celdas de las grillas.
  - El panel y sus vistas previas siguen pasando un tamaño fijo y no cambian.
- **Qué se resuelve así:**
  - Portada: columna y fila de cada región; fuera de escritorio, apiladas.
  - Grillas: `GridCellsView` con `layouts`, porque un módulo angosto usa la distribución de móvil también en escritorio.
  - Módulos: columnas de las tarjetas y distribución de la grilla en cada tamaño, con `moduleResponsive` y las mismas reglas que un tamaño fijo.
  - Marco de los bloques (`BlockFrame`): el encabezado se arma por tamaño y se dibuja una variante por cada forma distinta (casi siempre, una sola).
  - Plantillas de notas y secciones:
    - tamaños de título, bajada y letra (`scaleFont`);
    - margen lateral de contenedor y regiones (máximo 16 px en móvil);
    - columnas lado a lado o apiladas, con orden invertido opcional;
    - regiones y elementos ocultos por dispositivo;
    - columnas del listado de sección.
  - Banners (`ResponsiveSiteBanner`): el espacio de cada dispositivo, visible solo en su tamaño.
    - El código publicitario corre solo en el que coincide con la pantalla (`matchMedia` con `useSyncExternalStore`), y se vuelve a evaluar si cambia el ancho.
    - Las imágenes van diferidas (`loading="lazy"`), para que no se descarguen las ocultas.
    - Los banners dentro de las notas, que antes usaban siempre la versión de escritorio, ahora usan la de cada dispositivo.
- **Verificado en el navegador (confirmado):**
  - con 1500 px, las regiones van lado a lado (9 + 3 columnas);
  - con 375 px, van apiladas, solo se ven los banners móviles y no hay desborde horizontal;
  - en la nota, el código de Google Ads corrió solo en la versión que corresponde;
  - sin errores de hidratación.
  - Con 1400 px se ve la versión de tablet, porque en la General de la base local el corte de escritorio es 1440 px.
- **`useSiteBreakpoint`** queda solo para el panel.
- **Pruebas:** `tests/unit/siteResponsive.test.tsx`.

### Servidor de producción (`npm run start:site`)

- **Por qué uno propio (confirmado):** `react-router-serve` no reenvía `/api`, así que en la versión compilada no cargaban las imágenes de `/api/public/media/…`. Además, escucha en todas las interfaces y en el puerto 3000, o en otro libre si ese está ocupado.
- **Qué hace `server/site.ts`** (Express, igual que `react-router-serve`):
  - archivos con huella en `/assets` con caché de un año (`immutable`);
  - compresión;
  - SSR con `@react-router/express`;
  - reenvío a la API **solo de lo público**: GET y HEAD de `/api/public/*`, sin cookies. El resto de `/api` responde 404 desde el sitio, así el panel y las sesiones no quedan expuestos.
- **Dónde escucha:** `127.0.0.1:5175`. Se cambia con `SITE_HOST`, `PORT` y `API_URL`.
- **`NODE_ENV=production` antes de cargar React:** los `import` estáticos se evalúan antes que el resto del código. Si no, React cargaba su versión de desarrollo y fallaba («dispatcher.getOwner is not a function»).
- **Actualizaciones (confirmado):**
  - lo que se publica en el panel aparece en el sitio compilado a los 10 s como mucho, por la caché de `siteData`;
  - un cambio de código necesita `npm run build` otra vez. No hay recarga en caliente: eso es solo de `npm run dev`.
- **Medido (nota de ejemplo):** 122 KB de HTML; 32 KB comprimido.

### Errores encontrados al probar la versión compilada (confirmados y corregidos)

1. **La hidratación no coincidía y React rehacía la página entera en el navegador.** Pasaba también en desarrollo; antes no se había notado. Eran dos causas:
   - `SiteThemeStyle` no dibujaba nada en el servidor pero sí un `<style>` en el navegador. En modo `public` ya no dibuja nada, porque `root.tsx` pone el tema y las fuentes en el `<head>`.
   - Las fechas: según la versión de ICU, la hora sale con espacio angosto (U+202F) o con espacio duro (U+00A0), y la zona era la de la máquina. Ahora se formatean con `formatInSiteZone` (`lib/dates.ts`): zona del medio (General › Identidad, la fija `SiteProviders`) y espacios comunes. En el panel, sin zona fijada, sigue la del navegador.
2. **Bucle de redirecciones al navegar con un clic hacia una nota.** El navegador pide `<ruta>.data`, y el `loader` comparaba `request.url` con la canónica: redirigía a la misma nota sin fin (cientos de pedidos con código 202). Ahora compara con los parámetros de la ruta.
- **Pruebas:** `tests/unit/siteSsr.test.tsx` («hidratación sin diferencias»).
- **Verificado en el navegador:** Home, nota y sección, en desarrollo (5175) y compilado (5185). Sin errores en la consola, navegación sin recargar y ninguna imagen rota.

