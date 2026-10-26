# ADR 0030: páginas de tags, de autor y búsqueda en el sitio

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-26
- **Relacionadas:** ADR 0026 (sitio con SSR), 0012 (taxonomía), 0017 (usuarios y autores), 0029 (caché).

## Contexto

Era un pendiente del sitio público, y el usuario lo incluyó en la lista que pidió hacer. Los tags y las firmas de las notas no llevaban a ningún lado, y no había forma de buscar.

## Decisión

### Direcciones

| Dirección | Qué muestra | Se indexa |
|---|---|---|
| `/tag/<slug>` | Las noticias publicadas de un tag activo | Sí, con su paginación |
| `/autor/<slug>` | Las noticias publicadas de una firma | Sí, con su paginación |
| `/buscar?q=…` | Resultados de la búsqueda | No: `noindex` y `Disallow: /buscar` en `robots.txt` |

- **Slug de un autor:** su nombre (`authorSlug`). Si dos firmas tienen el mismo nombre, se le suma el id, para que no se confundan. Los usuarios no tienen slug propio, y agregarlo cambiaría su esquema.
- **Nombres reservados:** las categorías no pueden usar `tag`, `autor` ni `buscar` (`RESERVED_CATEGORY_SLUGS`), porque esas rutas fijas van antes que `/<sección>/<slug>`. Las páginas de Portada no se crean desde el panel, así que hoy no hay choque con `/:slug`.
- **Paginación:** de a 20 notas, con `?pagina=` y enlaces `prev`/`next` que los buscadores pueden seguir. La canónica incluye la página. Una página que no existe responde 404.
- **404:** un tag inexistente o inactivo, un tag sin noticias publicadas y un autor sin noticias. Evita páginas vacías indexadas.

### Datos

- **Funciones puras:** las notas de cada listado salen de `src/site/listings.ts` (`notesForTag`, `notesForAuthor`, `paginate`). Las usan el `loader`, para el 404 y los metadatos, y la vista, con los datos que ya tiene el navegador.
- **Búsqueda (`searchNotes`):**
  - corre **en el servidor**, en el `loader`, porque usa el cuerpo de las notas, que no viaja al navegador (ADR 0026, datos por página);
  - devuelve solo los ids en orden;
  - exige todas las palabras (sin acentos ni mayúsculas, de 2 letras o más, hasta 8 y como mucho 100 caracteres);
  - busca en el título, la volanta, la bajada, el cuerpo, la sección, los tags y la firma;
  - ordena primero las que tienen las palabras en el título y después por fecha.
- **Lo que se expone:** solo lo publicado, como el resto del sitio. Las firmas son las de la API pública (`publicAuthor`: sin mail ni acceso).

### En las páginas

- **Cabecera del sitio:** una lupa que lleva a `/buscar`. En el panel solo se muestra.
- **Notas:** en el sitio, los tags de una nota llevan a su página, y la firma (elemento Metadatos) a la del autor. En el panel siguen siendo texto.
- **Mapa del sitio:** incluye los tags activos y las firmas que tienen noticias publicadas.
- **Aspecto:** con los tokens del sitio y la cabecera y el pie de siempre (menú del tipo «página»). El tamaño de pantalla lo resuelve CSS, como en el resto del sitio.

## Verificación (confirmada)

- **Sitio compilado:**
  - `/tag/valdemora` (10 notas) y `/autor/diego-saravia-demo` (5) responden 200;
  - un tag o autor inexistente, o una página de más, responden 404;
  - `/buscar?q=puerto` encuentra 2 notas y `crucero valdemora`, 1;
  - el mapa del sitio y `robots.txt` están al día.
- **Navegador:** la lupa, el formulario, abrir un resultado y los enlaces de tags y autor desde una nota funcionan sin recargar y sin errores.
- **Pruebas:** `tests/unit/siteListings.test.ts`.
- **Desarrollo:** el servidor de desarrollo lee `routes.ts` al arrancar. Para ver las rutas nuevas hay que reiniciar `npm run dev`.

## Pendiente (propuesto)

- **Búsqueda más completa:** con muchas notas, el recorrido en memoria tiene un límite. Lo propio sería la búsqueda de texto de PostgreSQL (`tsvector` en español) en la API pública.
- **Diseño propio:** una plantilla para las páginas de tag y de autor, como las de sección (ADR 0020), si se quiere un diseño distinto del listado simple.
