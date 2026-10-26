# ADR 0019: generador de módulos reutilizables y colocaciones aparte

- **Estado:** aceptada e implementada: tipo personalizado con noticias, presentaciones en tarjetas y en grilla, y posiciones con imagen, video de YouTube o HTML (2026-10-18; ver “Presentación en grilla” y “Otros contenidos en la grilla”).
- **Fecha:** 2026-10-17
- **Relacionadas:** ADR 0009 (motor de selección), 0010 (diseño de notas), 0017 (permisos).

## Contexto

La especificación pide un generador de módulos: un módulo se define una vez (por ejemplo, “Últimas noticias”: personalizado, tarjetas, 6 noticias, compartido) y se coloca en Portada, en otras páginas y en las plantillas de notas. Un cambio en el módulo se ve en todos los lugares; cada lugar puede ajustar algunas propiedades sin tocar el módulo.

Restricciones:

- sin backend ni base de datos;
- los componentes no usan `localStorage`: todo pasa por repositorios;
- no se ejecuta HTML ni código;
- los datos guardados, las migraciones y los respaldos tienen que seguir funcionando;
- solo se muestra como funcional lo que funciona.

### Auditoría previa

- **Widgets de Portada** (`kind: 'widget'`) ya eran “una página reutilizable”, pero su contenido es una composición de objetos de una sola portada. No sirven en las plantillas de notas ni tienen ajustes por lugar.
- **Objetos de Portada** y **elementos de las plantillas de notas** viven en documentos distintos con su propio esquema (Portada 6, plantillas 2). Cada uno tiene su editor, su borrador y su guardado.
- **`selectNotes`** (ADR 0009) ya resuelve cualquier selección de noticias con contexto (la nota actual, su sección, su autor).

### Lo que eligió el usuario

- Dónde se guardan las colocaciones: **en una colección aparte** (no dentro de cada documento).
- Tipos: **solo el personalizado con noticias** en esta fase.
- Permiso: **uno nuevo**, `modulos.gestionar`.

## Decisión

### Datos (`redaccion-cms.modulos.v1`, esquema 1)

- **Módulo** (`ModuleDefinition`): id, nombre (único sin distinguir mayúsculas), descripción, tipo, presentación, capacidades, noticias (`selection` del motor y fijadas), visualización (título, mostrar título, imagen, bajada, autor, fecha), estilo (columnas 2–4, proporción de la imagen, con marco), `reuse: 'shared'`, `copiedFrom`, activo y fechas.
- **Colocación** (`ModulePlacement`): id, módulo, lugar (`portada`: template y región; `nota`: plantilla, región y columna), orden, estado (`pendiente` | `ubicada`), ajustes (`overrides`) y fechas.
- Repositorio `features/reutilizables/storage.ts` (`modulesRepository`) sobre `lib/localStore`: sobre con medio, copia de lo ilegible y exportación en Respaldo de datos. Arranca vacío: no hay módulos de ejemplo.

### Anclas: cómo se une un lugar con su colocación

Portada y las plantillas no guardan la configuración del módulo, solo un **ancla**:

- en Portada, un objeto de tipo `modulo` con `module: { moduleId, copyOf? }`;
- en una plantilla de notas, un elemento de tipo `modulo` con `config: { moduleId, copyOf? }`.

**El id del ancla es el id de la colocación.** `moduleId` es una pista (para no quedar en blanco si la colección no se pudo leer) y `copyOf` marca de qué ancla salió al duplicar. Como el id viaja con el objeto, mover un objeto de región o de columna **conserva sus ajustes**.

### Sincronización (`sync.ts`, pura)

`syncPlacements` compara las colocaciones con las anclas de lo **guardado** y de los **borradores** abiertos (Portada y el editor de plantillas los informan al store):

| Situación | Resultado |
|---|---|
| Ancla guardada | colocación `ubicada`, con lugar y orden |
| Ancla solo en un borrador | colocación `pendiente` (todavía no se ve en el sitio) |
| Colocación sin ancla en ningún lado | se elimina, **salvo** que esa fuente no se haya podido leer (`unknownKinds`) |
| Ancla sin colocación | se crea; si es copia (`copyOf`), con los ajustes del original |
| Ancla sin módulo elegido o con un módulo que no existe | no crea nada |

Es idempotente: si no cambia nada, no se guarda.

### Resolución (`resolveModuleConfig`, pura)

En este orden: **valores del tipo → módulo → ajustes de la colocación → límites del lugar**.

- Se pueden ajustar por lugar: `itemCount`, `columns`, `title`, `showTitle`, `showImage`, `showCopete`, `showAuthor`, `showDate` (`OVERRIDABLE`).
- **No se pueden ajustar** el id, el tipo, la presentación ni los filtros de la selección: son del módulo, y para cambiarlos se edita el módulo o se crea una copia.
- Límite del lugar (`maxColumns`): móvil 1; tablet hasta 2; según el ancho de la región, 9 columnas o más → 4, 6 o más → 3, 4 o más → 2, menos → 1.
- Las noticias salen de `selectNotes` (`items.ts`) con el contexto del lugar: en una nota, su sección, su autor (`authorId`) y sus tags, y se excluye la propia nota.

### Pantallas

- **Módulos** (`/modulos`): búsqueda, filtros por tipo y estado, crear, editar, duplicar, activar o desactivar, eliminar (con confirmación; **bloqueado si está colocado**). Estado vacío real.
- **Editor** (`/modulos/nuevo`, `/modulos/:id`): datos, noticias (el mismo `SelectionEditor` de Portada), visualización y estilo, con **vista previa con noticias reales**. Lista de “Dónde se usa” con enlace a cada lugar y “Separar”: crea una copia del módulo y apunta esa colocación a la copia.
- **Portada:** “Módulo reutilizable” en el catálogo de objetos de Modo Template. Su editor elige el módulo y los ajustes (“Como el módulo (x)”). Guardar con un objeto sin módulo elegido está bloqueado.
- **Diseño de notas:** elemento “Módulo reutilizable” en el catálogo; las propiedades tienen el mismo formulario (`PlacementFields`). La revisión avisa si falta elegir el módulo.
- **Referencias rotas:** si el módulo se eliminó o está inactivo, el editor lo dice en el lugar. En el sitio no se muestra nada; nunca falla en silencio dentro del panel.

### Tipos y presentaciones

- Registro tipado (`MODULE_TYPES`, `PRESENTATIONS`, `CAPABILITIES`) con `available`.
- Disponibles: tipo **personalizado** (con la capacidad registrada `noticias`) y presentaciones **tarjetas** y **grilla**.
- `editorial`, `media` y `commercial`, y `list` y `featured-list`, están tipados como puntos de extensión y **no se ofrecen** (la validación los rechaza).
- El personalizado se arma solo con capacidades registradas: no hay HTML, CSS ni código libre.

### Permiso

`modulos.gestionar` (grupo Configuración), en Propietario y Administrador. **Los perfiles ya guardados no lo tienen**: hay que marcarlo en Perfiles y permisos (salvo Propietario, que tiene todo siempre).

## Consecuencias

- Un módulo se edita una vez y se ve en todos los lugares; cada lugar conserva sus ajustes al moverlo o duplicarlo.
- Portada y las plantillas no cambian de esquema: el tipo `modulo` es un valor nuevo que se normaliza al leerlo.
- La colección de colocaciones es un índice derivado que se puede reconstruir: si se pierde, las anclas vuelven a crear las colocaciones (sin ajustes).
- **Limitaciones:**
  - los ajustes son por objeto del template, no por página de Portada (todas las páginas que usan ese template comparten los ajustes);
  - un borrador de plantilla de notas que se descarta sin guardar deja de contar al salir del editor;
  - importar en Respaldo solo los módulos, sin Portada ni plantillas, puede dejar colocaciones que la sincronización elimina al abrir.
- **Próximo:** presentaciones lista y lista destacada; tipos media y comercial; ajustes por página en Portada; módulos dentro del cuerpo de la nota (TipTap); y, con backend, la misma colección como tabla con claves foráneas.

## Presentación en grilla (2026-10-18)

### Pedido y decisiones del usuario

Armar módulos con el mismo sistema de grilla que los bloques de Portada. El usuario eligió:

- **Posiciones en orden:** la grilla define posiciones 1, 2, 3…; las noticias de la selección las llenan en orden de lectura, y una posición puede tener una nota fija.
- **La grilla es del módulo:** todos los lugares muestran la misma distribución. Cada lugar solo cambia el título, si se ve, y puede ocultar imágenes o bajadas. Para otra distribución se duplica el módulo.
- **Con el diseño de las grillas:** encabezado (título y/o logo), sponsor y colores, guardados en el módulo.

### Datos

`ModuleDefinition.grid` (opcional; con la presentación `grid` siempre existe):

- `slots`: posiciones en orden de lectura de escritorio. Cada una tiene `id` (`pos-1`…), `layout` (el mismo `TileLayout` de los bloques en grilla: celda de escritorio, celdas opcionales de tablet y móvil, variante, proporción y qué se ve) y `noteId` opcional (nota fija).
- `config`: plantilla, plantilla inicial y modo de tablet y móvil (`BlockLayoutConfig`).
- `design`: `BlockDesign` (ADR 0007), normalizado con `normalizeBlockDesign`.

**La cantidad de noticias es la cantidad de posiciones** (`syncGridCount`): cambiar una cambia la otra. No sube el esquema: `grid` es un campo opcional que se normaliza al leer (`normalizeGrid` reubica celdas inválidas o superpuestas, quita ids repetidos y notas fijas duplicadas; si no queda ninguna posición usable, se arma la predeterminada).

### Reutilización (sin duplicar reglas)

- Las posiciones se convierten en elementos de bloque en grilla (`slotItems`) para usar las funciones puras de `portada/blockLayout.ts`: plantillas, colisiones, compactar, celdas por tamaño y `effectiveLayout`.
- El editor (`ModuleGridEditor`, pestaña “Grilla y diseño” del generador) usa `GridCanvas` (Gridstack, 12 columnas; nunca anidado), `GridTile`, `BlockFrame` y `BlockDesignPanel` (con `hideFooter`: se guarda con el módulo).
- El dibujo en el sitio usa `BlockFrame` + `BlockGridView`, igual que los bloques en grilla.

### Noticias (`fillSlots`, puro)

1. Las posiciones con nota fija la muestran si existe, no es la nota actual y, en el sitio, está publicada.
2. Las demás posiciones se llenan en orden de lectura con `selectNotes` (límite = posiciones libres), excluyendo las fijas. Las fijadas del modo mixto o manual van primero, como en tarjetas.
3. Nunca se repite una nota. Una posición sin noticia no se dibuja en el sitio; en el editor se ve vacía con el motivo.

### Resolución y lugar

- Ajustes válidos en la grilla (`overridableFor('grid')`): título, mostrar título, y ocultar imágenes o bajadas en todas las posiciones. La cantidad y las columnas no aplican, y el formulario del lugar no las muestra.
- El título del encabezado es el del diseño, o el título o el nombre del módulo; el ajuste del lugar lo reemplaza.
- **Tamaño según el lugar** (`gridBreakpoint`): se usa el más angosto entre la pantalla y el ancho de la región o columna. 8 columnas o más = escritorio; 6 o 7 = tablet; menos = móvil. Así, una grilla en la lateral de 4 columnas usa su distribución de móvil.

### Limitaciones

- Las posiciones sin noticia dejan su hueco en la distribución de escritorio.
- Los enlaces del encabezado y del sponsor se resuelven con las páginas de Portada, igual que en los bloques.
- Los clics del sponsor se registran con el id de la colocación y la página `modulo`.

## Otros contenidos en la grilla: imagen, video de YouTube y HTML (2026-10-18)

### Pedido y decisiones del usuario

“Un módulo debería permitir otro tipo de contenido y no solo notas: HTML, video de YouTube (sin nota) e imágenes.” El usuario eligió:

- **Dónde:** en cada posición de la grilla (un módulo puede combinar noticias, imágenes, videos y HTML).
- **HTML:** aislado como los banners de código (ADR 0008). Se acepta cualquier HTML, incluso scripts de terceros; nunca se ejecuta en el panel, y en el sitio corre en un iframe sandbox.
- **Permiso:** uno nuevo, `modulos.codigo` (“Código HTML en módulos”), en Propietario y Administrador.

Esto **modifica a sabiendas** una restricción del proyecto (“no ejecutar HTML ingresado por usuarios”). Queda limitada como en Banners: el código nunca corre en el CMS ni con el origen del sitio.

### Datos

`ModuleSlot.kind`: `noticia` (valor por defecto, para los datos anteriores), `imagen`, `video` o `html`. Cada tipo tiene su objeto, que se conserva si se cambia de tipo (se puede volver atrás sin perderlo):

- `image`: `src` (`media:<id>` de la biblioteca o URL https validada con `sanitizeStoredImage`), texto alternativo (obligatorio), epígrafe y enlace. El enlace es sin destino, una página de Portada o una URL externa: no se ofrece “sección”, y si llega en datos alterados se descarta, así no queda una referencia a Categorías fuera de `taxonomyReferences`.
- `video`: solo el id validado (`parseYouTube`), el segundo de inicio, un título accesible y un epígrafe. Nunca URLs ni código para incrustar.
- `html`: descripción (título accesible del iframe) y código, guardado tal cual como texto, de hasta 20.000 caracteres.

La nota fija (`noteId`) es solo de las posiciones de noticia. Las noticias de la selección llenan **solo** esas posiciones. No sube el esquema: son campos opcionales que se normalizan al leer.

### Dibujo

- `GridCellsView` (`portada/BlockGridView.tsx`): la grilla de 12 columnas con cualquier contenido. La usan `BlockGridView` (noticias) y los módulos. Las reglas de celdas siguen siendo las de `blockLayout`.
- **Imagen:** `MediaImg`. El enlace se arma con `resolveLink`, que rechaza esquemas peligrosos. En el panel no navega, igual que los enlaces del encabezado y el sponsor.
- **Video:** técnica “lite”. Primero la miniatura y un botón “Reproducir”; recién al tocarlo se carga el reproductor de youtube-nocookie.com, desde el segundo elegido. En el editor de la grilla, solo la miniatura.
- **HTML en el panel** (editor, vista previa, Modo Contenido y notas): `HtmlSlotView`, un marcador que lo dice. `ModuleView` tiene `surface: 'panel' | 'public'`; todo el CMS usa `'panel'`.
- **HTML en el sitio publicado:** `PublicHtmlSlot`, con `createSandboxedFrame` de Banners. Es un iframe con `srcdoc`, `sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"` y sin `allow-same-origin`, así que tiene un origen opaco: no lee el DOM, las cookies ni el almacenamiento del sitio. Ocupa la celda. Como pasa con `PublicBannerSlot`, lo usará el sitio público: este prototipo no tiene uno.
- **Prueba aislada:** en el editor, “Probar aislado” monta el código en un `SandboxFrame` (solo `allow-scripts`, sin ventanas emergentes). Se activa a mano y se detiene al cambiar el código.

### Permiso `modulos.codigo`

- Sin el permiso, una posición HTML se ve en solo lectura: no se cambia su tipo, su código ni su descripción, y no se duplica ni se quita. Tampoco se puede convertir otra posición en HTML.
- El store también lo controla: `saveModule(m, { canCode })` rechaza el guardado si cambió `htmlSignature` (qué posiciones tienen HTML y con qué código).
- Duplicar un módulo o “Separar” copian el HTML existente sin pedir el permiso: no cargan código nuevo.
- Como todo permiso de este prototipo, es solo de interfaz (ADR 0017): el servidor tiene que repetir el control.

### Otros cambios

- **Archivos:** cuenta los usos de las imágenes de los módulos (también los logos del encabezado y del sponsor), así no se puede eliminar una imagen en uso.
- **Categorías y tags:** `taxonomyReferences` ahora ve los filtros de la selección de cada módulo y los enlaces a una sección del encabezado o del sponsor de su grilla. Antes los módulos no estaban.

### Limitaciones

- El HTML ocupa exactamente la celda; si su contenido es más alto, se recorta (sin barra de desplazamiento).
- Sin conexión, la miniatura del video no se ve (se pide a i.ytimg.com).
- El HTML de terceros puede cargar scripts externos dentro del iframe: el aislamiento protege al sitio, pero no controla qué hace ese contenido.
