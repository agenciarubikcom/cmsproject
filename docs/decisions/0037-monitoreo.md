# ADR 0037: monitoreo (estado, registro de errores y disco)

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-26
- **Relacionadas:** ADR 0023 (API), 0024 (copias), 0026 y 0033 (sitio y panel), 0029 (Cloudflare).

## Contexto

El usuario pidió monitoreo: aviso si el sitio se cae, registro de errores y control del espacio en disco. Para los avisos eligió un **monitor externo** («Monitor externo (Recomendado)»): es lo único que avisa aunque el servidor entero esté caído.

## Decisión

### Estado para un monitor externo

- **Direcciones:**
  - `GET /healthz` en el sitio: comprueba el sitio, la API y la base;
  - `GET /api/healthz` en la API.
- **Respuesta:** 200 `{status:'ok'}` si todo anda. Si no, **503** con qué falla en pocas palabras: «La base de datos no responde», «El disco está casi lleno» o «La API no responde». Nunca en caché y sin datos internos.
- **Disco:** con menos del 5 % libre, el estado responde 503, así que el mismo monitor avisa.
- **Configuración (propuesta):** crear un monitor HTTP gratuito (UptimeRobot, o Health Checks de Cloudflare) que revise `https://<dominio>/healthz` cada 1–5 minutos y avise por mail o al celular.

### Registro de errores

- **Dónde:** tabla `error_events` (migración `0008_registro_de_errores`), de toda la instalación. Se guardan 30 días.
- **Agrupado:** el mismo error (fuente, mensaje y dirección, sin parámetros) suma veces durante una hora en lugar de repetirse.
- **Qué se registra:**
  - **API:** los errores del servidor (500), con la ruta (`GET /api/notes/:id`, sin los ids) y el detalle técnico.
  - **Navegador (sitio y panel):** los errores no atrapados, con `sendBeacon` a `POST /api/public/client-error`. Como mucho 5 por página y sin repetir; se ignoran los de scripts de otros sitios. La API acepta como mucho 20 por dirección y minuto (429).
  - **Sistema:** cada 10 minutos la API revisa el disco y, con menos del 10 % libre, lo anota.
- **Sin secretos:** `scrub` reemplaza cadenas de conexión y textos largos que parecen tokens. Si la base no responde, registrar no falla.

### Pantalla «Estado del sistema» (panel, `/cms-edit/sistema`)

- **Qué muestra:**
  - la base (si responde, la latencia y el tamaño);
  - el disco (espacio libre);
  - los archivos (cantidad y peso);
  - la última copia de `db:backup` (en aviso si tiene más de 2 días, en error si no hay);
  - el tiempo que lleva funcionando la API;
  - los errores recientes, con su detalle.
- **Vaciar el registro:** se puede, con confirmación.
- **Permisos nuevos** (`PermissionId`, `PERMISSION_GROUPS` y `ROLES`):
  - `sistema.ver`: Propietario y Administrador.
  - `metricas.ver` (para las métricas, ADR 0038): Propietario, Administrador y Editor.
  - **Inferido:** los perfiles ya guardados en la base no reciben los permisos nuevos solos (el Propietario tiene todos, siempre). Se activan en Perfiles.

### Dirección del lector

- **Para qué:** el tope por dirección y las métricas necesitan la dirección real del lector.
- **Servidor del sitio:** la manda a la API en `X-Forwarded-For`, tomada de `CF-Connecting-IP` (Cloudflare) o de la conexión. **Siempre la reemplaza**, también en los pedidos del panel: si se dejara la que manda el navegador, se podría falsificar y saltarse el límite de intentos de inicio de sesión.
- **API:** le cree solo si el pedido viene de la misma máquina (`trustProxy` en `127.0.0.1` y `::1`).
- **Proxy de producción:** el servidor del sitio deja pasar a la API pública solo dos POST, `/api/public/client-error` y `/api/public/hit` (métricas).

## Verificación

- **Confirmado (`tests/unit/apiSystem.test.ts`):**
  - `/api/healthz`;
  - el agrupado y la limpieza de secretos;
  - los errores del navegador (como JSON y como texto) con su tope;
  - el estado detallado y vaciar el registro, solo con permiso;
  - el espacio en disco.
- **Con la base local:** después de migrar (copia previa en `backups/2026-10-26_202245`), `/api/healthz` responde `{"status":"ok"}`.

## Pendiente (propuesto)

- **Los errores del servidor del sitio** (al dibujar una página) quedan en su salida, no en el registro, porque el servidor del sitio no tiene acceso a la base. Suelen venir de la API, que sí los registra.
- **Avisos por mail desde el servidor** (no elegidos ahora).
