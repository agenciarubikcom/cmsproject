# ADR 0011: preparación para la arquitectura multiempresa (fase A)

- Estado: aceptada
- Fecha: 2026-10-12
- Auditoría: `docs/architecture/auditoria-multiempresa.md`

## Contexto

El CMS va a ser un producto por suscripción para varios medios, con API (NestJS), PostgreSQL y Prisma. El pedido es preparar el prototipo para esa migración **sin** implementar backend:
- tipos explícitos;
- ids estables;
- persistencia desacoplada;
- versiones y migraciones seguras;
- relaciones coherentes.

## Decisión

### 1. Una sola capa de almacenamiento local (`lib/localStore.ts`)

- **Sobre:** los cinco repositorios leen y escriben solo a través de esta capa. Cada documento se guarda como `{ tenantId, savedAt, data }`, y `data` lleva su `schemaVersion`.
- **Sin cambios en los componentes:** la interfaz de los repositorios no cambió.
- **Para pasar a la API:** se reemplaza esta capa (o cada repositorio) por un cliente HTTP.

### 2. Medio (tenant) de demostración (`lib/tenant.ts`)

- **Medio en cada documento:** cada documento guardado indica a qué medio pertenece.
- **Datos anteriores:** un sobre sin `tenantId` se asigna al medio actual al leerlo. Es la migración, sin subir versiones de esquema.
- **Datos de otro medio:** un sobre con otro `tenantId` no se usa ni se pisa al cargar, y queda en respaldo.
- **No es seguridad.** localStorage pertenece al navegador, no a un medio. Así lo dicen el código y la pantalla. El aislamiento real lo hará la API, resolviendo el medio desde la sesión y el dominio, nunca desde un valor enviado por el navegador.

### 3. Nada se pierde en silencio

Antes, si un documento no se podía leer (dañado, de una versión más nueva o inválido), el repositorio usaba los datos de ejemplo, y al guardar se perdía lo anterior. Ahora:
- **Copia previa:** antes de usar otros datos, el texto original se copia a `<clave>.respaldo`.
- **Aviso:** el aviso de carga dice dónde está la copia.
- **Lectura sin efectos:** `peekStored` sirve para mostrar estados y exportar sin crear copias.

### 4. Respaldo de datos (`/datos`, Administración)

- **Estado por módulo:** guardado, de ejemplo o ilegible, con su versión de esquema, fecha y tamaño.
- **Exportar:** un JSON con formato `redaccion-cms.export` v1, el medio y los módulos guardados.
- **Importar:**
  - valida el formato, la versión, el medio y los módulos conocidos;
  - copia lo actual a respaldo antes de reemplazarlo, y recarga;
  - el contenido de cada módulo lo valida su repositorio al cargar.
- **Copias de respaldo:**
  - se pueden descargar tal cual y descartar, con confirmación;
  - si el módulo sigue ilegible con ese mismo dato, descartar la copia también borra el dato dañado, y el módulo vuelve a los datos de ejemplo.

### 5. Contratos de dominio (`src/domain/index.ts`)

- **Medio, usuarios y roles:** `Tenant`, `User`, `Membership` y los roles previstos (propietario, administrador, editor, redactor, colaborador y administrador de plataforma, que no tiene membresía).
- **Nombres del dominio:** `Article = Note`, `ArticleTemplate = NoteTemplate`, etc.
- **Qué pertenece a un medio:** la lista de documentos de cada medio y la de catálogos globales.
- **No agrega comportamiento:** los módulos siguen usando sus tipos.

### 6. Lo que NO se hizo (a propósito)

- **Backend:** no hay API, base de datos, autenticación ni facturación.
- **Datos como entidades:** autores, categorías, tags e imágenes siguen siendo textos o data URI. Pasarlos a entidades es la fase B y necesita una migración con revisión de duplicados (ver la auditoría).
- **Claves por medio:** no se separaron las claves de localStorage por medio. Habría obligado a mover datos sin beneficio real, porque el aislamiento no puede venir del navegador.

## Consecuencias

- ✅ **Cambiar el almacenamiento** es reemplazar una capa: los componentes y los stores no se tocan.
- ✅ **Datos dañados o ajenos** quedan disponibles para recuperarlos.
- ✅ **Desarrollo, recuperación y carga inicial en la base** tienen un formato de exportación.
- ⚠️ **Una sola copia de respaldo por módulo:** la siguiente reemplaza a la anterior.
- ⚠️ **Relaciones por nombre:** autor, sección y tags siguen siendo textos hasta la fase B.
