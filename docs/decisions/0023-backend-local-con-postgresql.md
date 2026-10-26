# ADR 0023: backend local con PostgreSQL

- **Estado:** aceptada (2026-10-25): PostgreSQL y Drizzle. **Etapas 0 a 4 implementadas: con la API, todos los datos del medio están en la base.**
- **Fecha:** 2026-10-25
- **Relacionadas:** ADR 0011 (multiempresa, fase A), 0016 (archivos), 0017 y 0018 (usuarios e inicio de sesión), `docs/architecture/auditoria-multiempresa.md` (fase C).

## Contexto

El usuario preguntó si era buen momento para pasar a una base de datos y aclaró: “por ahora vamos a tener todo local”.

Situación actual:
- Todo vive en el navegador: `localStorage` para los datos e IndexedDB para los archivos.
- El inicio de sesión y los permisos son solo de interfaz.
- Los datos no se comparten con nadie.

La auditoría multiempresa dejó como requisito previo la fase B: categorías y tags como entidades, autores como usuarios y biblioteca de archivos. Las tres están hechas.

En la máquina de desarrollo hay:
- **PostgreSQL 18** como servicio de Windows (`postgresql-x64-18`, en `C:\Program Files\PostgreSQL\18`);
- MySQL 8;
- Node 22.

No hay Docker.

## Propuesta

### Dónde corre

Todo en la máquina local:
- la base en el PostgreSQL 18 ya instalado;
- la API como proceso de Node;
- el panel con Vite, como hoy.

`npm run dev` levanta la API y el panel juntos. Vite reenvía `/api` a la API, así que hay un solo origen y no hace falta CORS. No se publica nada en internet.

### Base de datos

- **PostgreSQL 18 local**, que es lo que la auditoría ya asumía. Se usa MySQL solo si el usuario lo prefiere.
  - Una base propia: `redaccion_cms`.
  - Un usuario propio con permisos solo sobre esa base: `redaccion_app`. Nunca el superusuario `postgres`.
- **Credenciales en `.env.local`**, que no se sube a ningún lado. Hay un `.env.example` sin valores reales.
  - La contraseña de la base la elige el usuario. El script de preparación se la pide y no la muestra ni la escribe en otro lugar.
- **Migraciones de base de datos** versionadas en `server/db/migrations/`, en SQL legible.
  - Se aplican con `npm run db:migrate`.
  - Reemplazan, para lo que pase a la base, a las migraciones de arranque del navegador.
- **Multiempresa:** cada tabla lleva `tenant_id`, y cada consulta filtra por el medio de la sesión. Hay un único medio de demostración, igual que hoy.

### API

- **Tecnología:**
  - Node 22 con TypeScript, en una carpeta `server/` dentro del mismo proyecto.
  - Servidor HTTP **Fastify**: liviano, con validación de esquemas.
  - **Drizzle ORM** con `node-postgres`: tipos de TypeScript a partir del esquema y migraciones en SQL.
  - Alternativa: Prisma, más conocido, pero más pesado y con su propio lenguaje de esquema.
- **Reglas compartidas:** el servidor importa las funciones puras que ya existen en `src/features/*/model.ts`, `selectors.ts` y `access.ts` (normalizar, validar, permisos). Las reglas no se duplican y el servidor no confía en lo que manda el navegador.
- **Concurrencia:** cada registro lleva `version`. Si dos personas editan lo mismo, la segunda recibe un aviso de conflicto en lugar de pisar los cambios.

### Inicio de sesión y permisos (reemplaza lo local de ADR 0018)

- **Contraseñas:** se guardan solo como hash Argon2id, en el servidor.
- **Sesión:** cookie `HttpOnly`, `SameSite=Lax` y `Secure` cuando haya HTTPS, guardada en la tabla `sessions`. El navegador no guarda credenciales.
- **Permisos:** se comprueban en la API con las mismas funciones de `access.ts`. La interfaz sigue ocultando lo que no corresponde, pero el control real pasa a estar en el servidor.
- **Primer ingreso:** se mantiene el paso actual de configurar el acceso del propietario, ahora contra la API. No hay contraseñas por defecto.

### Cómo se guardan los módulos

| Etapa | Qué | Cómo |
|---|---|---|
| 0 | Base | Base y usuario, servidor, `GET /api/health`, migraciones, `npm run dev` con los dos procesos. |
| 1 | Usuarios, perfiles y sesión | Tablas `users`, `roles`, `sessions` y `credentials`. Inicio de sesión real. |
| 2 | Categorías, tags y contenidos | Tablas `categories`, `tags`, `notes` y `note_tags`. Slug único por medio. El cuerpo de la nota sigue en JSON (`jsonb`), como hoy. |
| 3 | Archivos | Metadatos en `media` y archivos en disco (`server/storage/media/<medio>/`), servidos por la API. Reemplaza a IndexedDB. |
| 4 | Lo que todavía cambia | Portada, plantillas, módulos, menús, banners y General, como **documentos JSON por medio** en una tabla `documents` (`tenant_id`, `module`, `data jsonb`, `schema_version`, `version`). Siguen usando sus migraciones y normalizaciones actuales. Pasan a tablas propias cuando se estabilicen. |

- **Repositorios:** cada módulo suma un repositorio que habla con la API y cumple la misma interfaz que el actual. Los componentes no cambian.
- **Datos de prueba:** el repositorio de `localStorage` se conserva para las pruebas y para usar el panel sin servidor. `VITE_STORAGE=api|local` elige cuál usar.
- **Carga inicial:** `npm run db:import <archivo.json>` usa el JSON de *Respaldo de datos*, que ya incluye el medio y la versión de cada módulo, más los archivos de IndexedDB, que necesitan su propia exportación (a revisar en la etapa 3).
- **Copias:** `npm run db:backup` con `pg_dump`, a una carpeta local.

## Consecuencias

- El proyecto pasa a tener dos procesos y depende de que el servicio de PostgreSQL esté corriendo.
- `npm test` se mantiene sin base. Las pruebas de la API usan una base de prueba separada (`redaccion_cms_test`) que crean y borran.
- **CLAUDE.md:** se actualiza la regla “No agregues backend, base de datos ni autenticación sin que se pida”. Se pidió: el backend queda limitado a lo que apruebe este ADR.
- La seguridad sigue siendo la de un entorno local: sin HTTPS y con un solo equipo. Publicarlo en internet requiere otra revisión.

## Para decidir

1. ¿PostgreSQL (recomendado) o MySQL?
2. ¿Drizzle (recomendado) o Prisma?
3. ¿Arrancamos por las etapas 0 y 1 (base y sesión real)?

## Implementación de las etapas 0 y 1 (2026-10-25)

### Archivos

| Qué | Dónde |
|---|---|
| Servidor (Fastify) y rutas | `server/app.ts` (`buildApp(db)`, se usa igual en las pruebas) y `server/index.ts` (arranque) |
| Configuración | `server/config.ts`: lee `.env.local`; puerto 3001, solo en `127.0.0.1` |
| Esquema y migraciones | `server/db/schema.ts` y `server/db/migrations/0000_etapa1_usuarios.sql` (`npm run db:generate` crea las siguientes) |
| Seguridad | `server/auth/security.ts`: Argon2id (19 MiB, 2 pasadas), token de 256 bits con SHA-256 en la base, control de `Origin` y límite de 5 intentos → 30 s |
| Usuarios en la base | `server/users/repo.ts`: siempre por `tenant_id`; si la base está vacía, carga los usuarios de ejemplo |
| Scripts | `db:setup` (interactivo), `db:migrate`, `db:import -- <respaldo.json>` |
| Panel | `src/lib/api.ts` (`STORAGE_MODE`, `api()`), `features/usuarios/ApiUsuariosStore.tsx` (mismos contextos que el store local) |

### Rutas de la API

- **Libres:**
  - `GET /api/health`;
  - `GET /api/auth/state` (estado de la sesión y, solo en el primer uso, los propietarios candidatos);
  - `POST /api/auth/setup`, `POST /api/auth/login` y `POST /api/auth/logout`.
- **Con sesión:**
  - `POST /api/auth/password`;
  - `GET /api/users`;
  - `PUT` y `DELETE /api/users/:id`;
  - `POST /api/users/:id/password` (contraseña provisoria; vacía = quitar el acceso);
  - `POST /api/users/demo`;
  - `PUT /api/roles/:role`;
  - `DELETE /api/reviews/:id`.
- **Contraseña provisoria:** con una contraseña provisoria solo se puede usar `/api/auth/*`, para cambiarla.
- **Reglas:** son las mismas del panel (`normalizeUser`, `validateUser`, `deleteProblem`, `passwordProblem`, `rolePermissions`), importadas de `src/features/usuarios`. Además, el servidor controla el permiso `usuarios.gestionar` y los datos propios.

### Decisiones de detalle

- **Modo del panel:** `VITE_STORAGE=api`, que escribe `db:setup`, hace que Usuarios e inicio de sesión usen la API. El resto de los módulos sigue en el navegador hasta su etapa. Sin la variable, todo funciona como antes, con el login local de ADR 0018.
- **Respaldo de datos:** en modo API no exporta ni importa `usuarios`, porque esos datos viven en la base. La carga inicial es `npm run db:import -- archivo.json`.
- **Contraseñas:** no viajan en el respaldo. Si un propietario importado no tiene contraseña en la base, configura el acceso de nuevo.
- **Sesiones:** al cambiar la contraseña se cierran las demás sesiones. Al quitarle el acceso a alguien, sus sesiones dejan de valer.
- **Conexión:** la cadena de conexión y las contraseñas nunca se muestran ni se registran. Los errores 500 no devuelven detalles internos.

### Verificación

- **Pruebas:** `tests/unit/apiAuth.test.ts` levanta la API sobre **PGlite**, un PostgreSQL dentro del proceso, con la misma migración. No necesita la base del equipo y corre en `npm test`. Cubre:
  - primer uso y configuración del acceso;
  - cookie `HttpOnly` y `SameSite=Lax`;
  - mismo mensaje para un mail inexistente y para una contraseña incorrecta;
  - rechazo de otro origen;
  - contraseña provisoria;
  - permisos controlados en el servidor;
  - sesión invalidada al quitar el acceso, y cierre de sesión.
- **Navegador:** el panel en modo API, contra la API sobre PGlite en memoria, recorrió primer ingreso, Modo Contenido, Usuarios (8 usuarios desde la base), cierre de sesión con redirección al login y nuevo inicio de sesión. La cookie no es visible para la página y no quedan credenciales en `localStorage`.
- **Sin probar todavía:** `npm run db:setup` contra el PostgreSQL 18 del equipo. Necesita la contraseña del administrador, que solo escribe el usuario.

### Pendiente

- Pasar a tablas propias los documentos de la etapa 4 cuando se estabilicen.
- `npm audit` marca 6 avisos moderados en herramientas de desarrollo (`esbuild` dentro de `drizzle-kit` y uno de `vitest`). No afectan a la API ni al panel compilado y no se forzó la actualización, que cambiaría versiones mayores.

## Implementación de la etapa 2: categorías, tags y contenidos (2026-10-25)

### Tablas (migración `0001_etapa2_contenidos.sql`)

- **`categories`, `tags`, `notes`:** cada registro guarda el objeto completo del panel en `data` (jsonb), que es la fuente de verdad de su forma. Las columnas repiten lo que hace falta para restricciones y consultas: slug único por medio, estado, fecha, sección y autor.
- **`note_tags`:** guarda el orden de los tags de cada nota.
- **`taxonomy_reviews`:** posibles duplicados para revisar.
- **`module_state`:** marca qué módulos ya se inicializaron. Los de ejemplo se cargan **una sola vez** por medio: si se borran todas las noticias, no vuelven solas.
- **Sin claves foráneas de sección y autor en `notes`:** un borrador puede no tenerlas (vacías). Las referencias las controla la API.

### Sincronización con control de versión (`src/lib/sync.ts`)

- **Panel:** los stores no cambiaron y siguen guardando la lista completa. El repositorio de la API (`taxonomy/apiStorage.ts`, `contenidos/apiStorage.ts`) compara con lo último que confirmó el servidor y manda solo lo nuevo, lo cambiado y lo borrado, cada uno con la versión que se editó.
- **Servidor:**
  - Cada escritura va en una transacción con un bloqueo por medio y módulo (`pg_advisory_xact_lock`).
  - Si un registro cambió desde esa versión, responde **409** y no guarda nada de ese pedido. El panel avisa: «Otra persona cambió… Recargá la página».

### Reglas en el servidor (`server/content/rules.ts`, `routes.ts`)

- **Notas:**
  - Forma, slug válido y único, y que existan la sección, los tags y quien firma.
  - Permisos con las mismas funciones del panel (`editNoteProblem` sobre la versión anterior y la nueva, `canDeleteNote`).
  - Dos excepciones de mantenimiento, que el panel hace en bloque: quien gestiona categorías puede cambiar solo sección y tags (al eliminar una categoría), y quien gestiona usuarios puede cambiar solo la firma (al eliminar a alguien).
  - La validación editorial completa (bajada obligatoria, fechas de programación…) sigue en el formulario. Aplicarla en bloque rechazaría notas programadas cuya fecha ya pasó.
- **Categorías y tags:**
  - Requieren `taxonomia.gestionar`.
  - Se validan con `validateCategory` y `validateTag` sobre el conjunto combinado: nombre y slug únicos, padre existente, sin ciclos, límite de niveles.
  - No se puede eliminar una categoría o un tag que todavía usen noticias. El panel las reasigna antes.
- **Restaurar las noticias de ejemplo:** requiere eliminar y editar notas. También agrega las categorías, tags y autores de ejemplo que falten.
- **Imágenes antiguas:** el cuerpo de `PATCH /api/notes` admite hasta 25 MB, porque algunas notas viejas tienen imágenes guardadas dentro (data URI).

### Panel en modo API

- **Antes de iniciar sesión:** Categorías y Contenidos se cargan al abrir el panel. Sin sesión cargan vacíos (401). Al iniciar sesión, la página se recarga en la ruta de destino para leerlos con la sesión. Al cerrar sesión también se recarga, así no queda contenido en memoria.
- **Datos de ejemplo:** `ensureDemo` de la taxonomía no hace nada en modo API, porque los carga el servidor.
- **Respaldo de datos:** muestra e importa solo lo que sigue en el navegador. *Exportar datos* incluye la copia que quedó en el navegador de usuarios, categorías, tags y noticias, para pasarla con `npm run db:import`.
- **Importar:** `db:import` carga usuarios, categorías, tags y noticias. Reemplaza lo que haya en la base de esos módulos y valida todo antes de escribir: esquema de noticias 3 y slugs sin repetir.
- **Pruebas:** usan siempre el modo navegador (`test.env.VITE_STORAGE = 'local'` en `vite.config.ts`), sin depender de `.env.local`.

### Verificación de la etapa 2

- **Pruebas:** `tests/unit/apiContent.test.ts` (PGlite). Cubre:
  - diferencias de la sincronización;
  - carga de los de ejemplo una sola vez y restaurar;
  - conflicto 409 sin pisar el cambio ajeno;
  - slug único y referencias;
  - permisos del redactor: sección asignada, sin publicar, nada ajeno, sin eliminar;
  - categorías: permiso, slug único y bloqueo con noticias, que se levanta después de reasignarlas.
- **Navegador**, con una API temporal sobre PGlite:
  - primer ingreso con recarga en `/contenidos` y las noticias leídas de la base;
  - edición desde el editor guardada en la base (versión 2);
  - cambio simultáneo de “otra persona” → aviso de conflicto, sin pisar.
- **En la base del equipo:** se aplicó la migración `0001` con `npm run db:migrate`. La API real responde `/api/health` y las rutas nuevas piden sesión.

## Implementación de la etapa 3: archivos (2026-10-25)

### Dónde queda cada cosa

- **Contenido:** en disco, en `storage/media/<medio>/<id>` (configurable con `MEDIA_DIR`; la carpeta `/storage/` está en `.gitignore`). Se escribe a un archivo temporal y se renombra, así nunca queda un archivo a medias.
- **Base (migración `0002_etapa3_archivos.sql`):**
  - `media_files`: lo que el servidor verificó del archivo (formato, tipo, peso y huella SHA-256). Es inmutable.
  - `media`: los datos de la biblioteca, con el objeto del panel en `data` y versión. Al borrarlos se borra también su `media_files`, en cascada, y el contenido en disco.
- **Ejemplos:** las ilustraciones de ejemplo se cargan una vez por medio (`module_state`).

### Flujo

1. **Subir:** `PUT /api/media/:id/file`, binario (`application/octet-stream`), con permiso `archivos.subir`. El servidor:
   - **vuelve a leer la firma** del contenido (no confía en el tipo ni en el nombre que manda el navegador);
   - controla el peso (10 MB por imagen, 40 MB por video);
   - en los SVG, rechaza scripts, eventos, `foreignObject`, animaciones, entidades o DOCTYPE y recursos externos. Es una revisión sin DOM y conservadora; admite, como el panel, imágenes raster incrustadas.
   - **No se puede reemplazar el contenido** de un archivo que ya tiene datos.
2. **Datos:** `PATCH /api/media` con la misma sincronización por diferencias y versión que la etapa 2.
   - **Archivo nuevo:** requiere que el contenido ya esté verificado y que coincida el formato. El peso, el tipo y la huella se toman del servidor, no del navegador.
   - **Archivo existente:** con `archivos.gestionar` solo se cambian nombre, texto alternativo, crédito y etiquetas. Lo que describe al archivo (dimensiones, formato, peso…) no se toca.
   - **Eliminar:** con `archivos.gestionar`; borra también el contenido.
   - **Límite:** 500 archivos por biblioteca.
3. **Mostrar:** `GET /api/media/:id/file`, solo con sesión. Va con el tipo verificado, `Content-Security-Policy: …; sandbox` (un SVG no ejecuta nada aunque se abra directamente), `nosniff`, `Cross-Origin-Resource-Policy: same-origin` y `Cache-Control: private, max-age=31536000, immutable`, porque el contenido de un id no cambia.
4. **Subida a medias:** si el contenido llegó pero los datos no se guardaron, el panel lo borra con `DELETE /api/media/:id/file`. Solo se permite mientras no tenga datos.

### Panel

- **Repositorio:** `archivos/apiStorage.ts`, con la misma interfaz que el del navegador.
- **URLs:** `lib/mediaUrl.ts`, en modo API, resuelve `media:<id>` a `/api/media/<id>/file` (con una consulta `HEAD` para marcar los que faltan). Sin la API, sigue usando IndexedDB.
- **Archivos que quedaron en el navegador:** como el respaldo no incluye los binarios, en modo API *Archivos* detecta los archivos subidos antes que quedaron solo en IndexedDB y ofrece **«Copiar a la base»**. Los sube con el **mismo id**, así las notas, portadas y banners que los usan siguen andando, y la API los verifica igual que una subida nueva. Los de ejemplo no se copian, porque la base ya tiene los suyos.
- **Respaldo de datos:** suma `archivos` a los módulos que viven en la base.

### Verificación de la etapa 3

- **Pruebas:** `tests/unit/apiMedia.test.ts`, con PGlite y una carpeta temporal. Cubre:
  - firma frente a lo declarado;
  - SVG aceptados y rechazados, incluidos `svg:script`, `animateMotion`, eventos, recursos externos y DOCTYPE;
  - ejemplos servidos con `sandbox`;
  - peso y huella tomados del servidor;
  - datos sin contenido o con otro formato;
  - campos fijos que no se pueden cambiar y conflicto de versión;
  - permisos;
  - borrar también el contenido.
- **Navegador**, con una API temporal y un archivo «viejo» sembrado en IndexedDB:
  - miniaturas servidas por la API;
  - «Copiar a la base» con el mismo id y los datos conservados;
  - subida desde la pantalla (PNG de 40×30 verificado).
- **En la base del equipo:** se aplicó la migración `0002`.
- **Límite conocido:** la API no atiende pedidos por rangos (`Range`). Los clips cortos se reproducen completos en Chrome y Edge; Safari puede necesitarlos si alguna vez se usa.

## Implementación de la etapa 4: Portada, plantillas, módulos, menús, banners y General (2026-10-25)

### Documentos (migración `0003_etapa4_documentos.sql`)

- **Tabla `documents`:** un registro por medio y módulo (`portada`, `noteTemplates`, `modulos`, `menus`, `banners`, `general`) con el `data` y el `savedAt` del mismo sobre que usaba el navegador, más `version` y `updated_by`.
- **Sin tablas propias por ahora:** estos módulos todavía cambian seguido. Pasan a tablas propias cuando se estabilicen. **Actualización (ADR 0028):** plantillas, módulos, menús y banners ya pasaron a tablas propias, ítem por ítem, y también Portada; General sigue como documento.

### En el panel: `lib/localStore` sigue siendo la única puerta

- **Arranque:** en modo API, `main.tsx` llama a `startRemoteDocuments()` antes de dibujar y trae los seis documentos de `GET /api/documents`.
- **Lectura:** `localStore` atiende esas claves desde memoria, así que los seis repositorios, con sus normalizaciones y migraciones de esquema, **no cambiaron**.
- **Escritura:** `writeStored` y `removeStored` de esas claves se mandan a la API **en orden y con la versión confirmada** (`PUT` / `DELETE /api/documents/:module`). Cada repositorio espera el resultado con `await remoteSaved(clave)`. Si la API lo rechaza (conflicto o permiso), la clave vuelve a lo último confirmado y el store muestra el error.
- **Sin sesión:** se lee vacío (se ven los de ejemplo en la pantalla de inicio de sesión) y no se escribe nada. Al entrar, la página se recarga.
- **Navegador:** las copias de respaldo y las preferencias de la interfaz siguen en el navegador.
- **Migraciones de arranque:** en modo API, las del navegador (taxonomía, autores, widgets) no corren. Lo que se importa con `db:import` ya viene convertido, porque se exporta desde el panel actual.
- **Mensajes:** dicen dónde se guarda según el modo (`SAVED_IN`: «en la base» o «en este navegador»).

### Reglas en el servidor (`server/documents/rules.ts`, puras)

- **Permisos por documento:**
  - Portada: `portada.editar` o `portada.estructura`, porque los dos modos editan el mismo documento.
  - Diseño de notas y secciones: `disenos.gestionar`.
  - Menús: `menus.gestionar`.
  - General: `general.gestionar`.
  - Banners: `banners.gestionar`.
- **Código en Banners:** cambiar o agregar código publicitario exige además `banners.codigo`.
- **Módulos:**
  - si solo cambian las colocaciones, que el panel sincroniza solo al editar Portada o una plantilla, alcanza con tener sesión;
  - cambiar las definiciones exige `modulos.gestionar`;
  - cambiar el HTML exige `modulos.codigo`, con la misma `htmlSignature` del panel.
- **Versión de esquema:** no se acepta un documento de una versión más nueva que la del panel (se usan las mismas constantes).
- **Volver a los de ejemplo:** se borra el documento, con el mismo permiso que guardarlo.
- **Tamaño:** el cuerpo admite hasta 25 MB, porque puede haber imágenes viejas guardadas dentro.

### Pasar los datos que quedaron en el navegador

- **Exportar:** en modo API, *Respaldo de datos* › *Exportar datos* toma la **copia del navegador** de todos los módulos (`peekBrowserStored`), no la de la base, para cargarla con `npm run db:import -- archivo.json`.
- **Importar:** `db:import` también carga los seis documentos (rechaza esquemas más nuevos). Si ya había un documento, sube su versión: un panel abierto con la anterior recibe un aviso de conflicto en lugar de pisarlo.
- **Archivos:** se siguen copiando desde *Archivos* (etapa 3).

### Verificación de la etapa 4

- **Pruebas:** `tests/unit/apiDocuments.test.ts`. Cubre:
  - permisos por documento;
  - colocaciones de módulos con sesión, definiciones con permiso, HTML con `modulos.codigo`;
  - código de banners nuevo o cambiado con `banners.codigo`;
  - la capa de `localStore` con una API simulada (orden, versión, vuelta atrás si se rechaza, sin escrituras sin sesión);
  - la API real sobre PGlite (versión, conflicto 409, volver a los de ejemplo, módulo desconocido, permisos del redactor).
- **Navegador**, con una API temporal:
  - Modo Contenido abre con la Portada de ejemplo, sin errores y sin escribir en `localStorage`;
  - un menú nuevo se guarda en la base y sigue ahí después de recargar;
  - un guardado simultáneo de “otra persona” muestra el aviso de conflicto sin pisar su cambio.
- **En la base del equipo:** se aplicó la migración `0003`.

