# ADR 0025: sitio público

- **Estado:** aceptada e implementada (primera versión).
- **Fecha:** 2026-10-25
- **Relacionadas:** ADR 0023 (API local), 0008 (banners), 0019 (módulos), 0010 y 0020 (plantillas de notas y secciones), 0022 (menús), 0006 (General).

## Contexto

El usuario pidió «la versión frontend»: el sitio que ven los lectores, armado con lo que se edita en el CMS. Hasta ahora todo se veía solo en vistas previas dentro del panel.

Eligió:
- **Alcance:** Home, secciones y notas.
- **Dónde:** **aparte del panel**, en su propia dirección, sin login y leyendo solo lo publicado.
- **Código:** que el código de los banners y el HTML de los módulos **se ejecuten aislados**.

## Decisión

### API pública (`server/public/routes.ts`): solo lectura, sin sesión

- **`GET /api/public/site`:** lo publicado, de una vez.
  - **Noticias:** solo las que `isLive` da por publicadas a esa hora (publicadas o programadas cuya fecha pasó). Nunca borradores ni en revisión.
  - **Firmas:** solo id, nombre y bio de quien firma algo publicado, con forma de usuario pero **sin mail, perfil ni acceso** (`publicAuthor`).
  - **Taxonomía y archivos:** categorías, tags y datos de la biblioteca.
  - **Documentos:** Portada, plantillas, módulos, menús, banners y General. General no guarda credenciales.
  - **Portada sin ubicaciones no publicadas:** `publicPortada` las quita, porque sus Título y Copete Portada podrían adelantar contenido.
- **`GET /api/public/media/:id/file`:** solo archivos con datos en la biblioteca, con el tipo verificado, `Content-Security-Policy: …; sandbox` y caché pública corta.
- **Lo demás:** el resto de la API sigue pidiendo sesión.

### La app del sitio (`site.html`, `src/site/`)

- **Dónde corre:** su propio servidor de Vite (`vite.site.config.ts`) en **http://localhost:5175**, con `npm run dev` (ahora levanta API, panel y sitio) o `npm run dev:site`. Se compila aparte en `dist-site/` (`npm run build` compila las dos).
- **Modo de datos `'public'`** (`VITE_STORAGE`, que fija su configuración):
  - `main.tsx` trae `/api/public/site` antes de dibujar (`lib/publicSite.ts`);
  - **los stores del panel funcionan sin cambios**: Categorías y Tags, Contenidos y Archivos tienen repositorios públicos de solo lectura (`publicStorage.ts`); los documentos los atiende `lib/localStore` en solo lectura (`enableRemoteDocuments` con `writable: false`); Usuarios entrega solo las firmas (`PublicUsuariosStore`, sin sesión ni permisos);
  - nada se guarda: lo que un store intente escribir queda en la memoria de esa página.
- **Rutas:**

| Dirección | Página |
|---|---|
| `/` | Home de Portada |
| `/<slug>` | Otra página de Portada |
| `/seccion/<slug>` | Sección (categoría activa) con su plantilla, resuelta con `resolveSectionTemplate` |
| `/nota/<slug>` | Noticia publicada con su plantilla (`templateFor`) |
| cualquier otra | «No encontramos esta página» |

- **Pestaña y buscadores:** el título sigue la plantilla de General (`applyTitleTemplate`), con la descripción de la nota, la sección o General, y el idioma de General.
- **Mismas piezas que las vistas previas:** `SiteLayout`, `NoteTemplateView`, `SiteMenuHeader` y `SiteFooter`.

### Superficie del sitio (`features/general/site/surface.ts`)

`SiteSurfaceContext` (`isPublic`, `consent`) hace que las piezas compartidas se comporten como sitio. **Sin proveedor (el panel), todo sigue igual.** En el sitio:

- **Enlaces de verdad:**
  - títulos y tarjetas de los bloques de Portada y de los módulos llevan a la noticia (`noteHref`);
  - menú, logo (a la Home), redes y pie navegan;
  - en Diseño de secciones, la ruta de ubicación, las subsecciones y la lista de noticias enlazan, igual que las noticias relacionadas dentro de una nota.
- **Enlaces escritos a mano** (pie y redes de General): solo navegan si son rutas del sitio (`/algo`) o http(s) (`safeSiteHref`). Lo demás se muestra como texto.
- **Publicidad:** `SiteBanner` dibuja `PublicBannerSlot`, el único camino que ejecuta código publicitario. En el panel sigue el marcador (`BannerSlot`). Un banner que no se muestra no ocupa lugar.
- **HTML de los módulos:** `ModuleView` toma `surface` del contexto. En el sitio usa `PublicHtmlSlot` (iframe sandbox); en el panel, el marcador. Un `surface` explícito manda.

### Consentimiento (`src/site/Consent.tsx`)

- **Barra mínima** «Aceptar / Rechazar», porque los adaptadores de banners (HTML y Ad Manager) exigen consentimiento. Sin aceptar no se carga publicidad.
- **Dónde se guarda:** la elección es una preferencia del navegador (`readUiPref`), no un dato del medio.
- **Banners de imagen:** se ven siempre.

## Verificación (2026-10-25)

- **Pruebas:** `tests/unit/publicSite.test.ts` (API pública sobre PGlite). Cubre:
  - una nota pasada a borrador no sale;
  - firmas sin mail;
  - solo los documentos que existen;
  - ningún hash ni token en la respuesta;
  - archivos solo de la biblioteca, con `sandbox`;
  - `..` rechazado;
  - el resto de la API pide sesión;
  - enlaces seguros y Portada sin ubicaciones no publicadas.
- **Navegador**, con los datos reales del equipo y solo lectura:
  - la Home se dibuja con su Portada (banner, grilla y videos de las promos);
  - una noticia abre con su plantilla y el título de la pestaña correcto;
  - las relacionadas enlazan;
  - `/seccion/economia` lista 5 noticias con enlaces;
  - una dirección inexistente y una noticia **en revisión** muestran «No encontramos esta página» (la noticia no viene en los datos públicos);
  - sin aceptar, se reservan los espacios de publicidad pero no hay iframes ni scripts de publicidad;
  - al aceptar, el banner HTML corre en un iframe `sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"` (sin `allow-same-origin`), con `srcdoc`, sin referer y a 300×250;
  - **no se probó el banner de Ad Manager**, que carga scripts de Google; no está colocado en las páginas recorridas.
- **Configuración del equipo:** el menú no se ve porque en General está desactivado «Mostrar la navegación»; el sitio lo respeta.

## Pendiente o propuesto

- **Buscadores:** dibujo en el servidor (SSR) o pre-generado. Hoy el sitio se arma en el navegador y no tiene Open Graph ni canónica.
- **Consentimiento:** un gestor real (por categorías, con registro), que exige Ad Manager.
- **Más páginas:** de tag, de autor y de búsqueda; paginación en servidor si crece el volumen (hoy se traen todas las publicadas de una vez).
- **Archivos públicos:** se entregan los de la biblioteca aunque solo los use un borrador. Los ids son aleatorios, pero conviene limitarlos a los usados en lo publicado.
- **Vista previa de un borrador** en el sitio, con un enlace firmado desde el panel.
