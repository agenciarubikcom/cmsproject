# ADR 0039: cuentas de lector del sitio (etapa 1 de usuarios, paywall y suscripciones)

- **Estado:** aceptada e implementada (etapa 1 cerrada). Etapas 2 a 4 pendientes.
- **Fecha:** 2026-10-31
- **Relacionadas:** ADR 0017 (usuarios y perfiles), 0018 (inicio de sesión local), 0023 (API y PostgreSQL), 0025 (sitio público), 0026 (sitio con SSR), 0031 (vista previa con enlace), 0033 (panel en `/cms-edit`).
- **Documento de origen:** `especificacion-usuarios-paywall-suscripciones.md`.

## Contexto

El usuario pidió implementar la especificación de usuarios, paywall y suscripciones. Su §18 pide auditar el repositorio antes de tocar nada, describir la arquitectura real y decir qué existe y qué falta.

La especificación supone Astro con datos en `localStorage`; el proyecto real es **React Router 7 con SSR + Fastify 5 + Drizzle + PostgreSQL**, multiempresa por `tenant_id`. Lo que ya existía y se reutiliza:

- contraseñas con **Argon2id** (`server/auth/security.ts`, ADR 0018);
- sesiones administradas por el servidor, con cookie `HttpOnly` + `SameSite=Lax`, en la base solo el **SHA-256** del token;
- control de origen para los cambios y límite de intentos fallidos (`originAllowed`, `LoginLimiter`);
- tokens de un solo uso con vencimiento, ya usados en los enlaces de vista previa (ADR 0031).

Lo que faltaba: cuentas de la audiencia, correo, planes, suscripciones, webhooks, derechos de acceso y paywall.

Decisiones tomadas con el usuario antes de escribir código:

1. **Tabla `readers` separada** de `users` (personal del CMS): dos públicos distintos, con su propia cookie y su propia sesión.
2. **Buzón de desarrollo** para el correo: primero la abstracción de envío, el servidor de correo real después.
3. **Adaptador y planes sin tocar PayPal real**: sin credenciales ni llamadas live/sandbox todavía.

## Decisión

### Audiencia separada del personal (§4.5)

- **Tabla `readers`** (migración `0010_etapa5_lectores`), con `tenant_id`, mail normalizado único por medio, `status` (`pending_verification`, `active`, `suspended`, `deleted`), `email_verified_at`, `marketing_consent` y `password_hash` opcional (para las cuentas que en el futuro se creen solo con SSO).
- **Tablas de apoyo:** `reader_sessions` (id = SHA-256 del token de la cookie, vencimiento absoluto, `last_activity_at`, `revoked_at`), `reader_tokens` (id = SHA-256, `purpose`: `verify_email` o `reset_password`, un solo uso con `used_at` y vencimiento) y `reader_external_identities` (`issuer` + `subject` único por medio, para la etapa 4).
- **Cookie propia** `reader_session`, con `path: '/'`: la del panel (`cms_session`) sigue limitada a `/cms-edit` (ADR 0033). Una suscripción activa **no** da ningún permiso del CMS.
- **Rutas `/api/readers/*`** en lugar de `/api/auth/*` (§11), para no pisar las del panel.

### Alta, verificación e ingreso (§4.1 a §4.3)

- **Alta** (`POST /api/readers/register`): valida con las reglas compartidas (`features/lectores/model.ts`, `validateRegistration`) y guarda la cuenta como `pending_verification`. El mail lleva un enlace de un solo uso (`READER_VERIFY_PATH = /cuenta/verificar`).
- **Verificación** (`POST /api/readers/verify-email`): consume el token, pasa la cuenta a `active` con `email_verified_at` y deja la sesión iniciada. **El estado lo decide el servidor**; el navegador nunca dice que un mail está verificado.
- **Ingreso** (`POST /api/readers/login`): la misma respuesta (401 y el mismo texto) haya o no cuenta, y se verifica contra un hash de relleno cuando el mail no existe: no se puede averiguar quién está registrado. Una cuenta pendiente o suspendida no entra (403).
- **Recuperación** (`POST /api/readers/forgot-password` y `reset-password`): respuesta genérica siempre; al pedir un enlace nuevo, el anterior deja de servir; al cambiar la contraseña se cierran las demás sesiones.
- **Reenvío de la verificación** (`POST /api/readers/resend-verification`): para quien perdió el correo de alta. Solo se manda a una cuenta `pending_verification`, y la respuesta es siempre la misma (`{ ok: true }`) haya o no cuenta y esté o no ya confirmada: tampoco sirve para averiguar quién está registrado. Comparte el limitador con la recuperación (5 pedidos por dirección).
- **Sesión** (`GET /api/readers/me`, `POST /api/readers/logout`): 30 días, identificador renovado en cada ingreso.
- **Límites de intentos:** ingreso por dirección + mail (5 fallidos → 30 segundos de espera); alta, recuperación y reenvío, 5 pedidos por dirección.

### Pantallas de la cuenta en el sitio (§4)

- **Rutas** `/cuenta` (Mi cuenta), `/cuenta/crear` (alta), `/cuenta/entrar` (ingreso), `/cuenta/verificar` y `/cuenta/recuperar` (recuperación), registradas antes de las direcciones con parámetros para que `/cuenta` no se confunda con una página ni una sección (ADR 0025).
- Viven en `src/site/cuentaViews.tsx` y se dibujan con el mismo marco del sitio (`SiteFrame`, `SiteMenuHeader`, `SiteFooter` y los tokens `*-site-*`).
- **Hablan con la API por el mismo origen** (`/api/readers/*`): sin CORS, y la cookie `HttpOnly` la maneja el navegador. El token nunca pasa por JavaScript ni queda en la URL salvo el de los enlaces del correo.
- **El estado lo decide el servidor:** `Mi cuenta` arranca esperando a `GET /api/readers/me` y, si la cuenta no está, manda al ingreso. Ni el alta ni el ingreso dan por hecho nada antes de que responda la API.
- Las cinco rutas van con `Cache-Control: no-store` y `robots: noindex` (hay datos personales y, en los enlaces, tokens de un solo uso).
- El alta, tras confirmar, muestra la pantalla “Revisá tu correo”; el ingreso ofrece el reenvío; el reenvío y la recuperación responden siempre igual, sin decir si el mail tiene cuenta.

### Proxy del sitio compilado

El servidor del sitio (`server/site.ts`) reenviaba a la API solo `/api/public/*`. Se agregó el prefijo `/api/readers/`, con el criterio de “lo mínimo necesario”: `GET`/`HEAD` siempre, `POST` solo para los públicos y para la cuenta, y la cookie se reenvía **solo** en los pedidos de la cuenta (la API pública sigue sin cookies).

### Correo (§15)

- Interfaz `Mailer` en `server/mail/mailer.ts`, con un solo transporte: `DevMailbox`, que guarda los mensajes en memoria y los deja ver en `GET /api/dev/mailbox`. Los textos (`messages.ts`) salen del servidor, con el enlace armado con `SITE_URL`.
- **No hay servidor de correo todavía** (decisión del usuario): el transporte real se agrega detrás de la misma interfaz, sin tocar las rutas.

### Configuración (§15)

`SITE_URL`, `MAIL_FROM`, `READER_COOKIE`, `READER_SESSION_HOURS`, `READER_VERIFY_HOURS` y `READER_RESET_HOURS`, documentadas en `.env.example`. Ningún secreto real.

## Verificación

- **`tests/unit/apiLectores.test.ts` (12 pruebas, todas en verde):** alta y verificación; el pendiente no entra; no se repite el mail escrito de cualquier forma; contraseña con reglas y aceptación de términos y privacidad; la contraseña se guarda solo como hash Argon2id; el enlace se usa una sola vez y el vencido no sirve; el ingreso no revela si el mail tiene cuenta; ingreso y cierre de sesión; recuperación con cierre de las sesiones anteriores; el suspendido no entra ni sigue con su sesión; solo se aceptan cambios desde el sitio; límite de intentos por dirección; reenvío del enlace de confirmación sin decir si el mail tiene cuenta. La cookie se comprueba `HttpOnly`, `SameSite=Lax` y `path: '/'`.
- **`tests/unit/siteCuenta.test.tsx` (5 pruebas, todas en verde):** el alta pide nombre, mail, contraseña y las dos aceptaciones; el ingreso ofrece el reenvío y el enlace a la recuperación; la recuperación pide el mail y, con el enlace del correo, la contraseña nueva; `Mi cuenta` arranca esperando al servidor sin adelantar ningún dato personal; las pantallas no se indexan (`robots: noindex`).
- **`npm run lint`** (447 archivos) y **`npm run build`**: sin errores. En la compilación del sitio quedan las cinco rutas (`cuenta`, `cuenta.crear`, `cuenta.entrar`, `cuenta.verificar`, `cuenta.recuperar`) y `cuentaViews`.
- **Suite completa:** 350 pruebas en 40 archivos, todas en verde.
- **Base local:** copia previa (`backups/2026-10-31_202400`) y `npm run db:migrate`, que dejó las 11 migraciones aplicadas.

## Inferido / limitaciones

- **El buzón vive en la memoria de la API:** se vacía al reiniciarla y no sirve para producción; es para desarrollo y pruebas.
- **Los límites de intentos también son en memoria** (por proceso): se reinician con la API y no se comparten entre instancias.
- **`reader_external_identities` está creada y sin uso**: es la base de la etapa 4 (SSO).
- **`marketing_consent` se guarda y no se usa todavía.**
- **`/api/public/site` sigue entregando el cuerpo completo de todas las notas publicadas**: es el punto crítico del paywall (§8.4) y hay que resolverlo al hacer la etapa 3.
- **Los planes, las suscripciones y el paywall todavía no existen**: hoy una cuenta de lector sirve para entrar y administrar sus datos, nada más.

## Pendiente (propuesto)

- **Etapa 2:** planes y suscripciones con `PaymentProvider` y `PayPalProvider` (adaptador, sin credenciales reales) y `WebhookService` con idempotencia.
- **Etapa 3:** paywall por nota, `EntitlementService`, autorización al entregar el cuerpo completo y política explícita para buscadores (§12).
- **Etapa 4:** identidades externas (OIDC) y vinculación segura.
