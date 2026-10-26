# ADR 0033: el panel en `/cms-edit`, en el dominio del sitio

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-26
- **Relacionadas:** ADR 0023 (API y sesiones), 0026 (sitio con SSR), 0029 (caché y Cloudflare).

## Contexto

El usuario preguntó si no debería haber una dirección como `/cms-edit` para entrar al administrador. Se le presentaron dos opciones:

- **Un subdominio propio, por ejemplo `cms.tudiario.com`:** era la recomendada, por el aislamiento y porque Cloudflare Access es más simple de configurar.
- **Una ruta del sitio:** es la que eligió, con `/cms-edit`.

Hasta ahora, el panel vivía en la raíz de su propio servidor (`localhost:5173`).

## Decisión

- **Dirección:** el panel vive en `/cms-edit` del mismo dominio del sitio. En producción, `https://tudiario.com/cms-edit`.
- **Panel (compilación):**
  - `base: '/cms-edit/'` en `vite.config.ts`;
  - el router usa `basename` (`PANEL_BASE` de `lib/api.ts`);
  - las rutas internas del panel no cambian (`/contenidos`, `/login`…).
- **Pedidos a la API:** van a `/cms-edit/api/...` (`apiUrl`, que usan `api()`, las imágenes y la subida de archivos). El servidor los reenvía a la API sin el prefijo.
- **Producción (`server/site.ts`):**
  - sirve lo compilado del panel (`dist/`) en `/cms-edit`, con sus archivos con huella en caché un año (`immutable`);
  - la página del panel nunca va en caché (`no-store`, también en Cloudflare) y lleva `X-Robots-Tag: noindex`;
  - reenvía `/cms-edit/api/*` a la API tal cual, con la cookie y el origen, que la API sigue controlando;
  - fuera de `/cms-edit`, la API sigue cerrada: solo `/api/public/*` (GET y HEAD), y el resto da 404.
- **Cookie de sesión:** `Path=/cms-edit` (`COOKIE_PATH`), así nunca viaja a las páginas del sitio. Al cerrar sesión se borra también la de antes, con `Path=/`.
- **Orígenes permitidos:** por defecto se suma el del sitio local (`localhost:5175`). En producción, `ALLOWED_ORIGINS` tiene que incluir el dominio del sitio, por ejemplo `https://tudiario.com`.
- **Desarrollo:** el panel queda en http://localhost:5173/cms-edit/. También se abre desde el sitio, en http://localhost:5175/cms-edit/, como en producción: el servidor de desarrollo del sitio lo reenvía al del panel.
- **Reservas:** las categorías no pueden usar `cms-edit`, y `robots.txt` tiene `Disallow: /cms-edit`.
- **Enlace de vista previa (ADR 0031):** con el panel en el dominio del sitio, se arma con ese mismo dominio. En desarrollo, el panel en el puerto 5173 apunta al sitio en el 5175.

## Cloudflare (propuesto)

- **Cache Rule del sitio:** tiene que excluir `/cms-edit*`, con «Bypass cache». Aunque el servidor responde `no-store`, conviene que la regla no lo contemple.
- **Cloudflare Access:** para proteger el panel antes de la pantalla de inicio de sesión, se puede crear una aplicación para el dominio con la ruta `cms-edit`. Así, solo pueden llegar los mails de la agencia o quien tenga un código.
- **El nombre no protege:** `/cms-edit` no es secreto. Lo que protege es el inicio de sesión y, sobre eso, Access.

## Verificación

- **Confirmado, en el sitio compilado (`start:site`):**
  - `/cms-edit`, `/cms-edit/` y `/cms-edit/contenidos` sirven el panel con `no-store`, y sus archivos con caché larga;
  - `/cms-edit/api/auth/state` responde a través del servidor;
  - un `POST` con un origen ajeno da «Origen no permitido»;
  - `/api/notes` desde el sitio da 404;
  - en el navegador, el panel abre en `/cms-edit/login`.
- **Pruebas:** todas pasan. Las dos de `siteSsr` que recargan todos los módulos del sitio ahora tienen 30 s de límite: con todas las pruebas en paralelo a veces pasaban de 5 s. Era la falla intermitente que aparecía de vez en cuando.
- **Sin probar:** iniciar sesión en `/cms-edit` (requiere la contraseña del usuario) ni desde el puerto 5175 en desarrollo. Hay que reiniciar `npm run dev`.
