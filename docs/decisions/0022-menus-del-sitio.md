# ADR 0022: menús del sitio con destinos y uno por tipo de página

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-25
- **Relacionadas:** ADR 0006 (configuración global), 0008/0019 (enlaces de bloques), 0012 (categorías por id), 0017 (permisos), 0020 (diseño de secciones).
- **Reemplaza:** el editor “Menú principal” de General › Cabecera (lista de texto + URL libre).

## Contexto

El usuario pidió: “Me está faltando la opción de menú, la misma debería permitir usar las categorías y enlaces internos o externos, me gustaría poder indicar el menú a usar por tipo de página.”

Hasta ahora había un solo menú, en General › Cabecera: elementos con texto y una URL escrita a mano, sin validar y sin relación con las categorías. Si una categoría cambiaba de nombre o de slug, el menú quedaba desactualizado. Además, todo el sitio usaba el mismo menú.

## Decisión

### Módulo Menús (`features/menus`, ruta `/menus`, grupo Diseño)

- **Menús con nombre** (hasta 20). Cada uno tiene hasta 12 elementos y un nivel de submenú con hasta 12 elementos.
- **Destino de cada elemento** (`MenuTarget`), siempre por referencia y nunca como HTML:
  - `categoria`: por id (ADR 0012). Lleva a `/seccion/<slug>`. Con *Sumar sus subcategorías*, las subcategorías activas se agregan al submenú en su orden, después de los subelementos propios y sin repetir destinos.
  - `pagina`: una página de Portada, por id (`/` para Home, `/<slug>` para las demás).
  - `ruta`: una ruta interna del sitio. Debe empezar con una sola `/` y usar solo caracteres de URL, así que no acepta esquemas, `//` ni espacios.
  - `externo`: URL http(s) validada con `safeExternalUrl` (rechaza `javascript:` y otros esquemas peligrosos), con la opción *Abrir en una pestaña nueva*.
- **Texto:** si queda vacío en una categoría o una página, se usa su nombre. Así, el menú sigue los cambios de nombre.
- **Elementos inválidos:** `resolveMenu` no los dibuja. Por ejemplo, una categoría eliminada o inactiva, una página que ya no existe o una URL inválida. El editor los marca y no deja guardar.

### Menú por tipo de página

`MenusData.assignments` guarda el menú de cada tipo, o “Sin menú”:

| Tipo | Qué páginas |
|---|---|
| `home` | La Home de Portada. |
| `pagina` | Otras páginas de Portada sin categoría (especiales). |
| `seccion` | Páginas de Portada con categoría y páginas de Diseño de secciones. |
| `nota` | La página de cada noticia (plantillas de notas). |

- La cabecera del sitio la dibuja siempre `SiteMenuHeader pageType=…`, que llama a `SiteHeader` con el menú ya resuelto.
- El tipo de una página de Portada sale de `pageTypeOf` (`slug === 'home'` → Home; con `categoryId` → sección; si no, otra página).
- No se puede eliminar un menú que usa algún tipo de página: primero hay que elegir otro.

### Menú propio de una sección o de una página

El usuario preguntó: “¿Pero yo podría indicarle a la página Cultura, por ejemplo, que use cierto menú?”, y eligió la propuesta recomendada.

- **Prioridad** (`chooseMenu`): la página de Portada, después la categoría y por último el tipo de página.
  - La categoría puede tener un menú propio o heredarlo de la categoría superior más cercana que eligió uno.
  - En los tres niveles se puede elegir “Sin menú” (`NO_MENU = 'ninguno'`).
  - Un menú que ya no existe se ignora y se hereda el siguiente.
- **Categoría:** `Category.menuId`, en el formulario de Categorías (*Menú de la sección*). Lo usan:
  - la página de la sección de Diseño de secciones;
  - la página de Portada que tenga esa categoría;
  - las subcategorías que no elijan otro.
- **Página de Portada:** `PortalPage.menuId`, en Modo Template (lista de páginas, *Menú*). Usa la acción `setPageMenu` y se guarda con Portada.
- **Notas:** usan el menú de su tipo, no el de su sección, para que el cambio sea predecible. Que tomen el de su sección quedó propuesto como opción.
- **Selectores:** la opción vacía dice qué se hereda y de dónde (`choiceLabel`), por ejemplo «Heredar: “Cultura” (de Cultura)».
- **Eliminar:** un menú elegido por una categoría o una página tampoco se puede eliminar (`menuOverrides`). La pantalla Menús dice quién lo usa.
- **Datos:** campos opcionales que se validan al leerlos, sin cambiar el esquema de Portada ni el de la taxonomía.

### Datos y migración

- **Repositorio:** `menusRepository` (`features/menus/storage.ts`), clave `redaccion-cms.menus.v1`, esquema 1, vía `lib/localStore` (con `tenantId` y `quarantine`). Aparece en Respaldo de datos.
- **Sin migración al iniciar:** mientras no hay menús guardados, `menusFromLegacy` convierte el menú de General en el «Menú principal» y lo asigna a los cuatro tipos de página.
  - `/` pasa a la Home.
  - `/<slug>` o `/seccion/<slug>` de una categoría pasa a esa categoría.
  - El slug de una página de Portada pasa a esa página.
  - Otra ruta queda como ruta interna, y una URL http(s), como externa.
- Ese menú convertido **se guarda la primera vez que se cambia algo**. General no se modifica (`header.menu` queda como dato heredado, sin editor). No se pierde nada y se puede volver atrás.
- **Categorías:** `taxonomyReferences` cuenta los menús que enlazan a una categoría, también desde un submenú. Mientras haya alguno, no se puede eliminar sin cambiarlo antes.

### Permisos

Hay un permiso nuevo, `menus.gestionar`, en el grupo Configuración. Lo tienen Propietario y Administrador por defecto. **Los perfiles ya guardados no lo tienen**: hay que marcarlo en Perfiles, salvo Propietario, que tiene todo siempre (igual que en ADR 0019).

## Consecuencias

- General › Cabecera conserva los colores y el interruptor *Mostrar la navegación*. El contenido del menú se edita en Menús, y la vista previa de General muestra el menú de la Home.
- En las vistas previas los enlaces no navegan: muestran su destino como título. Los submenús se abren al pasar el mouse o al llegar con el teclado.
- **Pendiente o propuesto:**
  - que las notas usen el menú de su sección (opción);
  - menús en el pie (hoy siguen siendo los enlaces de General › Pie);
  - destinos a una nota puntual.
