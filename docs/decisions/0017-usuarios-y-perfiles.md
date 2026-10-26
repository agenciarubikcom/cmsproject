# ADR 0017: usuarios, perfiles editables y autores = usuarios (sesión simulada)

- **Estado:** aceptada e implementada. La sesión simulada se reemplazó por un inicio de sesión local en el ADR 0018 (“Ver como” queda como vista previa de permisos).
- **Fecha:** 2026-10-14

## Contexto

Hasta ahora el panel tenía un solo “perfil simulado”, y solo en Banners (`app/permissionsContext.ts`: administrador o editor, para el código publicitario). El autor de una nota era un texto libre: “Lucía Ferraro” y “Lucia Ferraro” eran dos autores distintos, y no había forma de saber quién podía firmar ni qué podía tocar cada persona.

El usuario eligió:

- **Perfiles:** fijos, con permisos editables.
- **Alcance:** en todo el CMS.
- **Secciones:** cada usuario puede quedar limitado a algunas categorías.
- **Autores:** autor = usuario. Los autores de texto se migran, con revisión de posibles duplicados, y Contenidos suma una vista “Mis notas”.

Siguen vigentes las restricciones del proyecto: sin backend, sin base de datos y sin autenticación real. No se guardan contraseñas en el navegador ni se envían invitaciones por mail.

## Decisión

### Qué es y qué no es

- **Es** un modelo de usuarios, perfiles y permisos completo, con las reglas puras listas para reutilizarse en un servidor (`features/usuarios/model.ts` y `access.ts`).
- **No es** seguridad. No hay inicio de sesión: la sesión se **simula** con “Ver como…” en la barra superior, y los permisos solo cambian lo que muestra la interfaz (menú, pantallas, botones y campos). Cualquiera puede elegir a otra persona o editar `localStorage`. **El servidor tiene que repetir cada control** en cada operación. Las pantallas lo dicen.

### Datos (`redaccion-cms.usuarios.v1`, esquema 1)

- **Usuario** (`CmsUser`): id, nombre (el de la firma), mail, perfil, estado (`activo` | `invitado` | `bloqueado`), secciones (`categoryIds`; vacío = todas, cada una incluye sus subcategorías), descripción breve y fechas.
  - **Mail vacío = “solo firma”**: aparece como autor pero no entra al CMS (una agencia, un colaborador externo). No se puede elegir en “Ver como”.
  - Invitado y bloqueado tampoco entran. Las notas de un bloqueado siguen firmadas por él.
- **Perfiles** (`roles`): los cinco previstos en `domain/index.ts` (Propietario, Administrador, Editor, Redactor, Colaborador), con la lista de permisos de cada uno. **Propietario tiene todos, siempre**, y no se puede cambiar.
- **Revisión** (`review`): posibles duplicados creados por la migración.
- Repositorio `features/usuarios/storage.ts` (`usersRepository`), sobre `lib/localStore` como los demás (sobre con medio, copia de lo ilegible, exportación en Respaldo de datos).
- Sin datos guardados se usan los de ejemplo, que no se guardan hasta el primer cambio: Editor Demo (propietario, la sesión por defecto), los cinco autores de las notas de ejemplo con ids fijos (`usr-lucia-ferraro`…), una invitada y una agencia “solo firma”.

### Permisos

| Módulo | Permiso | Qué habilita |
|---|---|---|
| Contenidos | `contenidos.crear` | crear notas y editar las propias |
| | `contenidos.editar` | editar notas de otros y elegir quién firma |
| | `contenidos.publicar` | publicar y programar |
| | `contenidos.eliminar` | eliminar notas |
| Portada | `portada.editar` | Modo Contenido |
| | `portada.estructura` | Modo Template y editor de layout |
| Archivos | `archivos.subir` / `archivos.gestionar` | subir / editar y eliminar |
| Banners | `banners.gestionar` / `banners.codigo` | posiciones / código publicitario |
| Configuración | `disenos.gestionar`, `taxonomia.gestionar`, `general.gestionar`, `datos.gestionar`, `usuarios.gestionar` | cada módulo |

Valores predeterminados:

- **Administrador:** todos los permisos.
- **Editor:** contenidos (todos), armar portadas, archivos, banners sin código y categorías/tags.
- **Redactor:** crear sus notas y subir archivos.
- **Colaborador:** crear sus notas.

Se ajustan en **Perfiles y permisos** (`/perfiles`, una matriz que guarda al marcar) y se restablecen por perfil.

### Reglas (`model.ts`, puras)

- Nombre obligatorio. Mail válido y único (sin distinguir mayúsculas). Para invitar hace falta mail.
- Solo un propietario asigna el perfil Propietario o cambia a un propietario.
- Siempre queda al menos un propietario activo con acceso.
- Nadie se bloquea, se quita el acceso ni se elimina a sí mismo.
- Eliminar a quien firma notas exige elegir a quién pasan (`updateNotes` de Contenidos, antes de borrar). Para que alguien no entre más, se lo bloquea.
- **Unificar** dos usuarios (desde la revisión de duplicados): las notas del que se quita pasan al que queda.

### Qué puede hacer la sesión (`access.ts`)

`accessFor(user, roles, categorías)` da los permisos efectivos (ninguno si no puede entrar) y el alcance por sección. Lo exponen `useAccess()` (`can`, `user`, `scope`, `viewAs`) y estas funciones:

- `editNoteProblem(access, nota)` devuelve el motivo por el que no puede editar la nota, o null:
  - nota ajena sin `contenidos.editar`;
  - sección fuera de su alcance;
  - nota publicada o programada sin `contenidos.publicar`.
- `canPublishNote` y `canDeleteNote`.

Dónde se aplica:

- **Rutas:** `RequireAccess` (ruta contenedora en `app/routes.tsx`). Sin permiso se muestra `NoAccess`, que explica por qué. El inicio (`HomeRedirect`) lleva al primer módulo permitido.
- **Menú:** cada módulo de `config/navigation.ts` declara sus `permissions`; el menú lateral muestra solo los permitidos. Los “pronto” se ven siempre.
- **Portada:** las pestañas Modo Contenido y Modo Template, según el permiso. La vista previa es libre.
- **Contenidos:**
  - En el listado, “Nueva noticia” y “Restaurar ejemplos” dependen del perfil. En las filas aparece “Ver (solo lectura)”, y Duplicar y Eliminar se deshabilitan con el motivo.
  - **Editor de la nota:**
    - Sin permiso, la nota se abre en **solo lectura**: aviso con el motivo, `fieldset disabled`, TipTap no editable y sin Guardar ni Ctrl+S. Los paneles se pueden abrir para leer.
    - Sin permiso para publicar, “Publicada” y “Programada” aparecen deshabilitadas.
    - Sin `contenidos.editar`, firma solo como la sesión.
    - `CategorySelect only` ofrece solo sus secciones, y lo valida también al guardar.
- **Archivos:** subir (página, `MediaPicker`, `ImageField` e `ImageInput`) y editar o eliminar, por separado.
- **Banners:** `can('banners.codigo')` sale de la sesión. Se eliminaron `app/permissionsContext.ts`, `PermissionsProvider` y el selector “Perfil simulado” (`ProfileSelect`).

### Autores = usuarios

- La nota guarda `authorId`. `author` pasa a ser un **nombre derivado**, que se resuelve con Usuarios al leer (`withTaxonomyNames(nota, índice, authorName)` en `ContenidosStore`). `toStoredNote` lo quita al guardar, igual que `section` y `tags`. Cambiar el nombre de un usuario se ve en todas sus notas.
- **Contenidos sube al esquema 3.** Las notas de ejemplo ya vienen con los ids fijos de sus autores.
- **Migración de arranque** (`usuarios/migration.ts`, `runUsersStartupMigration`). Corre en `main.tsx` después de la de Categorías y Tags e:
  - pasa las notas v2 a v3: cada nombre distinto se convierte en un usuario “solo firma” (Colaborador, sin mail). Mismo nombre, sin espacios de más, es el mismo usuario. Los nombres de ejemplo reciben sus ids fijos;
  - anota para revisar los nombres que **parecen** la misma persona (sin acentos ni “(demo)”, o uno contenido en el otro). No se unifican solos;
  - hace una copia previa en Respaldo de datos. Es idempotente y nunca lanza: los errores se avisan.
- **Selecciones guardadas:** los filtros de autor de Portada, de plantillas de notas y de bloques insertados guardaban el nombre. El motor (`selectNotes`) acepta el id **o** el nombre (sin distinguir mayúsculas), así no hace falta migrar esos esquemas. Lo nuevo se guarda por id, y “el autor de la nota” del contexto es su `authorId`. `filterLabeler` muestra un nombre viejo tal cual.
- **Contenidos:**
  - el filtro de autor va por id. `?autor=` con el nombre sigue funcionando;
  - **“Mis notas”** filtra por la sesión;
  - en el editor, “Autor” es un selector de usuarios, que marca a quienes solo firman y a los bloqueados.
- La búsqueda de notas de Portada (`NoteSearch`) también filtra por id.

## Consecuencias

- Cada nota tiene un autor identificable, y un cambio de nombre se ve en todo el sitio.
- Se puede mostrar qué ve cada perfil sin backend.
- **Riesgo conocido:** si se renombra a un usuario, una selección vieja guardada con su nombre deja de coincidir. Se corrige eligiendo el autor de nuevo en esa selección, y queda guardado por id.
- **Pendiente (requiere backend seguro):**
  - inicio de sesión real, contraseñas o SSO, e invitaciones y recuperación por mail;
  - controles de permisos en el servidor;
  - registro de actividad (quién cambió qué);
  - perfiles personalizados (nuevos, no solo editables);
  - permisos por nota (coautores) y flujo de aprobación con avisos.
