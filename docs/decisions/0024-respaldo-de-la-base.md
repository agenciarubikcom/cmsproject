# ADR 0024: respaldo y restauración de la base local y los archivos

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-25
- **Relacionadas:** ADR 0023 (backend local con PostgreSQL), 0011 (respaldo de datos del navegador).

## Contexto

Con la API local (ADR 0023), todo el contenido del medio vive en PostgreSQL, y las imágenes y videos, en `storage/media/`. Faltaba una copia: si se dañaban la base o el disco, no había cómo volver atrás. El ADR 0023 lo preveía (`db:backup`). El usuario eligió hacerlo («vamos con 2 y 3»).

## Decisión

### `npm run db:backup`

- **Qué guarda:** una carpeta por copia, `backups/AAAA-MM-DD_HHMMSS/` (o `BACKUP_DIR`), con:
  - `db.dump`: la base completa, con `pg_dump --format=custom --no-owner --no-privileges`;
  - `media/`: copia de `storage/media/`;
  - `manifest.json`: formato y versión, fecha, base, migraciones aplicadas, peso y **huella SHA-256 del volcado**, cantidad y peso de los archivos, y motivo (`manual` o `antes-de-restaurar`).
- **Copias a medias:** si algo falla, se borran, porque no sirven y confunden.
- **Sin borrado automático:** las copias no se borran solas; quien usa el CMS decide cuáles conservar.

### `npm run db:restore -- "<carpeta>" [--prueba]`

- **Comprobación previa:** que el manifiesto sea de este CMS, que el volcado esté **íntegro** (misma huella) y que la copia no sea de una versión más nueva del código (más migraciones que las que conoce).
- **`--prueba`:** restaura en la base de pruebas (`TEST_DATABASE_URL`) y en una carpeta temporal. Sirve para comprobar una copia **sin tocar los datos reales**.
- **Restauración real:**
  1. se niega si la API está corriendo;
  2. pide escribir «restaurar» (sin entrada, cuenta como «no»);
  3. hace antes una **copia de seguridad automática** de lo actual;
  4. vacía las tablas del CMS y el registro de migraciones;
  5. carga la copia con `pg_restore --single-transaction --exit-on-error`;
  6. **aplica las migraciones que falten**, así que una copia de una versión anterior queda al día;
  7. reemplaza `storage/media/`.
- **Si la carga falla:** vuelve a la copia de seguridad y lo dice.

### Seguridad

- **Contraseña:** va a `pg_dump` y `pg_restore` **solo por la variable de entorno `PGPASSWORD`**. Nunca va en los argumentos, que se ven en la lista de procesos, ni se muestra.
- **Herramientas:** se buscan en `PG_BIN`, en la instalación estándar de Windows (`C:\Program Files\PostgreSQL\<versión>\bin`, la más nueva) o en el `PATH`.
- **Datos fuera del control de versiones:** `backups/` está en `.gitignore`, porque tiene datos del medio y de los usuarios, incluidos los hashes de las contraseñas.

## Verificación (2026-10-25)

- **Primera copia real** de la base del equipo: 158 KB, 4 migraciones y 10 archivos.
- **Restauración de prueba** de esa copia en `redaccion_cms_test`, dos veces (base vacía y base con tablas): quedaron 8 usuarios, 26 noticias, 5 categorías, 10 archivos y 6 documentos, igual que la base real.
- **Casos borde:**
  - una copia con un byte cambiado se rechaza («su huella no coincide»);
  - con la API corriendo, la restauración real se niega;
  - sin entrada de teclado, cancela sin cambiar nada.
- **Pruebas:** `tests/unit/backup.test.ts`. Cubre que la contraseña no va en los argumentos, los nombres de carpeta y la validación del manifiesto (incluida una ruta de volcado con `..`).
- **No se hizo una restauración real** sobre la base del equipo: reemplazaría sus datos. El camino es el mismo que el de `--prueba`, salvo la base de destino y la carpeta de archivos.

## Consecuencias y pendiente

- **Copias periódicas:** son a mano. Una copia periódica se puede programar con el Programador de tareas de Windows (`npm run db:backup` en `D:\proyecto-cms`).
- **Ubicación:** las copias quedan en el mismo disco. Para protegerse de una falla del disco, hay que llevar alguna a otro lado (otro disco o la nube).
