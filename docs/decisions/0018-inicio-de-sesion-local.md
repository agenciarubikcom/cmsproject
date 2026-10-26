# ADR 0018: inicio de sesión con contraseñas locales (hash), Mis datos y Cerrar sesión

- **Estado:** aceptada e implementada.
- **Fecha:** 2026-10-14
- **Modifica:** ADR 0017. La sesión deja de ser solo “Ver como”: ahora hay que iniciar sesión.

## Contexto

El usuario pidió dos ítems en el menú del usuario, “Mis datos” y “Cerrar sesión”, y que los usuarios tengan contraseña, con una pantalla de login.

Había un conflicto con dos restricciones vigentes:

- “No guardes claves secretas en localStorage”;
- no agregar backend todavía.

Un login real necesita un servidor que guarde las contraseñas y valide la sesión. Se plantearon tres caminos:

- un login de prototipo con una contraseña de demostración;
- contraseñas propias guardadas como hash en el navegador;
- un backend mínimo.

**El usuario eligió las contraseñas locales con hash**, sabiendo que eso rompe la regla de no guardar contraseñas en el navegador y que no da seguridad real.

## Decisión

### Qué se guarda y dónde

- **Nunca la contraseña.** Se guarda solo un hash PBKDF2-SHA-256 calculado con WebCrypto (`crypto.subtle`):
  - 600.000 iteraciones (recomendación OWASP para SHA-256);
  - sal aleatoria de 16 bytes por usuario;
  - hash de 32 bytes.
- La verificación compara en tiempo constante (`features/usuarios/auth.ts`).
- **Credenciales aparte de los usuarios:** clave `redaccion-cms.credenciales.v1`, repositorio `credentials.ts`.
  - **No está en `STORAGE_KEYS`**, así que no se exporta en Respaldo de datos ni viaja a otro navegador.
  - Cada credencial tiene `mustChange` (contraseña provisoria).
- **Sesión:** una preferencia del navegador (`redaccion-cms.ui.sesion`) con quién entró, desde cuándo y hasta cuándo.
  - Vence a las 12 horas.
  - No es un token: no da acceso a nada fuera de esta pantalla.
- Hay sesión mientras el usuario siga pudiendo entrar: con mail, no bloqueado y con contraseña. Si lo bloquean o le quitan la contraseña, la sesión se cierra.

### Flujo

- **Todo el panel requiere sesión** (`RequireLogin` en `app/routes.tsx`). Sin sesión se va a `/login?volver=<ruta>`.
  - Al entrar se vuelve a esa ruta.
  - Solo se aceptan rutas internas (`safeReturn`: nada de `https://`, `//` ni `/\`).
- **Primer uso:** si ningún propietario tiene contraseña, `/login` muestra “Configurar el acceso”. Se elige el propietario y su contraseña.
  - No hay contraseñas de fábrica ni escritas en el código.
  - También sirve para recuperarse si se importan usuarios de otro navegador, porque las credenciales no viajan.
- **Login:** mail (sin distinguir mayúsculas) y contraseña.
  - Si el mail no existe o la contraseña es incorrecta, el mensaje es el mismo y el tiempo de respuesta también (se calcula un hash igual), para no revelar quién tiene cuenta.
  - Tras 5 intentos fallidos seguidos hay que esperar 30 segundos (en esa pestaña).
  - Un usuario bloqueado no entra. Uno invitado pasa a activo en su primer ingreso.
- **Dar acceso a otra persona:** quien tiene `usuarios.gestionar` asigna una **contraseña provisoria** en el diálogo del usuario.
  - No se vuelve a mostrar.
  - Se pasa por un canal seguro: la invitación por mail necesita un servidor.
  - Al entrar, la persona tiene que elegir una propia antes de usar el CMS.
  - “Quitar acceso” borra la contraseña. Solo un propietario cambia el acceso de otro propietario, y la propia se cambia en Mis datos.
- **Reglas de la contraseña** (`passwordProblem`):
  - de 8 a 128 caracteres;
  - letras y números;
  - no una de las más comunes;
  - sin la parte del mail antes de la @.
- **Menú del usuario** (barra superior):
  - **Mis datos** (`/mi-cuenta`): nombre, mail y descripción propios, más el cambio de contraseña, que exige la actual. El perfil y las secciones se ven, pero no se pueden cambiar.
  - **Cerrar sesión.**
- **Ver como** (vista previa de permisos, solo para quien administra usuarios): por pedido del usuario, no está en el menú del usuario sino en **Usuarios**, con el ojo de cada fila. Mientras está activo, la barra superior muestra “Viendo como X · Volver a mi usuario”.
- **Quién hace los cambios:**
  - las reglas de usuarios (propietarios, no bloquearse, no eliminarse) usan a **quien inició sesión**, no a quien se previsualiza;
  - sin `usuarios.gestionar`, solo se pueden editar los datos propios (no perfil, estado ni secciones);
  - el store lo controla además de la pantalla.

## Consecuencias

- **No es seguridad real**, y la interfaz y la documentación lo dicen:
  - quien tenga acceso al navegador puede borrar las credenciales y volver a “Configurar el acceso”, o editar `localStorage`;
  - los permisos siguen siendo solo de interfaz.
- **Se rompe a propósito** la regla de “no guardar secretos en localStorage”: se guardan hashes con sal, nunca contraseñas. Lo eligió el usuario.
- **Pruebas e2e:** un ayudante de las pruebas siembra antes de cada página el hash de una contraseña de prueba del propietario y una sesión. La aplicación no tiene ningún atajo ni contraseña por defecto.
- **Para el backend:**
  - el servidor guarda las contraseñas con un algoritmo de memoria dura (Argon2id o bcrypt) y entrega una sesión con cookie `HttpOnly`;
  - suma recuperación e invitaciones por mail, bloqueo por intentos y registro de accesos;
  - `credentials.ts` y el hash del navegador desaparecen;
  - las pantallas siguen siendo las mismas (`useAuth`).
