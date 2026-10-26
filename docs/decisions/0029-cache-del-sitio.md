# ADR 0029: caché del sitio que se borra al publicar (Cloudflare)

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-26
- **Relacionadas:** ADR 0026 (sitio con SSR, etapa 4), 0023 (backend local), 0028 (tablas por ítem).

## Contexto

El servidor del sitio guardaba lo publicado 10 s. Lo nuevo tardaba hasta 10 s en verse, y cada 10 s se volvía a pedir todo aunque nada hubiera cambiado. El usuario pidió una caché que se borre al publicar y avisó que va a usar Cloudflare delante del sitio («voy a usar cloudflare tambien»).

## Decisión

### Versión de lo publicado

- **Qué es:** `siteVersion` (`server/public/version.ts`), una huella calculada con una sola consulta. Por cada tabla que alimenta el sitio toma la cantidad de registros y la suma de sus versiones, y además cuenta las notas programadas cuya hora ya llegó.
- **Qué la cambia:** cualquier alta, baja o guardado, y una nota programada que pasa a verse sola, aunque en la base no cambie nada.
- **No depende de las rutas que guardan:** también la cambian los scripts (`db:import`, `db:mover-imagenes`) y una restauración.
- **Endpoint:** `GET /api/public/version` (`no-store`).

### Servidor del sitio

- **Cuándo pide los datos:** `siteData()` pregunta la versión como mucho una vez por segundo y vuelve a pedir lo publicado solo si cambió. Lo que se publica se ve en el próximo pedido.
- **Si la API no responde:** se siguen usando los datos que ya había. Si no había, la página responde error.

### Encabezados de las páginas

Los pone `server/site.ts` (producción), con `pageCacheControl` (`server/cache/pages.ts`):

| Respuesta | `Cache-Control` |
|---|---|
| 200, 301 y 308 (páginas y sus datos al navegar, `.data`) | `public, max-age=0, s-maxage=<SITE_EDGE_SECONDS>, stale-while-revalidate=60` |
| 404 y 410 | `public, max-age=0, s-maxage=60` (como mucho) |
| Otros (errores del servidor) | `no-store` |

- **Navegador y caché compartida:** el navegador siempre consulta, y la caché compartida (Cloudflare) guarda la página.
- **Lo que ya trae su caché la conserva:** `robots.txt` y `sitemap.xml`, 300 s; `/assets`, un año (`immutable`); las imágenes de la biblioteca, un día, porque el contenido de un id no cambia (antes eran 300 s).
- **`SITE_EDGE_SECONDS`:** por defecto 60. Con el borrado de Cloudflare configurado conviene 86400: lo publicado se ve igual al instante.

### Borrado de la caché de Cloudflare

- **Cómo funciona:** `watchEdgePurge` (`server/cache/cloudflare.ts`) corre en la API (`server/index.ts`). Cada 5 s mira la versión y, si cambió, llama a `POST /zones/<zona>/purge_cache` de Cloudflare.
- **Qué borra:** los dominios de `CLOUDFLARE_PURGE_HOSTS` o, sin ese valor, toda la zona.
- **Si falla:** reintenta en la vuelta siguiente; el cambio no se pierde.
- **Credenciales:** solo con `CLOUDFLARE_ZONE_ID` y `CLOUDFLARE_API_TOKEN` en el entorno o en `.env.local`. El token vive solo en el servidor y nunca se registra ni se manda al navegador. Sin estas variables no hace nada.
- **Por qué todo el sitio y no página por página:** saber qué páginas cambian con cada guardado es frágil (menús, módulos, Portada y plantillas aparecen en muchas). Borrar todo el sitio es simple y seguro, y Cloudflare vuelve a llenar la caché con las visitas.

## Cómo configurarlo en Cloudflare (propuesto)

1. **Token:** en Cloudflare, *My Profile › API Tokens › Create Token*, con el permiso *Zone › Cache Purge › Purge* solo para la zona del sitio. Copiá el id de la zona (*Overview*, a la derecha).
2. **Variables:** en el servidor (o en `.env.local`):

   ```
   CLOUDFLARE_ZONE_ID=<id de la zona>
   CLOUDFLARE_API_TOKEN=<token>
   CLOUDFLARE_PURGE_HOSTS=www.tudiario.com
   SITE_EDGE_SECONDS=86400
   ```

3. **Cache Rule:** Cloudflare no guarda HTML si no se le indica. Creá una regla (*Caching › Cache Rules*) para el dominio del sitio con *Eligible for cache* y *Edge TTL: Use cache-control header if present*. Que no incluya el panel ni `/api/` (salvo `/api/public/media/`).
4. **Comprobarlo:** pedí una página dos veces y mirá `cf-cache-status: HIT`. Publicá algo y, en unos segundos, el log de la API dice «Caché de Cloudflare borrada».

- **Inferido:** el sitio no pone cookies (el consentimiento queda en el navegador), así que Cloudflare puede guardar las páginas sin mezclar lectores.
- **Inferido:** el borrado por dominio (`hosts`) está disponible en todos los planes de Cloudflare, pero no lo pude comprobar desde acá. Si la API responde error, dejá `CLOUDFLARE_PURGE_HOSTS` vacío y se borra toda la zona.

## Verificación (confirmada)

- `tests/unit/siteCache.test.ts`:
  - la versión cambia al guardar una nota y cuando una programada llega a su hora;
  - el borrado se hace solo cuando la versión cambia, reintenta si Cloudflare falla y nunca registra el token;
  - los encabezados de cada tipo de respuesta.
- **Sitio compilado** (`start:site` con `SITE_EDGE_SECONDS=86400`):
  - portada, nota, `.data` y la redirección `/nota/…` llevan la caché compartida;
  - el 404, 60 s;
  - `robots.txt` y `sitemap.xml` conservan la suya;
  - las imágenes, un día.
- **No probado:** contra una zona real de Cloudflare.
