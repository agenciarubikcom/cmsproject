# Documentación del proyecto

| Documento | Contenido |
|---|---|
| [especificacion-inicial.md](especificacion-inicial.md) | Especificación de arranque del proyecto (alcance, stack, hoja de ruta). |
| [screen-inventory.md](screen-inventory.md) | Pantallas, rutas, interacciones, estado y origen de cada una. |
| [assumptions.md](assumptions.md) | Fuentes consultadas y separación entre lo confirmado, lo inferido y lo propuesto. |
| [decisions/](decisions/) | Registro de decisiones de arquitectura (ADR). |
| [design/guia-estilo.md](design/guia-estilo.md) | Guía de estilo visual basada en referencias de Thinkindot CMS. |
| [design/tokens.md](design/tokens.md) | Cómo se implementa la guía: tokens, ajustes de accesibilidad y desvíos. |
| [audit-report.md](audit-report.md) | Auditoría técnica y funcional: errores, correcciones, limitaciones y riesgos. |
| [implemented-features.md](implemented-features.md) | Funcionalidades realmente implementadas y verificadas. |
| [next-steps.md](next-steps.md) | Próximos pasos ordenados por prioridad. |

## Sitio público (ADR 0025)

React Router en modo framework con SSR (ADR 0026): `react-router.config.ts`, `vite.site.config.ts` y `src/site/` (`root.tsx`, `routes.ts`, `routes/*`, `SiteProviders.tsx`, `pages.tsx`, `seo.ts`, `siteData.server.ts`, `Consent.tsx`), en http://localhost:5175. Cada página sale del servidor con sus metadatos (`seo.ts`) y el contenido; los `loader` validan (404, 301 a `/<sección>/<slug>`) con lo publicado de la API. Usa los stores del panel en modo `public` (solo lectura, con `preloaded`) y las mismas piezas del sitio; `features/general/site/surface.ts` (`SiteSurfaceContext`, `useNoteHref`, `notePath`) las hace comportarse como sitio.

## Dónde se guardan los datos

| Modo | Cómo se activa | Datos | Archivos |
|---|---|---|---|
| Navegador | sin `VITE_STORAGE` (pruebas, uso sin servidor) | `localStorage`, con `lib/localStore` | IndexedDB, con `lib/mediaDb` |
| API local (el que usa el equipo) | `VITE_STORAGE=api` en `.env.local` (lo escribe `npm run db:setup`) | PostgreSQL (ADR 0023): tablas para usuarios, categorías, tags, noticias y archivos; documentos con versión para Portada, plantillas, módulos, menús, banners y General | `storage/media/` |

Los repositorios de cada módulo son los mismos en los dos modos: los de la API (`apiStorage.ts`) o `lib/localStore` en modo API (documentos de la etapa 4) cumplen la misma interfaz. Donde las tablas de abajo dicen `localStorage`, en modo API es la base. Copias de la base y los archivos: `npm run db:backup` y `npm run db:restore` (ADR 0024). Portada, plantillas, módulos, menús y banners se guardan ítem por ítem en tablas propias (ADR 0028); General, como documento.

## Arquitectura del frontend

```text
src/
├── app/                 App.tsx (providers + router) y routes.tsx
├── config/navigation.ts Menú lateral centralizado (nombres, rutas, iconos, estado)
├── components/
│   ├── layout/          AppLayout, Sidebar, Topbar, Breadcrumbs
│   └── ui/              Button, PageHeader, StatusLabel, MediaImg, Modal, Confirm, Toast, ContextMenu (+ useContextMenu), Field, Notice,
│                        PendingDot, RouteLoading, ResizableSplit; uiStyles.ts (clases compartidas: botón, pestaña,
│                        superficie, etiqueta de filtro; ADR 0015) y confirmContext.ts / toastContext.ts con los hooks
├── features/
│   ├── contenidos/      Módulo Contenidos: noticias, listado y editor (ver abajo)
│   ├── general/         Módulo General: configuración global del sitio (ver abajo)
│   ├── archivos/        Biblioteca de archivos (ADR 0016): imágenes y clips de video, pantalla /archivos y selector
│   ├── usuarios/        Usuarios, perfiles, permisos e inicio de sesión (ADR 0017 y 0018): /usuarios, /perfiles, autores = usuarios
│   ├── reutilizables/   Módulos reutilizables (ADR 0019 y 0021): /modulos, colocaciones en Portada y en el diseño de notas y de secciones; conversión de widgets (widgets.ts, migration.ts)
│   ├── menus/           Menús del sitio (ADR 0022): /menus, destinos por referencia, menú por tipo de página (SiteMenuHeader)
│   ├── banners/         Módulo Banners: posiciones publicitarias y su ejecución preparada (ver abajo)
│   ├── taxonomy/        Categorías y tags: entidades, pantallas y migración de textos a ids (ver abajo)
│   ├── portada/         Módulo Portada (ver abajo)
│   └── modulos/         Pantalla genérica para módulos pendientes
└── lib/                ids.ts (uid), slug.ts (slugify/uniqueSlug), placeholder.ts (imágenes SVG de demostración),
                         storageKeys.ts (claves de localStorage), useNow.ts (hora que se actualiza), pagination.ts,
                         color.ts (contraste WCAG y texto automático), imageSafety.ts (firma de archivos e inspección de SVG),
                         scrollIntoContainer.ts (deja un elemento a la vista moviendo solo su columna),
                         mediaRef.ts (referencias media:<id>), mediaDb.ts (archivos en IndexedDB), mediaUrl.ts (URLs blob: y useMediaUrl)
```

### Módulo Archivos (`features/archivos`, ADR 0016)

| Archivo | Responsabilidad |
|---|---|
| `types.ts`, `model.ts` | Tipos, límites, normalización, validación de datos, búsqueda, reglas de cada lugar (`acceptProblem`), firmas de video |
| `inspect.ts` | Revisión de un archivo antes de guardarlo: firma, SVG, medidas, duración y huella SHA-256 |
| `storage.ts` | Repositorio: datos en `localStorage` (lib/localStore) y archivos en IndexedDB (lib/mediaDb) |
| `ArchivosStore.tsx`, `archivosStoreContext.ts` | Store (`useArchivos`): subir (con duplicados), editar datos, eliminar; ejemplos iniciales (`demo.ts`) |
| `usage.ts`, `useMediaUsage.ts` | Dónde se usa cada archivo (referencias `media:` en cualquier campo de cualquier módulo) |
| `ArchivosPage.tsx` | Pantalla `/archivos` |
| `MediaPicker.tsx`, `MediaThumb.tsx`, `uploadFeedback.ts` | Selector de la biblioteca (lo usan `ImageField` e `ImageInput`), miniaturas y avisos de subida |

### Módulo Usuarios (`features/usuarios`, ADR 0017)

| Archivo | Responsabilidad |
|---|---|
| `types.ts`, `model.ts` | Usuario, permisos (`PERMISSION_GROUPS`), perfiles (`ROLES` y sus valores), normalización, validación y reglas del propietario, posibles duplicados, búsqueda |
| `access.ts` | Qué puede hacer la sesión: permisos efectivos, secciones con sus subcategorías, `editNoteProblem`, `canPublishNote`, `canDeleteNote` (puras, reutilizables en un servidor) |
| `storage.ts`, `demo.ts` | Repositorio (`localStorage`, sin contraseñas) y usuarios de ejemplo con ids fijos |
| `UsuariosStore.tsx`, `usuariosStoreContext.ts` | Store (`useUsuarios`) y sesión simulada (`useAccess`, “Ver como”; preferencia del navegador) |
| `migration.ts` | Migración de arranque: autores de texto → usuarios (Contenidos v2 → v3) con revisión de duplicados |
| `RequireAccess.tsx` | Rutas según permisos, pantalla “sin acceso” e inicio en el primer módulo permitido |
| `auth.ts`, `credentials.ts` | Inicio de sesión (ADR 0018): hash PBKDF2 con sal, reglas de contraseña, sesión de 12 h, `safeReturn`; credenciales en su propia clave (no se exportan) |
| `LoginPage.tsx`, `RequireLogin.tsx`, `MisDatosPage.tsx` | `/login` (con configuración del primer acceso), el panel solo con sesión y `/mi-cuenta` |
| `UsuariosPage.tsx`, `PerfilesPage.tsx` | Pantallas `/usuarios` (alta, edición, eliminar reasignando, unificar) y `/perfiles` (matriz de permisos) |

### Módulos reutilizables (`features/reutilizables`, ADR 0019)

| Archivo | Responsabilidad |
|---|---|
| `types.ts`, `model.ts` | Módulo, colocación y ajustes; registro de tipos, capacidades y presentaciones (con `available`); normalización, validación, copia, filtros y `resolveModuleConfig` (tipo → módulo → ajustes → lugar), `maxColumns` |
| `grid.ts`, `ModuleGridEditor.tsx` | Presentación en grilla: posiciones, plantillas, cantidad, normalización, `fillSlots` (fijas + selección) y `gridBreakpoint`; editor visual con Gridstack, encabezado, sponsor y diseño |
| `SlotFields.tsx`, `SlotContentView.tsx`, `PublicHtmlSlot.tsx` | Posiciones con imagen, video de YouTube o HTML: campos (con prueba aislada del HTML), cómo se ven en el panel (el HTML como marcador) y el HTML del sitio público en un iframe sandbox |
| `widgets.ts`, `migration.ts`, `demo.ts` | Widgets → módulos (ADR 0021): conversión pura `convertWidgets`, migración de arranque con copia previa e informe, y el módulo de ejemplo “Especial Deportes” |
| `sync.ts` | Anclas de Portada y de las plantillas de notas y `syncPlacements` (puras) |
| `storage.ts` | Repositorio `modulesRepository` (`redaccion-cms.modulos.v1`), sin datos de ejemplo |
| `ModulesStore.tsx`, `modulesStoreContext.ts` | Store (`useModules`): guardar, duplicar, activar, eliminar (bloqueado si está colocado), ajustes por colocación, separar, sincronización con lo guardado y los borradores |
| `items.ts`, `ModuleView.tsx` | Noticias del módulo (con `selectNotes`) y su dibujo en tarjetas con el estilo del sitio |
| `usePlacement.ts`, `PlacementFields.tsx`, `placementLabel.ts`, `useModuleSummary.ts` | Estado de una colocación, formulario de módulo + ajustes (“Como el módulo”), nombre y enlace de cada lugar, resumen |
| `PortadaModule.tsx`, `ModuleObjectEditor.tsx`, `NoteModule.tsx` | El módulo en Portada (sitio y editores), su editor de objeto, y el módulo en una nota |
| `ModulesListPage.tsx`, `ModuleEditorPage.tsx` | Pantallas `/modulos` y `/modulos/nuevo`, `/modulos/:id` (con vista previa y “Dónde se usa”) |

### Módulo Banners

| Archivo | Responsabilidad |
|---|---|
| `types.ts` | `BannerPosition`, `BannerVariant`, `BannerImageConfig`, `BannerCodeConfig`, `BannerSize` (la colocación `BannerPlacement` está en `portada/types.ts`) |
| `model.ts` | Presets IAB, valores predeterminados, normalización, variante efectiva, validación, avisos por dispositivo, análisis de snippets sin ejecutar, detección de credenciales |
| `placement.ts`, `render.ts` | Módulo Banner de Portada: colocación normalizada, uso por página, qué se muestra en cada dispositivo y espacio reservado |
| `storage.ts`, `BannersStore.tsx`, `bannersStoreContext.ts`, `mockData.ts` | `BannersRepository` (localStorage), store y posiciones de ejemplo |
| `BannersListPage.tsx`, `BannerEditorPage.tsx` | BNR-001 y BNR-002 (el permiso de código sale de `useAccess`, ADR 0017) |
| `BannerSlot.tsx`, `BannerModule.tsx`, `BannerBoundary.tsx` | Banner en el panel: espacio reservado, imagen o marcador (nunca ejecuta código), aviso si falla |
| `runtime/` | Sitio público (preparado): `PublicBannerSlot`, adaptadores `html` (iframe sandbox) y `gpt`, `loadScriptOnce`, `claimSlotId`, `SandboxFrame` (prueba aislada) |

### Módulo General

| Archivo | Responsabilidad |
|---|---|
| `types.ts` | `SiteSettings` y sus partes (identidad, tema, tipografía, layout, cabecera, pie, información, redes, SEO, integraciones) |
| `defaults.ts` | Valores predeterminados completos, paletas, fuentes seguras, idiomas, zonas horarias, metadatos de las secciones |
| `validation.ts` | Validación por ruta (`identity.name`, `social.2.url`…), HEX, URLs, detección de secretos, contraste |
| `storage.ts` | `SettingsRepository` y `normalizeSettings` (completa datos antiguos) |
| `theme.ts` | Variables `--site-*`, hoja de estilos global, fuentes externas activas, plantilla de título, copyright |
| `SettingsStore.tsx`, `settingsStoreContext.ts` | Guardado y borrador, guardar/cancelar/restaurar; aplica el tema global |
| `GeneralPage.tsx`, `SectionsSite.tsx`, `SectionsContent.tsx` | GEN-001 y sus 10 secciones |
| `fields.tsx`, `useField.ts`, `PreviewFrame.tsx` | Campos conectados al borrador por ruta, carga de imágenes, listas de enlaces y previsualización con el borrador |
| `site/SiteChrome.tsx` | Cabecera, pie y redes del sitio (los reutilizan las vistas previas y el futuro sitio público) |
| `useSiteBreakpoint.ts` | Escritorio, tablet o móvil según los breakpoints configurados |
| `FontLinks.tsx` | Hojas de estilo de fuentes externas en el `<head>` (guardadas en todo el panel; las del borrador, en General) |
| `googleFonts/` | Google Fonts (ADR 0013): `catalog.json` (solo nombres; se genera con `scripts/google-fonts-catalog.mjs`), `model.ts` (URLs, muestra, búsqueda, pesos), `GoogleFontsPicker.tsx` (GEN-002), `GoogleFontCard.tsx` y `useGoogleCatalog.ts` |

### Persistencia, medio y respaldo (ADR 0011)

| Archivo | Responsabilidad |
|---|---|
| `lib/localStore.ts` | Única puerta a localStorage: sobres `{ tenantId, savedAt, data }`, lectura con copia de respaldo (`readStored`) o sin efectos (`peekStored`), copias de respaldo |
| `lib/tenant.ts`, `lib/storageKeys.ts` | Medio actual (de demostración) y claves de cada módulo |
| `features/datos/backup.ts`, `DatosPage.tsx` | DAT-001: estado por módulo, exportar e importar JSON, copias de respaldo |
| `domain/index.ts` | Contratos de dominio: medio, usuarios, membresías, roles y nombres del dominio de cada entidad |

La auditoría frente a la arquitectura multiempresa está en `docs/architecture/auditoria-multiempresa.md`.

### Módulo Diseño de notas y de secciones (`features/notetemplates`, ADR 0010 y 0020)

| Archivo | Responsabilidad |
|---|---|
| `types.ts`, `catalog.ts` | Plantilla → regiones → columnas → elementos; catálogo de tipos (solo los que tienen datos reales), listas de noticias, columnas y tamaños de pantalla |
| `model.ts` | Normalización, operaciones puras (agregar, mover, duplicar, quitar, columnas), copias con ids nuevos, `canonicalJson` |
| `styles.ts` | Cascada General → plantilla → región → elemento, variables `--nt-*`, escala de letra y contraste |
| `presets.ts`, `validation.ts` | Cuatro plantillas iniciales; revisión antes de guardar |
| `storage.ts`, `NoteTemplatesStore.tsx`, `noteTemplatesStoreContext.ts` | `NoteTemplatesRepository`, store y hook `useNoteTemplates` (`templateFor` aplica la predeterminada) |
| `NoteTemplateView.tsx` | **Único** componente que dibuja una nota con su plantilla (vista previa de la nota, del editor y lienzo) |
| `NoteTemplatesListPage.tsx`, `NoteTemplateEditorPage.tsx`, `editor/*` | NTP-001 y NTP-002: listado y editor visual (historial, campos con herencia, panel de propiedades). El editor sirve también para las plantillas de sección (`kind`) |
| `section.ts`, `SectionElements.tsx` | Plantillas de sección (ADR 0020): datos de la sección (`sectionSubject`), noticias de la sección con el motor de selección (`sectionListNotes`), encabezado y listado con “Ver más”, rutas |
| `SectionTemplatesListPage.tsx`, `SectionPreviewPage.tsx`, `SectionTemplateField.tsx` | SEC-001 `/disenos-secciones`, SEC-003 `/categorias/:id/vista-previa` y el selector de plantilla del formulario de la categoría (con herencia, `resolveSectionTemplate` en `model.ts`) |

### Módulo Contenidos

| Archivo | Responsabilidad |
|---|---|
| `types.ts` | `Note` (Noticia, con `categoryId` y `tagIds`; `section` y `tags` derivados), `StoredNote`, `NoteStatus`, `RichTextDoc` (cuerpo TipTap en JSON), `NoteSeo` |
| `catalog.ts` | Estados editoriales, límites de longitud, tamaños de página |
| `selectors.ts` | Reglas puras: estado efectivo, validación por estado, SEO, filtros, orden, slugs, duplicado |
| `mockData.ts` | 26 noticias ficticias con cuerpo, etiquetas e imagen |
| `storage.ts` | `ContenidosRepository` asíncrona sobre localStorage |
| `migrations.ts` | Convierte las noticias que guardaba Portada (esquema ≤ 2); la migración a ids está en `taxonomy/migration.ts` |
| `ContenidosStore.tsx`, `contenidosStoreContext.ts` | Carga, guardado por noticia, duplicar, eliminar, restaurar; hook `useContenidos` |
| `ContenidosListPage.tsx` | CNT-001: tabla, búsqueda, filtros en la URL, orden, paginación y acciones |
| `NoteEditorPage.tsx` | CNT-002: formulario, validación, guardado, aviso al salir (carga diferida con TipTap) |
| `RichTextEditor.tsx`, `links.ts` | TipTap con barra de formato y enlaces validados |
| `RichTextView.tsx`, `ArticlePreview.tsx`, `NotePreviewPage.tsx` | Vista previa: JSON → React sin HTML crudo (con lugares para bloques insertados); CNT-003 |
| `selection.ts` | **Motor de selección** (ADR 0009): modos, inclusiones y exclusiones, ANY/ALL, orden, límite y contexto. Puro y reutilizable |
| `SelectionEditor.tsx` | Formulario del motor (lo usan Portada y los bloques en notas) |
| `embeds.ts`, `NoteEmbedsPanel.tsx`, `NoteEmbedView.tsx` | Bloques insertados en notas: modelo, normalización, editor y vista |
| `embedNode.ts`, `EmbedAnchorView.tsx`, `embedLabelsContext.ts` | Marca de un bloque insertado en el cursor (nodo TipTap `noteEmbed`, solo con el id) |
| `ArticleBody.tsx`, `NoteTemplateCard.tsx` | Cuerpo con sus bloques (lo usa la plantilla); elección de plantilla y ajustes de diseño de la nota |
| `TagInput.tsx`, `ImageField.tsx`, `SeoPanel.tsx`, `CharCounter.tsx` | Piezas del editor |
| `promo.ts`, `PromoPanel.tsx`, `PromoMedia.tsx`, `SegmentTimeline.tsx` | Promo de la nota (ADR 0014): modelo, enlaces de YouTube y normalización; panel del editor; video de fondo “lite” (imagen en el panel, en loop al entrar en pantalla) y línea de tiempo del tramo |

### Módulo Portada

| Archivo | Responsabilidad |
|---|---|
| `types.ts` | Modelo: `PortadaObject`, `Plantilla`/`Region`, `Template`, `Page` (= `PortalPage`; los widgets pasaron a ser módulos, ADR 0021), `PortadaItem`, `PortadaDoc` (lo que se guarda, sin noticias) |
| `catalog.ts` | Tipos de objeto, estilos, órdenes, plantillas y regla de compatibilidad región/tipo |
| `mockData.ts` | Templates y 6 páginas (Home y 5 secciones); la Home usa el módulo de ejemplo “Especial Deportes” (las noticias están en Contenidos) |
| `storage.ts` | `PortadaRepository` asíncrona sobre localStorage (reemplazable por API) |
| `reducer.ts` | Todas las mutaciones como acciones puras |
| `selectors.ts` | Resolución de notas (manual/automática), validaciones |
| `PortadaStore.tsx` | Carga asíncrona, borrador en memoria, estado de guardado, guardar/descartar/restaurar |
| `portadaStoreContext.ts` | Contexto y hook `usePortada` |
| `dnd.tsx`, `dndContext.ts`, `useDropList.ts` | Drag and drop nativo (Modo Contenido): provider, hook `useDrag` y listas que aceptan soltar |
| `TemplateGrid.tsx` | Gridstack en Modo Template: grillas de una columna por región, paleta y sincronización con el store |
| `blockLayout.ts` | Reglas puras de los bloques en grilla: colisiones, compactación, plantillas, tablet/móvil, validación (ADR 0004) |
| `LayoutEditorPage.tsx`, `LayoutGrid.tsx` | PRT-007: editor de layout y su grilla Gridstack de 12 columnas |
| `regionLayout.ts` | Estructura de regiones por template: plantillas, validación, reubicación de objetos (ADR 0005) |
| `RegionStructureEditor.tsx` | PRT-002a: editor de estructura de regiones en Modo Template |
| `GridCanvas.tsx` | Grilla Gridstack genérica de 12 columnas (la usan el editor de layout y el de estructura) |
| `BlockGridView.tsx` | Dibujo del bloque en grilla (CSS grid) para la vista previa, Modo Contenido y el editor |
| `objectSelection.ts` | Objetos de Portada → motor de selección: conversión de objetos anteriores, configuración particular por página |
| `blockDesign.ts` | Diseño, encabezado y sponsor de las grillas: valores predeterminados, normalización, enlaces seguros, validación y colores automáticos (ADR 0007) |
| `BlockFrame.tsx` | Marco del bloque: fondo, colores, borde, encabezado y sponsor alrededor de la grilla |
| `BlockDesignPanel.tsx` | Pestañas Encabezado, Sponsor, Diseño y Responsive del editor de layout |
| `sponsorTracking.ts` | Evento `cms:sponsor-click` para medir clics de sponsors más adelante |
| `portadaOutlet.ts` | Contexto que PortadaPage comparte con sus pantallas (abrir el diálogo de guardado) |
| `migrations.ts` | Migraciones del documento guardado entre versiones de esquema |
| `changes.ts`, `SaveDialog.tsx` | Diferencias entre lo guardado y el borrador, validación previa al guardado y diálogo de confirmación |
| `useSelectedPage.ts` | Página seleccionada sincronizada con `?pagina=` |
| `PortadaPage.tsx` | Pestañas de modo y barra de guardado |
| `ContentMode.tsx`, `TemplateMode.tsx`, `PreviewPage.tsx` | Pantallas PRT-001, PRT-002, PRT-005 |
| `Region.tsx`, `ContentObject.tsx`, `NoteCard.tsx` | Piezas del editor |
| `ObjectEditor.tsx`, `ContentPicker.tsx`, `NoteModals.tsx` | PRT-003, PRT-004 y modales de nota |
| `SiteBlocks.tsx` | Cómo se ve cada bloque en el sitio; lo comparten la vista previa y Modo Contenido (con `slots` para los controles del editor) |
| `SiteNoteItem.tsx`, `useNoteControls.tsx`, `contentViewContext.ts` | Nota con el aspecto del sitio y sus controles; comportamiento compartido con `NoteCard` (menú, arrastre, abrir editor); vista *sitio* o *compacta* |
| `NoteQuickActions.tsx`, `GridTileActions.tsx`, `ReplaceNoteDialog.tsx` | Íconos de cada nota (editar, cambiar, quitar, más) y diálogo *Cambiar nota* (acción `replaceNote` + `validateReplaceNote`) |
| `NoteSearch.tsx`, `AddNotesDialog.tsx` | Búsqueda de noticias compartida (panel y diálogo) y diálogo *Agregar notas* de un bloque (PRT-004a) |

### Modelo de datos

```text
Plantilla de estructura ── punto de partida (8+4, 6+3+3, cabecera + 8+4…), se copia al template
Template ── plantillaId + regionLayout[{ id, name, x, y, span, h }] + regions{ regionId: [objectId…] }
PortadaObject ── tipo, fuente (manual|automática), cantidad, offset, estilo…
PortalPage ── templateId + assignments{ objectId: [PortadaItem…] }
PortadaObject type 'modulo' ── module { moduleId } → ModuleDefinition (Módulos; reemplaza a los widgets, ADR 0021)
PortadaItem ── noteId + Título Portada, Copete Portada, ocultar copete/adjunto
             └─ (bloques en grilla) id + layout { desktop/tablet/mobile: {x,y,w,h}, variante, proporción, visibilidad }
Page.blockLayouts{ objectId: plantilla, plantilla inicial, modo tablet, modo móvil }
PortadaObject type 'banner' ── banner { positionId → BannerPosition (módulo Banners), alineación, márgenes, activo }
BannerPosition ── id, key, nombre, estado, campaña, notas, alineación, variants{ desktop/tablet/mobile:
                  modo, tipo, tamaños, flexible, reserva, ancho máximo, imagen | código (html | gpt) }
Page.blockDesigns{ objectId: appearance (fondo, texto, enlaces, borde, espaciado), header (tipo, título, logo, enlace,
                   presentación), sponsor (texto, posición, alineación, dispositivos e items[]: hasta 6 sponsors con nombre,
                   logo y enlace propios) }
Note (Contenidos) ── volanta, título, bajada, cuerpo JSON, autor, sección, etiquetas, imagen, estado, fecha, slug, SEO
```

Portada y Contenidos se guardan por separado (ADR 0003): `PortadaRepository` y `ContenidosRepository`.

Para conectar el backend: implementar `PortadaRepository` y `ContenidosRepository` (`load`/`save`/`clear`, todos asíncronos) con llamadas HTTP y reemplazar las instancias en cada `storage.ts`. Ver brechas del modelo en `audit-report.md` §7–8.

## Backend local (ADR 0023)

```
server/
├── app.ts            API (Fastify): salud, inicio de sesión, usuarios y perfiles. buildApp(db) también en las pruebas
├── index.ts          Arranque en 127.0.0.1:3001
├── config.ts         Lee .env.local (lo escribe db:setup)
├── auth/security.ts  Argon2id, tokens de sesión, control de origen, límite de intentos
├── db/schema.ts      Esquema (Drizzle). db/migrations/: migraciones en SQL
├── users/repo.ts     Usuarios, perfiles, contraseñas y sesiones, siempre por tenant_id
├── content/          Categorías, tags y notas (etapa 2): routes.ts, rules.ts (permisos y validación, puros), repo.ts
├── media/            Archivos (etapa 3): inspect.ts (firma, peso, SVG; puro), rules.ts, repo.ts (disco + base), routes.ts
├── documents/        Portada, plantillas, módulos, menús, banners y General como documentos (etapa 4): rules.ts (permisos y código; puro), routes.ts
├── backup/           Respaldo y restauración (ADR 0024): lib.ts (puro), run.ts (pg_dump, pg_restore, archivos)
├── public/           API pública del sitio (ADR 0025): solo lectura, sin sesión, solo lo publicado
└── scripts/          setup-db.ts, migrate.ts, import.ts
```

Comandos:

- `npm run db:setup`: una vez; prepara la base y escribe `.env.local`.
- `npm run dev`: API y panel juntos (`dev:web` y `dev:api` por separado).
- `npm run db:generate`: crea una migración nueva después de cambiar `server/db/schema.ts`.
- `npm run db:migrate`: aplica las migraciones.
- `npm run db:import -- archivo.json`: carga un respaldo del panel.
- `npm run db:backup`: copia la base y los archivos a `backups/<fecha>/` (ADR 0024).
- Vista previa de notas sin publicar (ADR 0031): desde el editor, «Enlace de vista previa». En otra máquina, `VITE_SITE_URL` indica la dirección del sitio para armar el enlace.
- **Git:** el proyecto está versionado (rama `main`). `.gitignore` deja afuera la configuración local, las copias, los archivos subidos y lo compilado.
- **Panel:** vive en `/cms-edit` (ADR 0033), en desarrollo http://localhost:5173/cms-edit/. Sus pedidos a la API van por `/cms-edit/api/` (`apiUrl` de `lib/api`).
- `npm run start:site`: el sitio compilado, como en producción (`server/site.ts`, http://localhost:5175; antes `npm run build` y con la API corriendo). Reenvía a la API solo `/api/public/*` (ADR 0026) y pone los encabezados de caché para Cloudflare (`SITE_EDGE_SECONDS`, ADR 0029). Con `CLOUDFLARE_ZONE_ID` y `CLOUDFLARE_API_TOKEN`, la API borra la caché de Cloudflare al publicar.
- `npm run dev:site`: solo el sitio público en http://localhost:5175, dibujado en el servidor (ADR 0026); `npm run dev` ya lo incluye. `npm run build` también compila el sitio (cliente y servidor, en `dist-site/`).
- `npm run db:mover-imagenes`: pasa a Archivos las imágenes guardadas dentro de las notas como data URI, con copia previa (ADR 0027); `-- --prueba` solo informa.
- `npm run db:restore -- "<carpeta>" --prueba`: comprueba una copia en la base de pruebas; sin `--prueba`, la restaura (con la API detenida).

