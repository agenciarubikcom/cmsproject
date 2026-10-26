# ADR 0032: búsqueda interna de notas y buscador en los menús del sitio

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-26
- **Relacionadas:** ADR 0030 (búsqueda del sitio), 0022 (menús), 0023 (backend local), 0029 (caché).

## Contexto

El usuario pidió dos búsquedas: «la interna, la que van a usar los periodistas, y la externa, que van a usar los visitantes; esta última debería ser un módulo que yo pueda insertar en el header». Eligió:

- **Para el sitio:** el buscador como **ítem del menú** («Ítem del menú (Recomendado)»).
- **Para el panel:** **notas a fondo** («Notas a fondo (Recomendado)»).

Hasta ahora, Contenidos buscaba solo en el título y por texto exacto. El sitio buscaba en memoria, en el servidor del sitio.

## Decisión

### Búsqueda de texto en PostgreSQL (la misma para el panel y el sitio)

- **Texto de búsqueda:** cada nota guarda su texto, sin acentos y en minúsculas (`noteSearchText`, `src/features/contenidos/search.ts`). Lo arma la API al guardar, en dos columnas: `search_title` (título y volanta) y `search_body` (bajada, cuerpo y SEO).
- **Índice:** una columna generada, `search_vector` (`setweight(to_tsvector('spanish', …), 'A')` para el título y `'B'` para lo demás), con índice GIN. Migración `0007_busqueda`.
- **Por qué sin acentos en el texto:** la extensión `unaccent` exige permisos de administrador de la base, y PGlite (las pruebas) no la trae. Se pasa todo a minúsculas sin acentos en JavaScript, igual al guardar que al buscar.
- **Cómo busca (`searchNotes`, `server/content/repo.ts`):**
  - todas las palabras;
  - la última, también a medio escribir (`:*`);
  - por raíces en español: «cruceros» encuentra «crucero»;
  - ordena por relevancia (`ts_rank`, el título pesa más) y después por fecha.
- **Palabras admitidas:** solo letras y números (`searchTerms`, hasta 8 y como mucho 100 caracteres), así que no pueden alterar la consulta.
- **Notas guardadas antes:** `fillSearchText` les completa el texto la primera vez que alguien busca, y después no hace nada.
- **Inferido:** no busca por el nombre de la sección, de los tags ni del autor. Para eso están los filtros de Contenidos, y así un cambio de nombre no deja textos de búsqueda viejos.

### Panel (periodistas)

- **Ruta:** `GET /api/notes/search?q=`, con sesión. Devuelve los ids en todos los estados (borradores incluidos), las mismas notas que la sesión ya ve en Contenidos.
- **En Contenidos (`useNoteSearch`):**
  - mientras se escribe, filtra al instante en el navegador, con todas las palabras y los mismos campos (`matchesSearch`);
  - 250 ms después de dejar de escribir, usa los resultados del servidor;
  - con el orden por defecto, quedan **por relevancia**, y el contador lo indica;
  - los demás filtros (sección, autor, estado, fechas) se combinan con la búsqueda.
- **Sin la API:** queda la búsqueda del navegador, en el título, la volanta, la bajada, el cuerpo y el SEO.

### Sitio (visitantes)

- **Ruta:** `GET /api/public/search?q=`, la misma búsqueda pero solo con lo publicado a esa hora. `/buscar` la consulta desde su `loader`.
- **Ya no busca en memoria:** se quitó la búsqueda en memoria de `src/site/listings.ts`.

### Buscador como ítem del menú

- **Tipo nuevo de elemento en Menús:** `buscador` (`MenuTarget`), con dos formas:
  - **Ícono (lupa):** lleva a `/buscar`.
  - **Caja para escribir:** busca al apretar Enter, con un texto de ayuda propio.
- **El texto del elemento:** es su nombre accesible; por defecto, «Buscar».
- **Reglas (`validateMenu`):** uno por menú y en el primer nivel, sin submenú. Un buscador dentro de un submenú no se dibuja.
- **Dónde aparece:** como cada página, sección o tipo de página tiene su menú (ADR 0022), el buscador aparece donde se lo pone y no en los demás.
- **En el panel** (vista previa de Menús y de páginas), se ve igual pero no busca.
- **La lupa fija:** la que se agregó a la cabecera en el ADR 0030 se quitó. Ahora el buscador se inserta desde Menús.

## Verificación

- **Confirmado (`tests/unit/apiSearch.test.ts`):**
  - el texto de búsqueda y las palabras admitidas, incluido un intento de alterar la consulta;
  - en el panel: sin sesión, 401; borradores incluidos; raíces («zepelín» encuentra «zepelines»); palabras a medio escribir; el título pesa más; todas las palabras;
  - en el sitio, solo lo publicado;
  - las notas viejas se completan solas;
  - el buscador del menú se guarda, se valida (uno, en el primer nivel) y se dibuja.
- **Confirmado, con la base local** después de migrar (copia previa en `backups/2026-10-26_182330`):
  - «crucero» y «cruceros» encuentran la misma nota;
  - «valdemo» encuentra 8.
- **Sin probar en el navegador:** el buscador de Contenidos y el editor de Menús, porque el navegador integrado no puede abrir `localhost:5173`. Conviene probarlos: buscar una palabra del cuerpo de un borrador, y agregar un «Buscador» a un menú y verlo en el sitio, con `npm run dev` reiniciado.

## Pendiente (propuesto)

- **Resaltar dónde coincide:** un fragmento del texto con las palabras marcadas (`ts_headline`) en los resultados.
- **Búsqueda general del panel:** archivos, categorías, módulos y plantillas, si hace falta más adelante.
