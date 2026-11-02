# LIVEBLOG_SEO_SPEC.md

## Especificación funcional y técnica: tipo de contenido Liveblog / Cobertura en vivo

> Documento de implementación para Claude Code. El objetivo es
> incorporar al CMS un tipo de contenido periodístico **Liveblog**, que
> pueda publicarse como una página de artículo y, simultáneamente,
> representar una cobertura cronológica en vivo mediante Schema.org
> `LiveBlogPosting`.
>
> **Importante:** ningún marcado, sitemap o configuración garantiza la
> inclusión en Google News, Google Search o Top stories. La elegibilidad
> y visibilidad dependen de los sistemas de Google, la calidad
> editorial, las políticas y la capacidad de rastreo del sitio.

------------------------------------------------------------------------

## 1. Objetivo

Implementar un nuevo tipo de contenido llamado **Liveblog / Cobertura en
vivo**, integrado al flujo editorial existente y con estas
características:

1.  Tiene una URL canónica permanente y funciona como una página de
    artículo periodístico.
2.  Tiene título, bajada, imagen principal, autoría, sección, etiquetas,
    fecha de publicación y demás metadatos editoriales.
3.  Permite publicar actualizaciones individuales en orden cronológico
    inverso (la más reciente primero en la interfaz).
4.  Cada actualización tiene contenido, fecha y hora, autor opcional,
    imágenes y enlaces.
5.  Expone el contenido inicial y las actualizaciones en HTML
    renderizado en servidor (SSR o HTML prerenderizado), sin depender de
    JavaScript para que Google pueda descubrir el texto.
6.  Genera JSON-LD coherente de tipo `LiveBlogPosting`, con
    `liveBlogUpdate` de tipo `BlogPosting`.
7.  Mantiene metadatos de artículo, canonical, Open Graph, Twitter Cards
    y sitemaps.
8.  Permite iniciar, pausar, reanudar y cerrar una cobertura sin cambiar
    la URL.
9.  No altera ni rompe el comportamiento de los tipos de nota
    existentes.

## 2. Principios de implementación

-   Antes de programar, inspeccionar la arquitectura actual del CMS, el
    modelo de notas, el editor, el sistema de publicación, el render
    público, el SEO existente, las imágenes, los autores, las secciones,
    las etiquetas y los sitemaps.
-   Reutilizar componentes, servicios y convenciones existentes. No
    crear un segundo sistema editorial paralelo.
-   Mantener separados el estado editorial de la cobertura y el estado
    de publicación de la nota.
-   La página debe ser útil y comprensible aunque JavaScript esté
    deshabilitado.
-   El HTML visible, los metadatos y el JSON-LD deben describir el mismo
    contenido. No incluir datos estructurados de información que no sea
    visible para el usuario.
-   Todas las fechas deben almacenarse en UTC y mostrarse en la zona
    horaria editorial configurada (por defecto, `America/Montevideo`).
    Incluir siempre el offset en ISO 8601.
-   No cambiar artificialmente `datePublished` para simular que la nota
    es nueva.
-   No actualizar `dateModified` por cada autosave irrelevante.
    Actualizarlo cuando se publique un cambio editorial sustancial.
-   Sanitizar el HTML de las actualizaciones y validar las URLs de
    medios.
-   Evitar duplicar nodos JSON-LD contradictorios para la misma página.

## 3. Modelo editorial y estados

### 3.1 Tipo de contenido

Agregar `liveblog` como tipo de contenido, respetando el mecanismo de
tipos existente.

Campos principales de la nota:

  --------------------------------------------------------------------------
  Campo              Tipo                         Requerido Descripción
  ------------------ ---------------- --------------------- ----------------
  id                 UUID / ID                           Sí Identificador
                     existente                              interno

  contentType        enum                                Sí `liveblog`

  title              string                              Sí Titular
                                                            principal

  subtitle /         string                     Recomendado Bajada y
  description                                               descripción

  slug               string                              Sí Slug estable

  canonicalUrl       URL                     Sí al publicar URL canónica
                                                            absoluta

  heroImage          Media                      Recomendado Imagen principal

  heroImageAlt       string                     Recomendado Texto
                                                            alternativo

  authors            relación                            Sí Autor/es o
                                                            equipo editorial

  section            relación                   Recomendado Sección
                                                            principal

  tags               relación\[\]                  Opcional Etiquetas

  publishedAt        datetime                Sí al publicar Primera
                                                            publicación

  modifiedAt         datetime                            Sí Última
                                                            modificación
                                                            editorial
                                                            sustancial

  coverageStartsAt   datetime                   Recomendado Inicio
                                                            previsto/real de
                                                            cobertura

  coverageEndsAt     datetime                      Opcional Fin de cobertura

  coverageStatus     enum                                Sí Estado de
                                                            cobertura

  seoTitle           string                        Opcional Si existe, debe
                                                            respetar reglas
                                                            SEO

  seoDescription     string                     Recomendado Meta description

  robots             configuración                       Sí Indexación
                                                            controlada

  isBreakingNews     boolean                       Opcional Uso editorial,
                                                            no sustituye el
                                                            marcado
  --------------------------------------------------------------------------

Estados de cobertura:

-   `scheduled`: creada, aún no comenzó.
-   `live`: cobertura activa.
-   `paused`: pausada temporalmente.
-   `finished`: cobertura cerrada.
-   `archived`: archivada editorialmente.

El estado de publicación de la nota (draft, review, published,
unpublished, etc.) debe seguir siendo independiente y reutilizar el
workflow existente.

### 3.2 Actualizaciones (Liveblog updates)

Cada actualización debe ser una entidad propia, asociada a una nota
Liveblog.

  Campo         Tipo                      Requerido Descripción
  ------------- --------------------- ------------- --------------------------------
  id            UUID / ID existente              Sí Identificador
  liveblogId    relación                         Sí Nota padre
  headline      string                  Recomendado Título breve
  body          rich text                        Sí Contenido de la actualización
  publishedAt   datetime                         Sí Fecha/hora real de publicación
  modifiedAt    datetime                         Sí Última modificación sustancial
  author        relación                   Opcional Autor de la actualización
  images        Media\[\]                  Opcional Imágenes asociadas
  videos        Media\[\]                  Opcional Videos asociados
  links         relación/URL\[\]           Opcional Enlaces relacionados
  status        enum                             Sí draft / published / retracted
  pinToTop      boolean                    Opcional Destacar visualmente
  sortOrder     integer                    Opcional Orden editorial secundario

Reglas:

-   Solo las actualizaciones publicadas se muestran públicamente y se
    incluyen en JSON-LD.
-   Una actualización nueva no crea una URL indexable independiente por
    defecto: forma parte de la URL canónica del Liveblog.
-   No modificar la fecha original de publicación al editar una
    actualización. Guardar `modifiedAt` por separado.
-   Una corrección debe poder editarse conservando trazabilidad interna.
    Si corresponde, mostrar una indicación editorial de corrección.
-   Una actualización retirada no debe seguir apareciendo en HTML ni en
    JSON-LD.
-   Ordenar por `publishedAt DESC` en la interfaz. En el JSON-LD,
    mantener un orden cronológico coherente y documentado; usar el mismo
    criterio de forma consistente.
-   Evitar que una actualización sin contenido sustancial sea publicada
    accidentalmente.

## 4. Experiencia en el CMS

### 4.1 Creación y edición

En el selector de tipo de contenido, agregar **Cobertura en vivo
(Liveblog)**.

El formulario principal debe permitir editar:

-   Titular.
-   Bajada.
-   Slug y URL.
-   Imagen principal y texto alternativo.
-   Autor/es.
-   Sección y etiquetas.
-   Fecha de publicación.
-   Inicio previsto de cobertura.
-   Descripción SEO.
-   Estado de cobertura.
-   Configuración de indexación.
-   Vista previa pública.

### 4.2 Editor de actualizaciones

Incorporar un módulo de administración de actualizaciones dentro de la
nota:

-   Crear actualización.
-   Editar actualización.
-   Guardar borrador.
-   Publicar inmediatamente.
-   Programar, si el CMS ya dispone de programación.
-   Destacar actualización.
-   Retirar actualización.
-   Reordenar, si se habilita orden manual.
-   Insertar imágenes, videos, enlaces y embeds seguros.
-   Mostrar autor, fecha y hora.
-   Vista previa antes de publicar.

La interfaz debe mostrar claramente la diferencia entre **guardar
borrador** y **publicar actualización**.

Al publicar una actualización:

1.  Persistir el contenido.
2.  Registrar fecha/hora de publicación real.
3.  Invalidar caché de la página y de los fragmentos relacionados.
4.  Regenerar el HTML/SSR o activar la revalidación correspondiente.
5.  Actualizar `modifiedAt` de la nota si el cambio es editorialmente
    sustancial.
6.  Actualizar el sitemap correspondiente.
7.  Refrescar el JSON-LD.
8.  Emitir el evento interno de publicación para que los sistemas
    existentes puedan reaccionar.

No realizar una recarga completa del editor si puede actualizarse el
listado de forma optimista y segura.

### 4.3 Controles de cobertura

Agregar acciones claras:

-   Iniciar cobertura.
-   Pausar cobertura.
-   Reanudar cobertura.
-   Finalizar cobertura.

Al finalizar, registrar `coverageEndsAt`, cambiar el estado a `finished`
y conservar todas las actualizaciones. No retirar la página ni cambiar
su URL.

## 5. Página pública

### 5.1 Estructura recomendada

La página debe conservar la identidad visual de una nota del medio y
sumar una experiencia de seguimiento en vivo.

Orden sugerido:

1.  Breadcrumbs.
2.  Sección / categoría.
3.  Indicador visual de estado: EN VIVO, PAUSADO o COBERTURA FINALIZADA.
4.  H1: titular.
5.  Bajada.
6.  Autoría.
7.  Fecha de publicación y fecha de actualización, cuando corresponda.
8.  Imagen principal con `alt`, caption y crédito.
9.  Introducción o contexto editorial de la cobertura.
10. Índice o navegación temporal de actualizaciones, si aporta valor.
11. Timeline de actualizaciones.
12. Contenido relacionado y módulos editoriales existentes.
13. Información de autoría y políticas editoriales según las
    convenciones del sitio.

Cada actualización debe mostrar visualmente:

-   Hora local y fecha cuando corresponda.
-   Titular opcional.
-   Texto completo.
-   Autor, si existe.
-   Imágenes/videos con sus créditos y textos alternativos.

### 5.2 HTML rastreable

Requisitos:

-   El titular, la bajada y las actualizaciones publicadas deben estar
    presentes en el HTML inicial entregado por el servidor.
-   No cargar el texto de las actualizaciones exclusivamente mediante
    fetch después de la hidratación.
-   Los enlaces a notas relacionadas deben ser enlaces HTML
    `<a href="...">`.
-   Usar encabezados semánticos (`h1`, `h2`, etc.) sin saltos
    arbitrarios.
-   Cada actualización debe tener un contenedor semántico identificable,
    por ejemplo `<article>` o `<section>` con un ID estable.
-   Evitar que el contenido principal esté oculto para los crawlers
    mediante tabs cerrados, overlays o mecanismos que requieran
    interacción.
-   La actualización automática en el navegador puede usar polling, SSE
    o WebSocket, pero debe ser una mejora progresiva. El contenido
    inicial debe estar disponible sin esa conexión.
-   No insertar texto duplicado u oculto para manipular buscadores.

### 5.3 Actualización en tiempo real

La página puede incorporar polling, SSE o WebSocket según la
infraestructura existente.

-   La actualización automática debe ser configurable.
-   No debe generar saltos de layout.
-   No debe robar el foco ni desplazar al lector que está consultando
    una actualización anterior.
-   Mostrar una notificación discreta cuando haya nuevas
    actualizaciones.
-   Ofrecer un botón "Ver nuevas actualizaciones".
-   Pausar la actualización automática cuando la pestaña no esté
    visible, si corresponde.
-   Implementar reconexión y manejo de errores.
-   La funcionalidad en tiempo real no debe ser requisito para rastreo
    ni indexación.

## 6. SEO on-page

### 6.1 Metadatos HTML

Generar dinámicamente:

-   `<title>` único y descriptivo.
-   `<meta name="description">`.
-   `<link rel="canonical">` absoluto y autorreferente.
-   `robots` según configuración editorial.
-   Open Graph: `og:type=article`, `og:title`, `og:description`,
    `og:url`, `og:image`, `og:site_name`, `article:published_time`,
    `article:modified_time`, `article:author`, `article:section` cuando
    corresponda.
-   Twitter/X Cards: `summary_large_image`, título, descripción e
    imagen.
-   `hreflang` solo si existen versiones idiomáticas reales y
    relacionadas.

El `title`, H1 y `headline` del JSON-LD deben ser coherentes. Pueden
tener diferencias editoriales menores, pero no deben describir
contenidos distintos.

### 6.2 Fechas

-   `datePublished`: fecha de primera publicación de la página.
-   `dateModified`: última modificación editorial sustancial de la
    página.
-   Cada actualización: su propia fecha `datePublished` y, cuando
    aplique, `dateModified`.
-   `coverageStartTime` y `coverageEndTime`: inicio y final de la
    cobertura, no sustituyen las fechas de publicación.
-   Usar ISO 8601 con zona horaria u offset explícito.
-   Mostrar al lector fechas y horas consistentes con la zona horaria
    editorial.

No cambiar `datePublished` al publicar nuevas actualizaciones. No
simular frescura cambiando fechas sin cambios reales.

### 6.3 Imágenes

-   Usar URLs absolutas, rastreables y estables.
-   No usar imágenes bloqueadas por robots o protegidas por
    autenticación.
-   Definir `alt` descriptivo.
-   Incluir crédito/copyright en la interfaz cuando corresponda.
-   Usar imágenes representativas del artículo, no logos ni imágenes
    genéricas.
-   Incluir variantes de imagen con resoluciones apropiadas.
-   Comprobar que Googlebot puede acceder a los recursos.
-   Optimizar formatos, dimensiones, peso y carga diferida sin
    perjudicar LCP.
-   La imagen principal visible debe coincidir con la imagen declarada
    en JSON-LD y Open Graph.

## 7. Datos estructurados JSON-LD

### 7.1 Estrategia

El nodo principal de la página debe ser `LiveBlogPosting`, que es un
subtipo de `BlogPosting` en Schema.org y representa una cobertura
textual continua de un evento.

No generar dos nodos principales contradictorios (`NewsArticle` y
`LiveBlogPosting`) con fechas, titulares o URLs diferentes. Si el CMS
utiliza un grafo `@graph`, integrar el Liveblog en ese grafo y
relacionarlo con la entidad de la organización, página web y autores
existentes.

Google documenta los tipos `Article`, `NewsArticle` y `BlogPosting` para
contenido periodístico. `LiveBlogPosting` es un tipo específico de
Schema.org para cobertura en vivo. Implementarlo correctamente ayuda a
describir el contenido, pero no garantiza una presentación especial en
Google.

### 7.2 Ejemplo JSON-LD orientativo

Generar el JSON-LD desde datos reales del CMS. Este ejemplo es
ilustrativo; reemplazar todos los valores por datos dinámicos y omitir
propiedades que no correspondan.

``` json
{
  "@context": "https://schema.org",
  "@type": "LiveBlogPosting",
  "@id": "https://www.example.com/noticias/evento-en-vivo/#liveblog",
  "url": "https://www.example.com/noticias/evento-en-vivo/",
  "mainEntityOfPage": {
    "@type": "WebPage",
    "@id": "https://www.example.com/noticias/evento-en-vivo/"
  },
  "headline": "Título de la cobertura en vivo",
  "description": "Descripción editorial de la cobertura.",
  "image": [
    "https://www.example.com/media/evento-16x9.jpg"
  ],
  "datePublished": "2026-10-31T14:00:00-03:00",
  "dateModified": "2026-10-31T16:30:00-03:00",
  "coverageStartTime": "2026-10-31T14:00:00-03:00",
  "coverageEndTime": "2026-10-31T19:00:00-03:00",
  "author": [
    {
      "@type": "Person",
      "name": "Nombre del periodista",
      "url": "https://www.example.com/autor/nombre/"
    }
  ],
  "publisher": {
    "@type": "Organization",
    "name": "Nombre del medio",
    "url": "https://www.example.com/",
    "logo": {
      "@type": "ImageObject",
      "url": "https://www.example.com/assets/logo.png"
    }
  },
  "articleSection": "Actualidad",
  "inLanguage": "es-UY",
  "liveBlogUpdate": [
    {
      "@type": "BlogPosting",
      "@id": "https://www.example.com/noticias/evento-en-vivo/#update-123",
      "headline": "Última actualización",
      "articleBody": "Texto visible de la actualización.",
      "datePublished": "2026-10-31T16:30:00-03:00",
      "dateModified": "2026-10-31T16:30:00-03:00",
      "author": {
        "@type": "Person",
        "name": "Nombre del periodista"
      }
    },
    {
      "@type": "BlogPosting",
      "@id": "https://www.example.com/noticias/evento-en-vivo/#update-122",
      "headline": "Actualización anterior",
      "articleBody": "Texto visible de la actualización anterior.",
      "datePublished": "2026-10-31T16:10:00-03:00"
    }
  ]
}
```

### 7.3 Reglas de generación

-   `@type`: `LiveBlogPosting`.
-   `@id`: identificador estable, basado en la URL canónica.
-   `url` y `mainEntityOfPage.@id`: URL canónica real.
-   `headline`: titular principal, no el texto "EN VIVO".
-   `description`: bajada o descripción editorial.
-   `image`: imágenes representativas accesibles y de alta calidad.
-   `datePublished`: primera publicación real.
-   `dateModified`: última modificación editorial sustancial.
-   `coverageStartTime`: inicio real o previsto de la cobertura.
-   `coverageEndTime`: incluir solo cuando exista una fecha de
    finalización definida.
-   `author`: incluir todos los autores que se muestran como autores de
    la nota. Usar `Person` u `Organization` y URL de perfil cuando
    exista.
-   `publisher`: organización editorial real y logo rastreable.
-   `articleSection`: sección editorial.
-   `inLanguage`: idioma real del contenido.
-   `liveBlogUpdate`: una entrada `BlogPosting` por cada actualización
    publicada y visible.

Para cada actualización:

-   Generar un `@id` estable.
-   `headline`: solo si existe un título.
-   `articleBody`: texto de la actualización, sin contenido oculto o
    inventado.
-   `datePublished`: fecha/hora real de publicación.
-   `dateModified`: solo si fue modificada sustancialmente.
-   `author`: solo cuando se conoce y corresponde.
-   `image` o `video`: solo cuando el medio está asociado y visible en
    esa actualización.

No agregar actualizaciones en borrador, programadas para el futuro,
retiradas o inaccesibles al público. No declarar un `coverageEndTime`
ficticio para coberturas abiertas.

### 7.4 Entidad de autor y publisher

Si el sitio ya tiene un grafo JSON-LD global con `Organization`,
`WebSite` y `WebPage`, reutilizarlo. Evitar duplicar organizaciones con
diferentes nombres o logos. Los autores deben enlazar a perfiles reales
del medio cuando estén disponibles.

## 8. Google News, rastreo e indexación

### 8.1 Elegibilidad y calidad

La implementación técnica debe facilitar el rastreo y la comprensión del
contenido. La inclusión en Google News no depende exclusivamente del
JSON-LD. El contenido debe cumplir las políticas de Google News y las
políticas generales de Google Search.

Verificar:

-   Identidad editorial clara.
-   Autoría y datos de contacto institucionales accesibles.
-   Fechas y horas reales.
-   Titulares y contenido no engañosos.
-   Publicidad y contenido patrocinado claramente identificados.
-   Contenido principal accesible a los crawlers.
-   Ausencia de bloqueos involuntarios en robots, CDN, firewall o
    autenticación.
-   Enlaces HTML rastreables desde páginas de sección/home.
-   URL estable.
-   Página rápida, usable y mobile-friendly.

### 8.2 Sitemap XML general

Incluir la URL canónica del Liveblog en el sitemap general de artículos,
siguiendo la estrategia actual del sitio.

-   Actualizar `lastmod` cuando cambie el contenido de forma sustancial.
-   No modificar `lastmod` por visitas, polling o procesos automáticos
    sin cambios editoriales.
-   No incluir URLs de borrador, preview, parámetros de tracking ni
    duplicados.
-   Mantener consistencia entre sitemap, canonical y URL enlazada desde
    el sitio.

### 8.3 Google News Sitemap

Si el sitio mantiene un News Sitemap, incluir el Liveblog cuando
corresponda a sus reglas editoriales y técnicas.

-   Respetar el límite temporal de contenido reciente que indique la
    documentación vigente de Google.
-   Utilizar la URL canónica.
-   Completar los datos de publicación y título requeridos por el
    protocolo de News Sitemap.
-   No enviar una entrada nueva por cada actualización del mismo
    Liveblog.
-   No alterar la fecha original para volver a introducir una URL
    antigua como si fuera nueva.
-   No crear URLs indexables individuales para cada actualización salvo
    que exista una decisión editorial y técnica específica.

### 8.4 Robots y respuestas HTTP

-   La página publicada debe responder `200 OK`.
-   La URL canónica debe ser accesible sin sesión.
-   No bloquearla mediante `robots.txt`, `noindex`, `X-Robots-Tag`,
    firewall o reglas de CDN.
-   Las páginas retiradas deben seguir la política existente del sitio
    (404/410 o redirección justificada).
-   No usar `noarchive` o directivas especiales sin una decisión
    editorial.
-   No canonicalizar todos los Liveblogs a la home o a una página de
    sección.

## 9. Rendimiento y experiencia de usuario

-   HTML principal renderizado en servidor.
-   CSS y JavaScript del Liveblog acotados y optimizados.
-   Carga diferida de imágenes fuera del primer viewport.
-   No aplicar lazy loading a la imagen LCP si es la imagen principal
    visible.
-   Reservar dimensiones de imágenes y embeds para evitar CLS.
-   Evitar que la conexión en tiempo real bloquee el render.
-   No descargar todas las imágenes de alta resolución al inicio.
-   Mantener controles accesibles y navegación por teclado.
-   Respetar preferencias de movimiento reducido.
-   La página debe seguir siendo legible si falla la conexión de
    actualizaciones.

## 10. Arquitectura técnica sugerida

Adaptar estos módulos a la estructura real del proyecto, sin imponer un
framework nuevo:

``` text
src/
  modules/
    liveblog/
      domain/
        liveblog.types
        liveblog.validation
        liveblog.rules
      application/
        create-liveblog
        publish-update
        edit-update
        change-coverage-status
        get-liveblog-page
      infrastructure/
        liveblog.repository
        liveblog.cache
        liveblog.events
      presentation/
        admin/
          LiveblogEditor
          LiveblogUpdatesManager
          LiveblogStatusControl
        public/
          LiveblogPage
          LiveblogHeader
          LiveblogTimeline
          LiveblogUpdate
      seo/
        build-liveblog-metadata
        build-liveblog-jsonld
        build-liveblog-sitemap-entry
```

Es una propuesta lógica, no una obligación de copiar literalmente los
nombres o introducir una arquitectura nueva si el CMS ya tiene una
estructura equivalente.

### 10.1 Servicios

Separar responsabilidades:

-   `LiveblogService`: operaciones y reglas de negocio.
-   `LiveblogUpdateService`: alta, edición, publicación y retirada de
    actualizaciones.
-   `LiveblogStatusService`: transiciones de estado.
-   `LiveblogSeoService`: metadata, canonical y JSON-LD.
-   `LiveblogSitemapService`: integración con sitemap general y News
    Sitemap.
-   `LiveblogCacheService`: invalidación y revalidación.
-   `LiveblogRealtimeService`: notificaciones de nuevas actualizaciones.

No duplicar lógica de usuarios, permisos, medios, autores o publicación.

### 10.2 Permisos

Reutilizar roles del CMS. Como mínimo, distinguir:

-   Crear/editar Liveblog.
-   Crear/editar actualizaciones.
-   Publicar actualizaciones.
-   Retirar actualizaciones.
-   Iniciar/finalizar cobertura.

Registrar quién realizó cada acción y cuándo.

## 11. Seguridad y calidad editorial

-   Sanitizar rich text y HTML.
-   Validar embeds con una lista de proveedores permitidos.
-   Prevenir XSS, inyección de scripts y URLs peligrosas.
-   Validar permisos en backend, no solo en la interfaz.
-   Guardar auditoría de publicación, edición y retirada.
-   Evitar que una actualización programada se publique antes de tiempo.
-   No exponer borradores ni contenido interno en API pública, HTML o
    JSON-LD.
-   Limitar tamaño y frecuencia de publicación para evitar abuso o
    errores operativos.

## 12. Pruebas obligatorias

### 12.1 Pruebas funcionales

1.  Crear un Liveblog en borrador.
2.  Publicar la nota sin actualizaciones.
3.  Agregar una actualización y publicarla.
4.  Verificar que aparece en la página sin cambiar la URL.
5.  Agregar una segunda actualización y comprobar el orden.
6.  Editar una actualización y verificar las fechas.
7.  Retirar una actualización y verificar que desaparece del HTML y
    JSON-LD.
8.  Pausar y reanudar cobertura.
9.  Finalizar cobertura.
10. Comprobar permisos y auditoría.
11. Verificar que una nota normal sigue funcionando sin cambios.

### 12.2 Pruebas SEO

-   Un solo canonical correcto.
-   Un solo H1 principal.
-   Title y description únicos.
-   Open Graph y Twitter Cards coherentes.
-   JSON-LD válido y consistente con el HTML.
-   `LiveBlogPosting` como entidad principal.
-   `liveBlogUpdate` solo con actualizaciones publicadas.
-   Fechas con timezone explícito.
-   Autor y publisher coherentes con lo visible.
-   Imagen declarada accesible.
-   Sin `noindex` accidental.
-   HTTP 200.
-   Inclusión correcta en sitemap.
-   HTML inicial con las actualizaciones publicadas.

### 12.3 Herramientas de validación

Ejecutar y documentar resultados con:

-   Google Rich Results Test:
    https://search.google.com/test/rich-results
-   Schema Markup Validator: https://validator.schema.org/
-   Google Search Console: inspección de URL y prueba de URL publicada.
-   PageSpeed Insights: https://pagespeed.web.dev/
-   Validación XML de sitemap.
-   Pruebas automatizadas del JSON-LD y del HTML renderizado.

Importante: que Schema.org Validator acepte `LiveBlogPosting` no implica
que Google muestre un resultado enriquecido específico para Liveblog.
Documentar por separado errores de sintaxis, advertencias de Schema.org
y compatibilidad con funciones de Google.

## 13. Criterios de aceptación

La funcionalidad se considera lista cuando:

-   [ ] Existe el tipo de contenido Liveblog dentro del CMS.
-   [ ] Se puede crear, editar, previsualizar y publicar.
-   [ ] Se pueden crear, editar, publicar y retirar actualizaciones.
-   [ ] La URL principal permanece estable.
-   [ ] La página presenta una experiencia visual de cobertura en vivo.
-   [ ] El contenido principal y las actualizaciones se entregan en HTML
    rastreable.
-   [ ] El JSON-LD principal utiliza `LiveBlogPosting`.
-   [ ] Cada actualización publicada se representa como `BlogPosting` en
    `liveBlogUpdate`.
-   [ ] Las fechas y zonas horarias son correctas.
-   [ ] Canonical, metadata, Open Graph y Twitter Cards funcionan.
-   [ ] Sitemap general y News Sitemap (si existe) se actualizan
    correctamente.
-   [ ] No se indexan borradores ni previews.
-   [ ] La publicación de una actualización invalida/revalida caché.
-   [ ] No se generan nodos JSON-LD duplicados o contradictorios.
-   [ ] Las notas tradicionales continúan funcionando.
-   [ ] Se documentan pruebas y limitaciones.

## 14. Plan de trabajo para Claude Code

Trabajar por etapas y no implementar todo de una sola vez.

### Fase 1 --- Auditoría

1.  Inspeccionar el repositorio.
2.  Identificar stack, framework, persistencia y arquitectura.
3.  Identificar modelo actual de notas y workflow editorial.
4.  Encontrar cómo se generan metadata, JSON-LD, canonical y sitemaps.
5.  Identificar el render público y estrategia de caché.
6.  Entregar un breve diagnóstico con archivos que se modificarán.

**No modificar código todavía en esta fase.**

### Fase 2 --- Modelo y backend

1.  Definir modelo Liveblog y LiveblogUpdate.
2.  Agregar validaciones y estados.
3.  Implementar servicios y permisos.
4.  Crear pruebas unitarias.
5.  Integrar con persistencia existente.

### Fase 3 --- Panel editorial

1.  Agregar tipo de contenido.
2.  Crear formulario principal.
3.  Crear administrador de actualizaciones.
4.  Implementar estados de cobertura.
5.  Agregar preview y permisos.

### Fase 4 --- Página pública

1.  Implementar layout Liveblog.
2.  Renderizar contenido inicial en servidor.
3.  Renderizar timeline.
4.  Incorporar actualización en tiempo real como mejora progresiva.
5.  Optimizar mobile y performance.

### Fase 5 --- SEO y distribución

1.  Metadata y canonical.
2.  JSON-LD `LiveBlogPosting`.
3.  `liveBlogUpdate` por actualización.
4.  Sitemap general.
5.  News Sitemap, si el sitio ya lo utiliza o se decide incorporarlo.
6.  Verificar HTML, robots, headers y caché.

### Fase 6 --- QA y entrega

1.  Ejecutar pruebas funcionales.
2.  Validar JSON-LD.
3.  Validar sitemap.
4.  Verificar render sin JavaScript.
5.  Probar performance y mobile.
6.  Documentar archivos modificados, decisiones y pendientes.

------------------------------------------------------------------------

## 15. Instrucción inicial para Claude Code

Antes de implementar, analiza el proyecto existente y presenta:

1.  Arquitectura actual relevante.
2.  Modelo de datos de notas y relaciones.
3.  Sistema actual de publicación y permisos.
4.  Sistema actual de SEO, JSON-LD, canonical y sitemaps.
5.  Componentes que se pueden reutilizar.
6.  Archivos que habría que crear o modificar.
7.  Riesgos de compatibilidad.

Después, propone un plan de implementación adaptado al repositorio. No
inventes servicios, tablas, rutas ni tecnologías que no existan. No
reemplaces componentes existentes sin justificarlo. No avances con
migraciones destructivas. Espera la aprobación del plan antes de
comenzar a modificar el proyecto.

Una vez aprobado, implementa por fases, con pruebas y commits lógicos.
Al finalizar cada fase, informa qué cambió, cómo probarlo y qué queda
pendiente.

------------------------------------------------------------------------

## 16. Documentación oficial de referencia

Consultar estas fuentes durante la implementación y verificar que las
recomendaciones sigan vigentes:

-   Google Search Central --- Datos estructurados de artículos:
    https://developers.google.com/search/docs/appearance/structured-data/article
-   Google News --- Directrices técnicas:
    https://support.google.com/news/publisher-center/answer/9606708
-   Google News --- Políticas:
    https://support.google.com/news/publisher-center/answer/6204050
-   Schema.org --- `LiveBlogPosting`: https://schema.org/LiveBlogPosting
-   Schema.org --- `liveBlogUpdate`: https://schema.org/liveBlogUpdate
-   Google Search Central --- Directrices generales de datos
    estructurados:
    https://developers.google.com/search/docs/appearance/structured-data/sd-policies

**Regla final:** implementar una página periodística sólida y rastreable
primero; utilizar `LiveBlogPosting` para describir fielmente su
naturaleza de cobertura en vivo. No intentar forzar la elegibilidad de
Google mediante marcado que no corresponda al contenido visible.
