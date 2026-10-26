# Auditoría técnica y funcional: después del sprint 2 y la guía de estilo

- Fecha: 2026-10-11 (segunda auditoría; la primera fue después del sprint 1)
- Alcance: todo el repositorio en `D:\proyecto-cms`.
- Restricción: no se agregaron funcionalidades. Solo se corrigieron errores técnicos evidentes.
- Nota (2026-10-12): después de esta auditoría se agregó el módulo Contenidos. El riesgo de que “las notas estén guardadas dentro de Portada” quedó resuelto (ADR 0003). El estado actual está en `implemented-features.md`.

## 1. Resumen

El proyecto **funciona**:

- compila sin errores;
- el linter no da avisos;
- las 55 comprobaciones de punta a punta pasan **tanto en desarrollo como en el build de producción**, sin errores ni advertencias en consola.

La persistencia en `localStorage` resiste recargas, datos dañados, cuota llena y la migración desde el formato anterior.

Se encontraron **2 problemas de accesibilidad** (corregidos) y ningún error funcional. Los riesgos principales no están en el código actual sino en la base para crecer:

- no hay control de versiones;
- las pruebas automatizadas no están dentro del repositorio;
- todo el estado vive en un único documento de Portada;
- las notas, que deberían ser del futuro módulo Contenidos, están guardadas dentro de Portada.

## 2. Método

| Verificación | Cómo | Resultado |
|---|---|---|
| Integridad de la copia | Hash de cada archivo de `D:\proyecto-cms` contra la versión entregada | ✅ Idénticos. `npm install` ya incluía Gridstack e Inter. |
| Tipos en la máquina del usuario | `tsc -b` contra el `node_modules` de Windows | ✅ Sin errores |
| Build y lint | `npm run build`, `npm run lint` en una copia Linux idéntica (el shell conectado a la carpeta no puede ejecutar los binarios nativos de Windows de Vite y oxlint) | ✅ Sin errores ni avisos |
| App en desarrollo | `npm run dev` + Chromium automatizado, 55 comprobaciones | ✅ 55/55 |
| App en producción | `npm run build` + `npm run preview` (incluye la carga diferida de Modo Template y Gridstack) | ✅ 55/55 |
| Casos borde | Anchos de 1024 y 1280 px; vista previa de un widget; aviso al cerrar con cambios; teclado en menús; estado Publicada/Pendiente y su efecto en la vista previa | ✅ Todo correcto, salvo los 2 hallazgos de accesibilidad |
| Revisión de código | Tamaño de archivos, patrones repetidos, accesos directos a `localStorage`, dependencias entre capas, roles ARIA | Ver §5 y §6 |

## 3. Dependencias

| Paquete | Uso | Observación |
|---|---|---|
| `react`, `react-dom` 19 | UI | — |
| `react-router-dom` 7 | Rutas, enlaces y `?pagina=` | Re-exporta `react-router`; migrar el import es opcional |
| `lucide-react` | Iconos (una sola familia, según la guía) | — |
| `gridstack` 14 | Modo Template (carga diferida, ~107 KB) | ADR 0002 |
| `@fontsource-variable/inter` | Fuente Inter local, sin internet | Agrega ~220 KB de fuentes, cargadas según el idioma |
| `tailwindcss`, `@tailwindcss/vite` | Estilos y tokens (`@theme`) | Están en `dependencies` aunque solo se usan al compilar; no tiene impacto en una SPA |
| `typescript` 6, `vite` 8, `oxlint` | Build y linter | `strict` explícito |

No hay dependencias sin uso. El paquete inicial pesa 421 KB (131 KB comprimido).

## 4. Errores encontrados y corregidos

| ID | Severidad | Problema | Corrección |
|---|---|---|---|
| A1 | Media (accesibilidad) | La lista de templates de Modo Template usaba los roles `listbox`/`option` sin navegación con flechas. Los lectores de pantalla anuncian un control que no se comporta como tal. | Lista de botones simples con `aria-pressed` (`TemplateMode.tsx`). |
| A2 | Baja (accesibilidad) | El asa de arrastre de los objetos tenía `aria-label` pero no recibe foco: los lectores de pantalla anuncian una acción inalcanzable. | Asa con `aria-hidden` y un `title` que indica la alternativa por teclado: menú ⋯ → *Subir*, *Bajar*, *Mover a región* (`ContentObject.tsx`). |

Los errores funcionales encontrados durante el sprint 2 (menú que se cerraba solo, aviso de migración que no aparecía, aviso de React Router) ya estaban corregidos y se volvieron a verificar.

## 5. Qué es funcional y qué es solo visual o simulado

**Funcional de punta a punta, con guardado y recarga:** todo el módulo Portada. El detalle está en `implemented-features.md`.

**Solo visual o simulado:**

| Elemento | Situación |
|---|---|
| Sesión | Actualización 2026-10-14 (ADR 0017 y 0018): hay usuarios, perfiles, permisos e inicio de sesión con contraseñas guardadas como hash en el navegador. No es seguridad real: los permisos solo cambian la interfaz y todo se verifica en el navegador. |
| 15 módulos del menú (“pronto”) | Navegan a una pantalla “Módulo pendiente”, sin funcionalidad. |
| Notas | 18 notas ficticias con imágenes SVG generadas. No tienen cuerpo, volanta, tags, autores como entidad ni archivos adjuntos. |
| *Editar contenido* | Edita título, copete, sección y estado de la nota de demostración. No es un editor de contenidos real. |
| “Publicada / Pendiente” | Es un indicador: cambia qué muestra la vista previa y qué toman los objetos automáticos, pero no se publica nada. |
| Vista previa | Simula un sitio público dentro del panel; no es el renderizado real del sitio. |
| Color de widget | Solo color de fondo; la imagen de fondo (*Archivo*) depende del módulo Archivos. |
| Guardado | Solo en el navegador actual (`localStorage`); no se comparte entre navegadores ni usuarios. |

## 6. Arquitectura y código

### Lo que está bien resuelto

- **Separación por funcionalidad:** UI genérica en `components/ui`, layout aparte y módulo `features/portada`.
- **Lógica fuera de los componentes:** las mutaciones son acciones puras (`reducer.ts`) y las reglas viven en `selectors.ts` y `catalog.ts`.
- **Persistencia desacoplada:** ningún componente accede a `localStorage` (verificado con búsqueda). Todo pasa por `PortadaRepository`, que es asíncrona.
- **Evolución de datos:** esquema versionado con migraciones (`migrations.ts`).
- **Diseño centralizado:** todo el diseño sale de los tokens (`@theme`). No quedan colores de paleta ni hexadecimales en los componentes (verificado).
- **Documentación:** las decisiones están registradas (ADR 0001 y 0002) y hay instrucciones para asistentes en `CLAUDE.md`.

### Hallazgos (no son errores; se documentan, no se cambiaron)

| Hallazgo | Detalle | Recomendación |
|---|---|---|
| Utilidades fuera de lugar | `uid()` está en `lib/placeholder.ts` (archivo de datos de demostración); `slugify()` y `uniqueSlug()` están en `reducer.ts` y los usa `WidgetModal`. | Moverlas a `lib/ids.ts` y `lib/slug.ts`. |
| Acoplamiento de capas | `Topbar` (layout) importa el store de Portada para los breadcrumbs. Es la única dependencia de layout hacia una funcionalidad. | Breadcrumbs por metadatos de ruta (`handle`) antes de sumar módulos. |
| Archivos grandes | `ObjectEditor.tsx` (337 líneas), `reducer.ts` (322), `TemplateMode.tsx` (298), `ContentObject.tsx` (222). | Separar el formulario de widgets del de objetos; extraer los paneles laterales de Modo Template. |
| Validaciones repartidas | Las reglas están en `selectors.ts`, `ObjectEditor`, `WidgetModal`, `validateForSave` y el reducer. | Un módulo de dominio sin React, reutilizable por el backend. |
| Lógica repetida menor | La apertura de menú contextual está duplicada en `NoteCard` y `ContentObject`; `getPlantilla(...).regions.find(...)` aparece en 3 lugares. | Hook `useContextMenu()` y selector `getRegion()`. |
| Store único | Todo Portada (notas incluidas) es un documento que se guarda entero. | Un repositorio por módulo; las notas pasan a Contenidos. |

## 7. ¿Está preparado para crecer hacia un CMS completo?

**Parcialmente.** La base de Portada es sólida y extensible, pero faltan cimientos transversales antes de sumar módulos:

| Cimiento | Estado | Por qué importa |
|---|---|---|
| Control de versiones (git) | ❌ No existe | Sin historial no hay forma segura de revertir un cambio grande. |
| Pruebas automatizadas en el repo | ❌ Solo en un script externo | Cada módulo nuevo puede romper Portada sin que se note. |
| Capa de datos por módulo | ❌ Un solo documento | Contenidos, Archivos o Tags necesitan entidades propias y cargas parciales. |
| Entidad de contenido completa | ❌ Nota mínima | El resto del CMS (workflow, SEO, búsqueda) gira alrededor del contenido. |
| Usuarios, roles y permisos | ❌ Solo un perfil fijo | El workflow editorial y la autoría lo requieren. |
| Navegación y layout | ✅ Configurable | Agregar un módulo es una entrada en `navigation.ts` y una ruta. |
| Diseño y componentes UI | ✅ Tokens y componentes compartidos | Los módulos nuevos heredan el estilo. |
| Preparación para API | ✅ Repositorio asíncrono, ids de texto, acciones puras | Falta el bloqueo optimista (`version`). |
| Carga por módulo | ✅ Rutas diferidas posibles (Modo Template ya lo usa) | Aplicarlo a cada módulo nuevo. |

## 8. Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| No hay git | Alto | `git init` y un primer commit ya. |
| Las pruebas no viven en el repo | Alto | Pasarlas a `@playwright/test` y sumar Vitest para el dominio. |
| Las notas viven dentro de Portada | Alto al crear Contenidos | Separar antes de construir el módulo Contenidos. |
| Gana la última escritura (varias pestañas) | Medio | Evento `storage` ahora; `version` con la API. |
| Modo Contenido no tiene arrastre táctil | Bajo (herramienta de escritorio) | Evaluar `@dnd-kit` si hace falta. |
