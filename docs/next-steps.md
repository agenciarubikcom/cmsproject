# Próximos pasos (por prioridad)

Actualizado: 2026-10-12, después del sprint “Editor visual de layouts editoriales con Gridstack” (ver `implemented-features.md` §10 y ADR 0004).

**Resuelto en los últimos sprints:**
- Diseño de secciones: plantillas de la página de una sección con el editor de Diseño de notas, plantilla elegida o heredada en cada categoría y vista previa de la sección (ADR 0020). Pendiente: decidir qué pasa con las páginas de sección de Portada.
- Módulos reutilizables: generador con vista previa, colocación en Portada y en el diseño de notas con ajustes por lugar y colocaciones aparte; presentación en grilla con el editor de los bloques de Portada, y posiciones con imagen, video de YouTube o HTML aislado (ADR 0019). Pendiente: presentaciones lista y lista destacada; tipos multimedia y comercial; ajustes por página en Portada; módulos en el cuerpo de la nota.
- Usuarios, perfiles e inicio de sesión local (ADR 0017 y 0018). Pendiente: todo lo que requiere backend seguro.
- Promo de las notas (título, bajada, volanta, imagen y video de YouTube en loop con carga liviana), usada en todos los agrupados (ADR 0014). Pendiente: otros proveedores de video y promos por portada.
- Íconos sobre cada nota en Modo Contenido: editar, cambiar por otra en el mismo lugar y quitar.
- Modo Contenido con el aspecto del sitio (las mismas piezas que la vista previa), con vista compacta opcional.
- Modo Contenido: tipografía del sitio en las notas, diálogo *Agregar notas* por bloque (también en grillas) y panel Contenidos cerrado al entrar.
- Google Fonts en General: catálogo completo, muestra y carga solo de las fuentes elegidas (ADR 0013). Pendiente: servirlas desde el propio dominio en el sitio público.
- Categorías y tags como entidades: pantallas propias, jerarquía sin ciclos, imagen, SEO, activar/desactivar, eliminar y unificar sin pérdidas, notas y motor de selección por id, migración al iniciar con copia previa y revisión de duplicados. Primeras pruebas unitarias en el repositorio con Vitest (ADR 0012).
- Preparación multiempresa (fase A): capa única de almacenamiento, medio en cada documento guardado, copias de respaldo de datos ilegibles, exportar e importar en JSON y contratos de dominio (ADR 0011; auditoría en `docs/architecture/`).
- Diseño de notas: plantillas reutilizables con regiones, columnas, elementos y estilos con herencia; editor visual con arrastre, deshacer y revisión; asignación a las notas y ajustes por nota (ADR 0010).
- Motor de selección único (manual, automático, mixto; inclusiones, exclusiones, ANY/ALL; orden y límite) en Portada, grillas y bloques insertados en notas; configuración particular por página y tipo de página del template (ADR 0009).
- Módulo Banners: posiciones publicitarias con variantes por dispositivo, imagen o código (HTML o Google Ad Manager), módulo Banner en las regiones, código nunca ejecutado en el panel y adaptadores preparados para el sitio público (ADR 0008).
- Grillas: diseño propio con colores automáticos por contraste WCAG, encabezado (título y/o logo con enlace) y sponsor, sin tocar la distribución (ADR 0007).
- Módulo General: configuración global del sitio con variables `--site-*`, tema claro/oscuro, tipografías, layout, cabecera, pie, redes, SEO e integraciones (ADR 0006).
- Estructura de regiones editable en Modo Template, con la misma grilla de 12 columnas (ADR 0005).
- Editor visual de layouts: bloques en grilla de 12 columnas, con Gridstack, plantillas y variantes por tamaño de pantalla (ADR 0004).
- Separar Contenidos de Portada (antes P1 §4): repositorio propio, esquema 3 de Portada y migración (ADR 0003).
- Modelo de contenido (antes P1 §5): volanta, título, bajada, cuerpo, autor, sección, etiquetas, imagen principal, estado editorial, fecha de publicación, slug y SEO.
- Módulo Contenidos (antes P2 §8): listado, búsqueda, filtros, paginación y editor con TipTap.

## ▶ Siguiente tarea más importante

**Poner el proyecto bajo control de versiones y llevar las pruebas de punta a punta al repositorio.** Las unitarias ya están (`npm test`, 161).

Sigue siendo la prioridad, y es cada vez más urgente:
- hay dos módulos que se afectan entre sí (Portada lee las noticias de Contenidos);
- hay dos integraciones de Gridstack;
- hay 820 comprobaciones de punta a punta que solo existen fuera del proyecto.

Concretamente:

1. `git init`, `.gitignore` revisado y primer commit del estado actual.
2. `@playwright/test` con las 820 comprobaciones de punta a punta (Portada, Contenidos, editor de layouts, estructura de regiones, General, diseño de grillas y Banners), ejecutables con `npm run test:e2e`. Los arrastres y redimensionamientos de Gridstack deben usar eventos de mouse por CDP (ADR 0002).
3. Ampliar las pruebas de Vitest (`npm test`, ya configurado) a:
   - `contenidos/selectors.ts`: `validateNote`, `effectiveStatus`, `filterNotes`, `seoChecks`, `noteSlug`;
   - `contenidos/migrations.ts` y la migración v2→v3 de Portada;
   - `portada/reducer.ts` y `portada/selectors.ts`: `resolveItems` con programadas, `locationsByNote` y `setBlockLayout`;
   - `portada/blockLayout.ts`: `resolveCollisions`, `compactCells`, `presetCells`, `effectiveLayout` (configuración móvil inválida) y `ensureGridItems`;
   - `portada/regionLayout.ts`: `validateRegionLayout`, `remapObjects` y `regionMinSpan`;
   - `lib/color.ts` (`bestTextColor`, `ensureContrast`), `lib/imageSafety.ts` (`inspectSvg`, `sniffRaster`) y `portada/blockDesign.ts` (`normalizeBlockDesign`, `resolveLink`, `validateBlockDesign`);
   - `general/validation.ts`, `general/storage.ts` (`normalizeSettings`) y `general/theme.ts` (`buildThemeCss`, `applyTitleTemplate`).

## P1 — Cimientos para crecer

4. **Módulo de dominio compartido** (sin React). Hoy las validaciones están en:
   - `contenidos/selectors.ts`;
   - `portada/selectors.ts`;
   - `ObjectEditor`, `changes.ts` y `reutilizables/model.ts` / `grid.ts`.

   Moverlas a un paquete común permitiría reutilizarlas en NestJS. `contenidos/selectors.ts` ya está escrito así.
5. **Breadcrumbs por metadatos de ruta**, para que el layout no dependa de los stores de Portada y Contenidos.
6. **Sincronización entre pestañas** (evento `storage`): hoy, dos pestañas abiertas pueden pisarse las noticias.

## P2 — Módulos y calidad de uso

7. **Autores como entidad** (el mismo camino que categorías y tags, ADR 0012): pantalla propia, notas con `authorIds`, migración desde los textos con revisión de duplicados y motor de selección por id. Después: páginas públicas de categoría y tag, e historial de slugs para redirecciones.
8. **Archivos, segunda etapa** (la biblioteca ya existe, ADR 0016):
   - exportar e importar los archivos en Respaldo de datos (hoy van solo sus datos);
   - pasar a la biblioteca las imágenes guardadas antes como data URI y liberar `localStorage`;
   - imagen de fondo de los módulos (los widgets pasaron a ser módulos, ADR 0021);
   - recorte y punto de interés de las imágenes; recortar clips.
9. **Administrador de páginas** (crear páginas y editar los campos documentados).
10. **Editor de noticias, segunda etapa:**
    - imágenes y videos dentro del cuerpo;
    - notas relacionadas;
    - historial de versiones;
    - autoguardado del borrador de edición.
11. Dividir `ObjectEditor.tsx` (formularios por tipo de objeto), `TemplateMode.tsx` (paneles laterales) y `NoteEditorPage.tsx` (tarjetas de la barra lateral).
12. Deshacer y rehacer en Portada. Hoy hay *Descartar* y *Deshacer cambios del bloque*, pero no un historial paso a paso.
13. **Bloques en grilla, segunda etapa:**
    - vista previa por dispositivo dentro de Portada;
    - mover tarjetas con el teclado sobre la grilla;
    - opción de completar automáticamente los huecos de una fila;
    - plantillas guardadas por el usuario;
    - plantillas de estructura de regiones guardadas por el usuario y estructura propia para tablet y móvil.

## P3 — Backend

Hecho (ADR 0023 y 0024): PostgreSQL local con Drizzle y una API Fastify en `server/`, en lugar de Prisma y NestJS. Incluye:
- inicio de sesión real y permisos en el servidor;
- usuarios, categorías, tags, noticias y archivos en tablas;
- Portada, plantillas, módulos, menús, banners y General como documentos con versión;
- respaldo y restauración (`db:backup`, `db:restore`).

Pendiente:

14. **Tablas propias para los documentos de la etapa 4**, cuando dejen de cambiar seguido:
    - Portada: `Template` con su `regionLayout`, `PortadaObject` (`templateId`, `regionId`, `position`, `moduleId`), `Page` y `PageAssignment` (`noteId`, `tituloPortada`, `copetePortada`, `layout`…);
    - plantillas de notas y secciones, módulos, menús y banners.
15. **Almacén cifrado de credenciales** de integraciones en la API.
16. **Sitio público:** primera versión hecha (ADR 0025): Home, páginas, secciones y notas en http://localhost:5175, solo con lo publicado, con publicidad y HTML aislados y consentimiento mínimo. Pendiente:
    - ~~dibujo en el servidor para buscadores, Open Graph y canónica~~: hecho (ADR 0026, etapa 1). Falta: tamaño de pantalla por CSS (etapa 3), caché con invalidación al publicar (etapa 4), datos por página y servidor de producción;
    - gestor de consentimiento real (lo exige Ad Manager);
    - páginas de tag, autor y búsqueda; paginación en servidor;
    - archivos públicos limitados a los usados en lo publicado;
    - vista previa de borradores en el sitio con enlace firmado.

## P4 — Hoja de ruta funcional

21. Workflow editorial, SEO avanzado, sitio público, búsqueda, publicidad, RSS, encuestas, integraciones y reportes.
22. Funciones de IA en el editor (sugerencias de título, bajada y etiquetas), con los tokens `ai` / `ai-soft` ya reservados en la guía.
