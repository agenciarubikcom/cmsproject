# ADR 0013: catálogo de Google Fonts sin descargar todas las fuentes

- Estado: aceptada
- Fecha: 2026-10-13
- Relacionadas: ADR 0006 (configuración global del sitio), ADR 0011 (persistencia)

## Contexto

En General › Tipografías se podían declarar fuentes externas a mano: familia y URL de la hoja de estilos. El pedido es elegir del listado completo de Google Fonts, pero cargando solo las fuentes seleccionadas.

Hay dos caminos para tener el listado:
- **La API oficial de Google Fonts:** necesita una clave. Una clave no puede ir en el navegador ni en el repositorio, y no hay backend.
- **Un catálogo incluido en el proyecto:** es la opción elegida.

## Decisión

### 1. Catálogo incluido, solo con nombres

- **Qué contiene:** `src/features/general/googleFonts/catalog.json` tiene familia, categoría, pesos y si hay itálicas. Incluye 1891 familias con alfabeto latino, en 55 KB (13 KB comprimido). No incluye ningún archivo de fuente.
- **De dónde sale:** del paquete npm `google-font-metadata` (MIT), que publica la respuesta de la API de Google Fonts.
- **Cómo se genera:** `scripts/google-fonts-catalog.mjs`. El script documenta cómo regenerarlo, y el paquete no queda como dependencia.
- **Cuándo se carga:** con `import()` dinámico, en un archivo aparte. Se pide solo cuando se abre el selector o cuando hay fuentes de Google declaradas (para saber qué pesos tienen).

### 2. Qué se descarga de Google

| Situación | Qué se pide a fonts.googleapis.com |
|---|---|
| Ver la lista | Nada |
| Elegir una familia en el selector | Una hoja de muestra con los pesos marcados y el parámetro `text`, que trae solo las letras del texto de muestra (pocos KB). Mirar otra reemplaza la hoja; cerrar el selector la quita. |
| Fuente agregada sin uso, o desactivada | Nada (se usa el respaldo) |
| Fuente activa y asignada a un uso | Su hoja, solo con los pesos elegidos (y las itálicas, si se marcaron) |

El panel carga las fuentes de la configuración guardada. Además, General carga las del borrador, para que la previsualización las muestre antes de guardar.

### 3. Datos y seguridad

- **Campos nuevos de `ExternalFont`:** `provider` (`'manual' | 'google'`), `weights` e `italic`. Son opcionales y se normalizan al leer, así que no hay cambio de esquema.
- **La URL de una fuente de Google se arma siempre desde la familia y los pesos** (`googleFontsUrl`), también al leer lo guardado. Si la URL guardada fue alterada, se ignora. Los nombres aceptados son solo letras, números y espacios, y los pesos van de 100 a 900.
- **Solo hojas de estilo https.** Nunca se cargan scripts.
- **Las fuentes declaradas a mano siguen igual,** con su URL validada.
- **Sin conexión,** la muestra lo avisa y el sitio usa la familia de respaldo, que se propone según la categoría.

### 4. Privacidad

Ver una muestra o usar una fuente de Google conecta el navegador con los servidores de Google, que reciben la IP. El selector lo dice.

Para el sitio público conviene servir las fuentes desde el propio dominio (*self-hosting*). Queda pendiente para cuando haya backend o almacenamiento de archivos.

## Consecuencias

- Se puede elegir cualquier familia de Google sin escribir URLs, y la página carga solo lo necesario.
- El catálogo es una foto: las familias nuevas de Google aparecen al regenerarlo. La versión y la fecha se muestran en el selector.
- Sigue el tope de 6 fuentes externas.
