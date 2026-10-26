# ADR 0008: módulo Banners (posiciones publicitarias, módulo Banner y ejecución de código)

- Estado: aceptada
- Fecha: 2026-10-12
- Sprint: “Especificación funcional: Módulo de Banners publicitarios”

## Contexto

El CMS tiene que administrar publicidad: imágenes con enlace y código de terceros (incluido Google Ad Manager), con tamaños estándar y variantes por dispositivo, y colocarla en las regiones del editor visual sin romper los demás módulos. El código publicitario es contenido ejecutable: no puede correr en el panel mientras se edita.

## Decisión

### Modelo: tres conceptos separados

| Concepto | Dónde vive | Qué tiene |
|---|---|---|
| **Posición publicitaria** (`BannerPosition`) | Módulo Banners, repositorio propio (`redaccion-cms.banners.v1`) | Id interno estable (`bnr-…`); identificador único legible (`key`, p. ej. `home-superior`, usado para los id del DOM); nombre, estado, campaña, notas y alineación predeterminada; variantes por dispositivo; fechas de creación y modificación. |
| **Variante** (`BannerVariant`) | Dentro de la posición: `variants.desktop / tablet / mobile` | Modo (propia, hereda de escritorio u oculta; escritorio siempre es propia); tipo de contenido; tamaños admitidos (`BannerSize[]`, el primero es el principal); flexible; espacio reservado; ancho máximo; creatividad de imagen (`BannerImageConfig`) o de código (`BannerCodeConfig`). |
| **Módulo Banner** (`BannerPlacement`) | Portada: objeto de tipo `banner` con `PortadaObject.banner` | Referencia a la posición (`positionId`); alineación propia o la de la posición; márgenes superior e inferior; activo. |

- La creatividad y los tamaños son de la posición: no se duplican en cada página. El mismo espacio se puede colocar en varios templates.
- El módulo Banner es un objeto más, como el widget: se agrega desde el Administrador de objetos de Modo Template a las regiones (grillas Gridstack de una columna). Se mueve, configura, duplica y elimina como cualquier objeto.
- No ocupa columnas de los bloques en grilla ni cambia sus noticias.
- Ocupa 2 columnas como mínimo, así que entra en las regiones laterales.

### Compatibilidad

- Los campos nuevos de Portada son opcionales (`ObjectType` suma `banner` y `PortadaObject.banner` es opcional). La colocación se normaliza al leerla (`getPlacement`), así que no hace falta migración ni subir la versión del esquema.
- Las posiciones guardadas se normalizan al cargar (`normalizePositions`):
  - completa variantes y campos faltantes;
  - corrige ids e identificadores repetidos o inválidos;
  - descarta imágenes inseguras;
  - acota números;
  - conserva el snippet tal cual.
- Un módulo cuya posición ya no existe muestra el motivo en el editor y no se dibuja en la vista previa.

### Variante efectiva y tamaños

- Para cada dispositivo se elige una sola variante, según los breakpoints del sitio (General): la propia, la de escritorio si hereda, o ninguna si está oculta. Nunca hay dos visibles a la vez.
- **Contenedor y creatividad, separados:** el módulo ocupa todo el ancho de la región y la creatividad se alinea dentro.
- **Espacio reservado antes de cargar (sin saltos de diseño):**
  - tamaños fijos: ancho y proporción fijos. En una región más angosta se achica sin deformarse; nunca se estira para llenar;
  - tamaños flexibles: ancho del contenedor (o el indicado) y alto mínimo.
- Las imágenes se muestran con `object-fit: contain`.
- Si una variante (propia o heredada) es más ancha que la pantalla del dispositivo, se avisa.

### Ejecución del código: nunca en el panel

- **Panel (Modo Contenido, Modo Template, vista previa de Portada y editor de la posición):** las creatividades de código se muestran como un marcador con nombre, tipo, tamaño, dispositivo y alineación. No se inserta el snippet, no se usa `eval` ni `dangerouslySetInnerHTML` y no se cargan scripts. Las imágenes sí se muestran (no son código).
- **Análisis sin ejecutar:** el editor resume qué carga el snippet (scripts externos, scripts en línea, iframes). Usa `DOMParser` en modo `text/html`, que arma el árbol sin ejecutar ni cargar nada.
- **Prueba aislada (opcional):**
  - está apagada por defecto, pide confirmación explícita y solo la ve un perfil con permiso de código;
  - corre el snippet en un `iframe` con `srcdoc` y `sandbox="allow-scripts"`, sin `allow-same-origin`. El origen es opaco: el código no puede leer el DOM, las cookies ni el almacenamiento del CMS, ni navegar la página;
  - se detiene al cambiar el código y no se guarda;
  - no está disponible para Ad Manager.
- **Sitio público (preparado, todavía no existe):** `runtime/PublicBannerSlot.tsx` es el único componente que ejecuta código.
  - Reserva el espacio, monta la creatividad con el adaptador del proveedor solo si hay consentimiento de cookies y la destruye al desmontar.
  - Si falla, registra el error sin el código y deja el espacio vacío.
  - Los adaptadores (`runtime/registry.ts`) son:
    - **`html`**: iframe sandbox (`allow-scripts allow-popups allow-popups-to-escape-sandbox`, para que el clic del anuncio pueda abrir una pestaña). El nivel de confianza es bajo: está aislado de la página;
    - **`gpt`** (Google Ad Manager): carga `gpt.js` una sola vez (`loadScriptOnce`) y define el espacio con la ruta de la unidad y los tamaños de la variante (`defineSlot`, `display`, `destroySlots` al desmontar). Corre en el contexto de la página, porque GPT lo necesita: es un proveedor confiable por decisión explícita, sin aislamiento. No hay refresco automático.
  - Los id de contenedor son únicos aunque una posición se repita (`claimSlotId`).
  - Los errores emiten el evento `cms:banner-error`.
- **Error de dibujo en el panel:** un `BannerBoundary` captura el error y muestra un aviso en lugar del banner; el resto de la página sigue.

### Validaciones

- **Destinos de imagen:** solo http y https; `javascript:` y otros esquemas se rechazan. Sin destino no hay enlace. Con destino, el enlace lleva `rel="sponsored"` (y `noopener noreferrer` en pestaña nueva).
- **Imágenes:** firma real del archivo y SVG sin contenido activo (`lib/imageSafety`), hasta 500 KB. Por URL, solo https. Si no carga, se avisa.
- **Snippets:**
  - el código se guarda sin modificar, solo se limita a 20.000 caracteres;
  - se rechaza si parece contener una credencial privada (clave privada, `sk_live_…`, AWS, tokens, `api_secret: "…"`);
  - la ruta de Ad Manager tiene que tener el formato `/red/unidad`.
- **Portada:** no se guarda con módulos Banner sin posición.
- **Catálogo:** no se borra una posición en uso. Se muestra en qué páginas está y se ofrece desactivarla.

### Permisos (simulados)

- No hay usuarios reales. Un perfil simulado (Administrador de publicidad / Editor sin permiso de código), elegido en el módulo, muestra el comportamiento.
- Sin permiso, los campos de código son de solo lectura, no se puede elegir “Código publicitario”, no se duplican posiciones con código y no aparece la prueba aislada.
- **El control real tiene que hacerlo el backend**: el navegador no es una barrera de seguridad.

## Consecuencias

- ✅ Portada guarda solo referencias y las grillas no cambian. Las pruebas de Portada, grillas y regiones siguen pasando.
- ✅ Un ad server nuevo es un adaptador más; la configuración ya tiene proveedor, tamaños, espacio reservado e identificadores estables.
- ⚠️ El snippet HTML en el sitio público corre en un iframe. Algunos proveedores necesitan el contexto de la página y no funcionan así; necesitan un adaptador propio, como GPT.
- ⚠️ Sin backend, cualquiera con acceso al navegador puede editar localStorage: los permisos y la detección de credenciales son ayudas, no controles.
- ⚠️ No hay campañas, segmentación, informes ni refresco de anuncios. Tampoco hay banners dentro de los bloques en grilla (en el feed de noticias): el módulo va en las regiones.
