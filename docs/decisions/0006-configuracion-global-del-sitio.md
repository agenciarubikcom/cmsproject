# ADR 0006: configuración global del sitio (módulo General) y variables --site-*

- Estado: aceptada
- Fecha: 2026-10-12
- Sprint: “Nuevo módulo: General — Configuración global del sitio”

## Contexto

Hacía falta un lugar para la identidad visual, las tipografías, el layout, la información institucional, las redes y el SEO por defecto del medio. Esa configuración tiene que verse en las vistas previas existentes y quedar lista para el futuro sitio público. No debe pisar lo que definan los templates, los objetos o las notas.

## Decisión

1. **Repositorio propio** (`SettingsRepository`, clave `redaccion-cms.general.v1`), con la misma forma que los de Portada y Contenidos.
   - Al cargar, `normalizeSettings` completa con los valores predeterminados lo que falte o tenga otro tipo, agrega las redes predefinidas que no estén y asigna ids. Así, sumar campos nuevos no rompe datos guardados.
   - Los valores predeterminados están tipados y completos (`createDefaultSettings`).
2. **Borrador y guardado** igual que en Portada: el store (`SettingsStoreProvider`, a nivel de la aplicación) guarda lo **guardado** y el **borrador**.
   - *Guardar* valida todo.
   - *Cancelar* y *Restaurar valores predeterminados* piden confirmación. Restaurar carga los predeterminados en el borrador y hay que guardar para aplicarlos.
   - Salir del módulo con cambios pide confirmación, y el navegador avisa al cerrar.
3. **Variables CSS del sitio, separadas de las del panel.** Lo guardado se traduce a variables `--site-*` (paleta, familias, tamaños, escala de titulares, anchos, márgenes, separaciones y colores de la cabecera) en un `<style>` global (`buildThemeCss`).
   - **Tailwind (`@theme inline`)** expone utilidades como `bg-site-primary`, `text-site-text` o `font-site-heading`, que leen la variable en cada elemento.
   - **Las previsualizaciones de General** aplican en línea las variables del *borrador*.
   - **El resto de la aplicación** usa lo *guardado*.
   - **El panel del CMS** (botones, menús, formularios) mantiene sus tokens: la marca del medio no debe cambiar los colores de la herramienta ni su contraste.
   - **Lo que consume el sistema compartido:**
     - la vista previa de Portada;
     - la vista previa de las notas;
     - las tarjetas de los bloques en grilla;
     - los cuerpos de las notas (`.rich-text-article`);
     - el snippet SEO del editor de notas.
4. **Tema oscuro:** hay dos paletas editables (clara y oscura) y un modo: *claro*, *oscuro* o *según el dispositivo* (`prefers-color-scheme`). Los atributos `data-site-theme` permiten forzar un tema en una zona.
5. **Fuentes:**
   - **del sistema**, con Inter incluida en el proyecto, que funciona sin internet;
   - **externas, declaradas** (familia, hoja de estilos https y respaldo). Una fuente externa solo se descarga si está **activa y asignada** a algún uso, con `<link rel="stylesheet">`: nunca scripts. Sin conexión se usa el respaldo.
6. **Breakpoints:** la vista previa de Portada elige el layout de escritorio, tablet o móvil con los breakpoints configurados (`useSiteBreakpoint`), y por debajo de escritorio apila las regiones. Las media queries CSS no pueden leer variables, por eso se calcula en JavaScript.
7. **Jerarquía de configuración** (de menor a mayor prioridad):
   - **global (General):** valores por defecto;
   - **template:** estructura de regiones (ADR 0005);
   - **objeto editorial:** tipo, estilo, cantidad, layout del bloque en grilla (ADR 0004);
   - **nota:** metadatos SEO propios, imagen y textos de portada.

   General **no modifica** templates ni objetos existentes. Sus valores se usan solo donde no hay una configuración más específica. Por ejemplo, el meta título de la nota prevalece sobre la plantilla de título y la imagen de la nota sobre la imagen Open Graph por defecto.
8. **Seguridad:**
   - Integraciones solo admite **identificadores públicos**. Un valor que parece una credencial privada (prefijos conocidos, nombres como *token* o *secret*, cadenas largas aleatorias) bloquea el guardado: nunca llega a localStorage.
   - Lo cargado no se ejecuta: no se insertan scripts, solo hojas de estilos de fuentes activas.
   - Los colores que no son HEX válidos no llegan a la hoja de estilos.

## Consecuencias

- ✅ Un solo esquema tipado (`SiteSettings`) que el sitio público podrá consumir tal cual, junto con `SiteHeader` y `SiteFooter`.
- ✅ Las vistas previas existentes muestran la marca, el menú, el pie, los colores, las fuentes y el ancho configurados.
- ⚠️ Las imágenes subidas (logotipos, favicon, Open Graph) se guardan como data URI en el navegador, con límites de 100–500 KB, hasta que exista el módulo Archivos.
- ⚠️ El favicon y el título no se aplican a la pestaña del CMS: son del sitio público.
- ⚠️ Los colores de la cabecera son fijos y no cambian con el tema oscuro.
