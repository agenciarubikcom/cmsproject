# ADR 0031: vista previa de notas sin publicar con un enlace

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-26
- **Relacionadas:** ADR 0026 (sitio con SSR), 0029 (caché), 0017 y 0023 (permisos y sesiones).

## Contexto

Era un pendiente del sitio, y el usuario lo incluyó en la lista que pidió hacer. El panel ya tenía vista previa, pero solo para quien entra al panel. Faltaba mostrarle una nota sin publicar, con el diseño real del sitio, a alguien sin acceso: una fuente, un editor externo o un anunciante.

## Decisión

### Enlace

- **Quién lo crea:** quien puede editar la nota, con el mismo permiso que para guardarla (`editNoteProblem`). Se crea desde el editor de noticias: «Enlace de vista previa», en el encabezado de la vista previa en vivo.
- **El token:** 256 bits aleatorios, que se muestran una sola vez. En la base queda su SHA-256, como en las sesiones, en la tabla `preview_links` (`id` = hash, `note_id`, `created_by`, `created_at`, `expires_at`, `revoked_at`). Migración `0006_vista_previa`.
- **Vigencia:** vence a las 48 horas (`PREVIEW_HOURS`).
- **Revocar:** «Revocar los enlaces de esta nota» revoca todos los vigentes de esa nota.
- **Si se borra la nota:** sus enlaces se borran con ella (clave foránea en cascada).
- **Qué se ve:** la versión guardada de la nota. Si el editor tiene cambios sin guardar, se avisa.

### API

| Ruta | Quién | Qué hace |
|---|---|---|
| `POST /api/notes/:id/preview-links` | Con sesión y permiso para editar la nota | Crea un enlace y devuelve `{ token, expiresAt }` |
| `DELETE /api/notes/:id/preview-links` | Con sesión y permiso para editar la nota | Revoca los vigentes y devuelve `{ revoked }` |
| `GET /api/public/preview/:token` | Sin sesión, con un enlace vigente | Devuelve la nota y su firma (`publicAuthor`, sin mail ni acceso) |

- **Respuesta de la ruta pública:** lleva `no-store` y `X-Robots-Tag: noindex, nofollow`.
- **Un solo 404:** un token mal formado, inexistente, vencido o revocado da el mismo 404. No se distingue por qué, para no dar pistas.

### Sitio

- **Ruta:** `/vista-previa/<token>`. Su `loader` consulta la API en el servidor y dibuja la nota con `PreviewView`:
  - la misma `NoteTemplateView` y la misma plantilla que una nota publicada, con el tamaño de pantalla por CSS;
  - una franja fija que avisa que no está publicada y hasta cuándo vale el enlace.
- **Sin indexar:** `noindex, nofollow` en la página y en el encabezado, y `Disallow: /vista-previa/` en `robots.txt`.
- **Nunca en caché**, tampoco en Cloudflare: `server/site.ts` pone `no-store` a todo `/vista-previa/`, incluidos sus 404. Cada pedido vuelve a validar el enlace, así que al revocarlo deja de abrir enseguida.
- **Nombre reservado:** las categorías no pueden usar `vista-previa`.
- **Dirección del enlace (panel):** `VITE_SITE_URL` si está; con el panel en esta máquina, `http://localhost:5175`; si no, la dirección del sitio de General (`siteBase`).

## Verificación

- **Confirmado (`tests/unit/apiPreview.test.ts`):**
  - sin sesión, 401; sin permiso, 403; nota inexistente, 404;
  - en la base queda solo el hash;
  - con el enlace se ve la nota, sin el mail del autor;
  - los tokens inválidos dan 404;
  - revocado y vencido, dejan de abrir la nota;
  - borrar la nota borra sus enlaces.
- **Confirmado, en el sitio compilado contra la base local** (con un enlace temporal de 10 minutos, borrado después):
  - la página respondió 200, con la nota completa, la franja, `noindex` y `no-store`, sin errores de hidratación;
  - un token inválido dio 404 con `no-store`;
  - después de borrar el enlace, 404.
- **Sin probar en el navegador:** el botón del editor del panel, porque el navegador integrado no puede abrir `localhost:5173`. Conviene que alguien cree un enlace desde una nota y lo abra.

## Pendiente (propuesto)

- **Elegir el vencimiento** al crear el enlace (hoy, 48 horas fijas).
- **Lista de enlaces vigentes** de una nota, con quién y cuándo los creó (los datos ya están en la tabla).
- **Una franja para Portada:** ver una página de Portada con cambios sin publicar exigiría versiones de Portada, que hoy no existen.
