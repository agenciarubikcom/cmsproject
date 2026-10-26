# ADR 0038: métricas propias sin cookies (visitas y notas)

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-26
- **Relacionadas:** ADR 0023 (API), 0026 (sitio con SSR), 0029 (Cloudflare), 0037 (monitoreo, dirección del lector y permisos).

## Contexto

El usuario pidió «algo de métricas vinculadas a las visitas y a las notas». Eligió **métricas propias, sin cookies** («Propias, sin cookies (Recomendado)») en lugar de un servicio externo: los datos quedan en la base del medio, no hace falta un aviso de cookies y no se manda nada del lector a terceros.

## Decisión

### Qué se cuenta

- **Cada página que se muestra en el sitio:** al entrar y al navegar dentro del sitio. Lo cuenta `src/site/PageViews.tsx` (montado en la raíz del sitio) con `sendBeacon` a `POST /api/public/hit`, sin esperar respuesta.
- **Qué página es:** tipo (`portada`, `pagina`, `seccion`, `nota`, `tag`, `autor`, `buscar`, `otra`) y el id de lo que se vio, deducidos de la dirección con los datos que el sitio ya tiene.
- **De dónde llega:** solo la primera página manda `document.referrer`; las siguientes cuentan como `interno`. La API lo reduce a una categoría (`buscadores`, `redes`, `directo`, `interno`, `otros`): **nunca se guarda la dirección de origen**.
- **Dispositivo:** `celular`, `tablet` o `escritorio`, deducido del navegador. No se guarda el navegador.
- **Lo que no se cuenta:**
  - las vistas previas (`/vista-previa/`);
  - los robots (`isbot`);
  - las precargas del navegador (`Sec-Purpose`, `Purpose: prefetch`);
  - la misma página dos veces seguidas en la misma pestaña (en desarrollo React monta dos veces).
- **Tope:** 120 por dirección y minuto; lo que pasa de ahí se descarta en silencio. Tipos o ids inválidos se guardan como `otra` o sin id.

### Cómo se guarda (migración `0009_metricas`)

- **`page_views`:** sumas por día, tipo, id, origen y dispositivo. No hay una fila por visita.
- **Visitantes únicos por día (`daily_visitors`):**
  - la huella es `sha256(sal del día | dirección | navegador)`, recortada a 32 caracteres, en `visitor_hashes`;
  - la sal es aleatoria, vive solo en la memoria de la API y cambia cada día, así que la huella no sirve para seguir a nadie de un día a otro;
  - las huellas se borran a los 2 días, y las sumas a los 400.
- **El día:** se toma en la zona horaria del medio (General).

### Dónde se ve

- **Pantalla «Métricas»** (`/cms-edit/metricas`):
  - permiso `metricas.ver` (ADR 0037);
  - últimos 7, 30 o 90 días: páginas vistas, visitantes y entradas;
  - gráfico por día, con su tabla accesible;
  - notas y secciones más vistas, de dónde llegan, dispositivos y tipos de página.
- **Contenidos:** la lista de notas muestra las vistas de los últimos 30 días de cada una (`useNoteViews`, `GET /api/metrics/notes`), solo con ese permiso.

### Producción

- **Pedidos:** el servidor del sitio deja pasar `POST /api/public/hit` a la API (`PUBLIC_POSTS`) y reemplaza siempre `X-Forwarded-For` con la dirección real (ADR 0037).
- **Con Cloudflare:** la API ve `CF-Connecting-IP`. La caché de Cloudflare no afecta: el pedido sale del navegador después de mostrar la página.

## Verificación

- **Confirmado (`tests/unit/apiMetrics.test.ts`):**
  - la clasificación de origen, dispositivo y día;
  - las sumas;
  - que no cuenta robots ni precargas;
  - visitantes por huella sin datos legibles;
  - el resumen y las vistas por nota, solo con permiso (401 y 403).
- **Con la base local:**
  - migración con copia previa (`backups/2026-10-26_203045`);
  - entrar a la portada suma una vista `directo` y navegar a una nota suma una `interno`, una sola vez cada una.

## Inferido / limitaciones

- **Reinicios de la API:** la sal cambia, así que una persona que vuelve ese mismo día puede contar como otro visitante.
- **Lectores que bloquean `sendBeacon`** o los pedidos a `/api/public/hit` (algunos bloqueadores) no se cuentan. Las cifras son mínimas, no exactas.
- **Varias personas detrás de la misma dirección** y con el mismo navegador cuentan como un visitante.

## Pendiente (propuesto)

- Tiempo de lectura o profundidad de lectura (no se pidió).
- Exportar las métricas a CSV.
