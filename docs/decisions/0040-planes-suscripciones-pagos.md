# ADR 0040: planes, suscripciones y pagos (etapa 2 de usuarios, paywall y suscripciones)

- **Estado:** aceptada e implementada (etapa 2 cerrada). Etapas 3 y 4 pendientes.
- **Fecha:** 2026-10-31
- **Relacionadas:** ADR 0006 (configuración global del sitio), 0017 (usuarios y perfiles), 0023 (API y PostgreSQL), 0024 (respaldo de la base), 0025 (sitio público), 0026 (sitio con SSR), 0033 (panel en `/cms-edit`), 0039 (cuentas de lector del sitio).
- **Documento de origen:** `especificacion-usuarios-paywall-suscripciones.md` (§5 a §7, §9, §10 y §14).

## Contexto

La etapa 1 (ADR 0039) dejó las cuentas de lector listas: alta, verificación, ingreso, recuperación y sesión propia. Faltaba todo lo comercial: planes, suscripciones, pagos y el área del suscriptor.

La especificación vuelve a suponer Astro con `localStorage`; el proyecto real es **React Router 7 con SSR + Fastify 5 + Drizzle + PostgreSQL**, multiempresa por `tenant_id`. Lo que ya existía y se reutiliza:

- **autenticación de lector** (`server/lectores/*`) con cookie `reader_session` separada de la del panel;
- **permisos del CMS** (`features/usuarios`, `can(access, '...')`) para proteger la administración;
- el patrón de **integración opcional detrás de una interfaz** ya usado con el correo (`Mailer` / `DevMailbox`);
- migraciones **versionadas** con `drizzle-kit` (0011 es la de esta etapa).

Su §18 prohíbe migrar tecnologías o asumir que PayPal está habilitado para cobros, y pide no inventar credenciales ni nombres de eventos. Sus §7.6 y §13 piden no dar por hecho nada comercial y dejar los secretos solo en el servidor.

Decisiones tomadas con el usuario antes de escribir código:

1. **Simulador local:** un proveedor simulado que crea la suscripción, muestra una pantalla local de aprobación **y dispara eventos con la MISMA forma que PayPal**. El `PayPalProvider` real queda escrito y se activa solo cuando hay credenciales.
2. **Módulo «Suscripciones» propio** en el panel (Planes / Suscripciones / Eventos y pagos), con entrada en el menú y permiso `suscripciones.gestionar`.
3. **Página pública `/suscripcion`** con el catálogo y **«Mi suscripción» dentro de `/cuenta`** (el área personal de la etapa 1).

## Decisión

### Reglas puras compartidas (`src/features/suscripciones/model.ts`)

Sin React ni base de datos, para que las usen la API, el panel y el sitio: precios en la **unidad mínima de la moneda** (centavos), nunca decimales de punto flotante; `periodEnd` para calcular el fin de período (con el ajuste de fin de mes, como el proveedor); `accessUntil` y `subscriptionGrantsAccess` para decidir el acceso; `formatPrice` / `billingLabel`; las etiquetas de estado (`SUBSCRIPTION_STATUS_LABEL`, `TRANSACTION_STATUS_LABEL`); `normalizePlanInput` / `validatePlan`; y el tipo `PublicPlan` (lo que el sitio ve de un plan, sin nada interno del proveedor).

### Modelo de datos (migración `0011_etapa6_suscripciones`)

Tablas con `tenant_id` y clave primaria compuesta, siguiendo el resto del proyecto:

- **`subscription_plans`**: datos comerciales (nombre, dirección, descripción, precio, moneda, frecuencia, beneficios, `provider_plan_id`, activo, orden).
- **`subscriptions`**: el ciclo de vida (lector, plan, proveedor, `provider_subscription_id`, estado, período vigente, `cancel_at_period_end`, `cancelled_at`). Estados: `pending`, `active`, `past_due`, `suspended`, `cancelled`, `expired` (§5).
- **`payment_transactions`**: cada movimiento, para auditoría y conciliación. Índice **único** `(tenant_id, provider, provider_event_id)`.
- **`webhook_events`**: cada notificación recibida, con su estado de procesamiento y el cuerpo mínimo guardado. Índice **único** `(tenant_id, provider, provider_event_id)`.

**No se guardan datos de tarjetas ni información financiera sensible**: eso lo maneja PayPal (§5 y §9).

### Adaptador de pagos (§7.1 y §7.2)

- **`server/pagos/provider.ts`**: el contrato `PaymentProvider` (`createSubscription`, `getSubscription`, `cancelSubscription`, `verifyWebhook`, `processWebhookEvent`, más `id`/`label`/`configured`). Es lo único que el resto del sistema conoce.
- **`server/pagos/paypal.ts`** (`PayPalProvider`): integración con la API de Suscripciones v1. Token de aplicación pedido una vez y reutilizado; `createSubscription` usa `plan_id` + `custom_id` (nuestra referencia) y saca la dirección de aprobación del enlace `rel: 'approve'`; `verifyWebhook` usa el mecanismo oficial `POST /v1/notifications/verify-webhook-signature` con `paypal-auth-algo`, `paypal-cert-url`, `paypal-transmission-id`, `paypal-transmission-sig`, `paypal-transmission-time` y `webhook_id`.
- **`server/pagos/simulado.ts`** (`SimulatedProvider`): recorre el ciclo sin credenciales. Su dirección de aprobación es del propio sitio (`/cuenta/pago?ref=...`); `approve` emite `BILLING.SUBSCRIPTION.ACTIVATED` + `PAYMENT.SALE.COMPLETED`, `decline` emite `BILLING.SUBSCRIPTION.PAYMENT.FAILED` y `cancel` emite `BILLING.SUBSCRIPTION.CANCELLED`.
- **`server/pagos/events.ts`**: traducción de los eventos oficiales a estados internos (`EVENT_STATUS`) y `eventIdentity` para la idempotencia. Los nombres de evento son los oficiales; no se inventan (§7.4).
- **`server/pagos/index.ts`**: `createPaymentProvider()` devuelve PayPal si hay `PAYPAL_CLIENT_ID` y `PAYPAL_CLIENT_SECRET`; si no, el simulado. **Nunca corre el simulado con credenciales reales.**

### Ciclo de vida (`server/suscripciones/service.ts`)

Es el único lugar donde cambia una suscripción:

- **Abrir** (`startSubscription`, §7.3): primero se registra local en `pending`, después se crea en el proveedor y se guarda su identificador. La **vuelta del navegador no activa nada**: el acceso se concede cuando llega y se verifica el webhook. No se abre otra si ya hay una en curso.
- **Cancelar** (`cancelMySubscription`, §7.5): avisa al proveedor y deja la suscripción `cancelled` con `cancel_at_period_end`: el acceso se conserva hasta el fin del período ya abonado.
- **Aplicar eventos** (`ingestEvent` / `applyEvent`, §7.4): idempotente en **dos barreras** (el evento no vuelve a entrar por el índice único de `webhook_events`, y el movimiento no se duplica por el índice único de `payment_transactions`). Un evento atrasado no resucita una suscripción cerrada. Un cobro exitoso renueva el período.
- **Webhook** (`handleWebhook`): exige firma válida (si no, 401), registra el evento y aplica el cambio. **Reprocesar** (`retryWebhook`) vuelve a aplicar el mismo cuerpo guardado de un evento fallido.
- `readerHasAccess` es la función que usará el paywall (etapa 3): mira el **estado local**, nunca al proveedor (§14).

### API (§11)

Tres públicos, con controles distintos (`server/suscripciones/routes.ts`):

- **`GET /api/public/plans`**: catálogo, sin sesión, solo planes activos y sin datos del proveedor.
- **`/api/readers/subscription`** (`GET`, `POST`), **`/api/readers/subscription/cancel`** (`POST`) y **`/api/readers/payments`** (`GET`): la cuenta del lector, con su cookie.
- **`POST /api/readers/subscription/simulado`**: existe **solo** cuando corre el simulador; resuelve la propia suscripción y hace entrar los eventos por el **mismo camino** que un webhook real.
- **`/api/subscriptions/*`** (panel): planes, suscripciones, pagos y webhooks, con el permiso `suscripciones.gestionar`. Un plan con historial no se borra: se desactiva (§10).
- **`POST /api/webhooks/paypal`**: lo llama el proveedor, no el navegador. En un alcance encapsulado con `addContentTypeParser('application/json', { parseAs: 'string' })` para leer el **cuerpo crudo** y poder verificar la firma.

### Panel: módulo «Suscripciones» (§10)

Entrada en `src/config/navigation.ts` y ruta en `src/app/routes.tsx` con `RequireAccess any={['suscripciones.gestionar']}`. Tres pestañas (`PlanesTab`, `SuscripcionesTab`, `EventosTab`): administrar planes (crear, editar, desactivar), ver lectores suscriptos con su plan y período, y revisar movimientos y webhooks con la opción de reintentar los fallidos.

### Sitio (§6 y §9)

- **`/suscripcion`** (`src/site/routes/suscripcion.tsx` + `src/site/suscripcionViews.tsx`): catálogo público, **indexable**. El botón de contratar habla con la API por el mismo origen; si no hay sesión, manda al ingreso. Si el pago no se completó, avisa.
- **`/cuenta/suscripcion`**: «Mi suscripción» dentro del área personal, con plan, precio, estado, período, historial de pagos y la baja con confirmación. Sin indexar y con `Cache-Control: no-store`.
- **`/cuenta/pago`**: pantalla local de aprobación del pago simulado (solo con el simulador activo), con aprobar/rechazar.
- Las tres rutas se registran **antes** de las direcciones con parámetros. Se reservaron los slugs `suscripcion` y `cuenta` (`RESERVED_CATEGORY_SLUGS`) para que una categoría no las pise.

### Proxy del sitio compilado

El servidor del sitio (`server/site.ts`) suma el webhook: `POST /api/webhooks/paypal` se reenvía a la API con el **cuerpo crudo** y las **seis cabeceras de firma**, sin reenviar cookies. La dirección pública del webhook es la del sitio, así que el aviso del proveedor tiene que pasar por acá.

### Configuración (§15)

`APP_NAME`, `PAYPAL_ENVIRONMENT`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID` y `SUBSCRIPTION_GRACE_DAYS`, documentadas en `.env.example`. Ningún secreto real. **Sin `PAYPAL_CLIENT_ID` y `PAYPAL_CLIENT_SECRET` corre el pago simulado.**

## Verificación

- **`tests/unit/apiSuscripciones.test.ts` (10 pruebas, todas en verde):** el catálogo público muestra solo los planes activos y sin datos internos; los planes se administran solo con permiso y se validan; contratar abre el pago y deja la suscripción pendiente; **la vuelta del navegador no activa nada: el acceso lo concede el webhook verificado**; con una suscripción en curso no se abre otra; un webhook repetido no se aplica dos veces ni duplica el movimiento; un cobro fallido deja la suscripción con pago pendiente y una gracia acotada; cancelar conserva el acceso hasta el fin del período ya abonado; el evento guardado no lleva datos personales del lector; el webhook rechaza lo que no se puede verificar y lo que no se entiende.
- **`tests/unit/siteSuscripcion.test.tsx` (5 pruebas, todas en verde):** la página de planes muestra precio, frecuencia, beneficios y el botón para contratar; avisa cuando el pago no se completó y cuando todavía no hay planes; «Mi suscripción» arranca esperando al servidor y enlaza a los planes; el pago simulado ofrece aprobar o rechazar, y avisa si falta la referencia; **los planes se indexan; la suscripción del lector y el pago simulado, no**.
- **`npx tsc -b`** (exit 0), **`npm run lint`** (0 advertencias, 0 errores sobre 471 archivos) y **`npm run build`**: sin errores. En la compilación del sitio quedan las tres rutas nuevas (`suscripcion`, `cuenta.suscripcion`, `cuenta.pago`).
- **Suite completa:** 360 pruebas en 41 archivos, todas en verde.
- **Base local:** `npm run db:migrate`, que dejó las 12 migraciones aplicadas.

## Inferido / limitaciones

- **La respuesta de `server/pagos/paypal.ts` NO está verificada contra sandbox** (§7.6): está escrita contra la documentación, pero falta probarla con credenciales reales antes de habilitar ventas. Mientras no haya credenciales, corre el simulador.
- **El simulador vive en la memoria de la API:** se vacía al reiniciarla (como el buzón de desarrollo). Es para desarrollo y pruebas, no para producción.
- **El período de gracia y los límites de intentos son configuración por proceso**, no se comparten entre instancias.
- **No se validó la disponibilidad comercial de PayPal Subscriptions para Uruguay** (§7.6). Si no estuviera disponible, el adaptador se mantiene y se propone otra alternativa sin rehacer el paywall.
- **El paywall todavía no existe** (etapa 3): `readerHasAccess` está escrita y sin usar en la entrega de contenido. **`/api/public/site` sigue entregando el cuerpo completo de todas las notas publicadas**, que es el punto crítico de §8.4.
- **RSS, feeds y sitemaps no conocen el acceso** todavía: la etapa 3 debe hacerlos respetar las mismas reglas (§8.4).

## Pendiente (propuesto)

- **Etapa 3:** paywall por nota (`access_type`), `EntitlementService` y `PaywallService`, autorización al entregar el cuerpo completo (incluida `/api/public/site`), mensajes y CTA para quien no tiene acceso, y política explícita para buscadores (§8 y §12).
- **Etapa 4:** identidades externas (OIDC) con vinculación segura, sobre `reader_external_identities`.
