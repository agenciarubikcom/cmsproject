# Thinkindot CMS Replica — Especificación inicial del proyecto

> Documento de arranque para Claude Code / Claude AI.  
> Objetivo: construir localmente una réplica funcional, inspirada en los flujos y pantallas de Thinkindot CMS, priorizando el editor visual de portada y el drag and drop.  
> Importante: no copiar código propietario ni asumir que las funcionalidades no verificadas existen exactamente así. Reproducir comportamientos documentados públicamente y marcar las aproximaciones como hipótesis.

## 1. Objetivo y alcance

Construir un CMS editorial completo por etapas, ejecutado inicialmente en un entorno local de Windows con Visual Studio Code y terminal.

La prioridad inmediata **no es desarrollar todo el backend**, sino estudiar las referencias públicas disponibles y reproducir primero las pantallas y las interacciones del panel administrativo. El primer módulo será **Portada**, con sus modos de contenido y template.

Objetivos de largo plazo:
- Administración editorial de noticias y otros contenidos.
- Editor visual de portada con regiones, objetos, widgets y drag and drop.
- Templates reutilizables y páginas.
- Biblioteca multimedia.
- Autores, secciones, categorías, tags, usuarios, roles y permisos.
- Workflow editorial, borradores, revisión, publicación y programación.
- SEO técnico y editorial.
- Búsqueda interna avanzada.
- Publicidad, RSS, encuestas, integraciones y reportes.
- Renderizado del sitio público.
- Extensiones futuras para analítica, video, suscripciones y funciones asistidas por IA.

## 2. Principios de trabajo

1. **Primero interfaz y flujos, luego backend.**
2. Trabajar por módulos pequeños y verificables; no intentar construir toda la suite en un solo paso.
3. No inventar detalles del Thinkindot original. Separar:
   - Confirmado por documentación pública.
   - Inferido a partir de documentación.
   - Propuesta propia para completar el producto.
4. Usar datos ficticios en la primera versión.
5. Crear una aplicación navegable, coherente y con interacciones funcionales; evitar botones decorativos sin acción.
6. Mantener el proyecto preparado para conectar API y PostgreSQL más adelante.
7. Priorizar una interfaz profesional de CMS editorial, sin afirmar que sea una copia pixel-perfect mientras no existan capturas verificadas del original.
8. Registrar decisiones, supuestos, pantallas y funcionalidades en `docs/`.
9. No realizar scraping agresivo, eludir autenticación ni acceder a recursos privados.
10. No instalar servicios cloud ni desplegar en Internet durante la fase inicial.

## 3. Entorno de desarrollo

- Sistema operativo: Windows.
- Editor: Visual Studio Code.
- Terminal: PowerShell.
- Base de datos futura: PostgreSQL instalado nativamente en Windows.
- Desarrollo inicial: aplicación frontend local, sin necesidad de base de datos.
- URL de desarrollo esperada: `http://localhost:5173`.

Comprobar herramientas:
```powershell
node -v
npm -v
git --version
```

Si aún no están instaladas:
- Node.js LTS: https://nodejs.org/
- Git para Windows: https://git-scm.com/downloads/win
- Visual Studio Code: https://code.visualstudio.com/

## 4. Stack tecnológico propuesto

### Primera etapa: frontend local
- React
- TypeScript
- Vite
- Tailwind CSS
- React Router
- Lucide React para iconos
- Gridstack.js para disposición y drag and drop de widgets cuando sea adecuado
- `localStorage` para persistencia temporal del prototipo

### Etapas posteriores
- Backend: NestJS + TypeScript.
- Base de datos: PostgreSQL.
- ORM: Prisma.
- Búsqueda: OpenSearch, cuando se implemente el módulo de búsqueda.
- Sitio público: Astro, sujeto a validación de necesidades de renderizado.
- Editor de artículos: TipTap.
- Tareas asíncronas: Redis + BullMQ si el producto requiere colas para publicaciones programadas, procesamiento multimedia o tareas pesadas.
- Almacenamiento multimedia: filesystem local durante desarrollo; almacenamiento compatible con S3 en una futura implementación, si se necesita.

No instalar ni implementar todos los componentes futuros desde el día uno. La primera entrega debe poder ejecutarse solo con el frontend.

## 5. Crear el proyecto

En PowerShell:
```powershell
mkdir C:\dev
cd C:\dev
npm create vite@latest thinkindot-replica -- --template react-ts
cd thinkindot-replica
npm install
npm install react-router-dom lucide-react gridstack
npm install tailwindcss @tailwindcss/vite
code .
```

Si `C:\dev` ya existe, entrar en esa carpeta en lugar de volver a crearla.

Configurar `vite.config.ts`:
```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
})
```

En `src/index.css`:
```css
@import "tailwindcss";

html,
body,
#root {
  min-height: 100%;
}

body {
  margin: 0;
  font-family: Arial, Helvetica, sans-serif;
}
```

Ejecutar:
```powershell
npm run dev
```

Abrir la URL que indique Vite, normalmente `http://localhost:5173`.

> Si las versiones instaladas generan diferencias en la configuración, seguir la documentación oficial de las versiones efectivamente instaladas y actualizar este documento con los cambios.

## 6. Estructura de carpetas deseada

Crear la estructura gradualmente; no hace falta crear archivos vacíos para todos los módulos desde el comienzo.

```text
thinkindot-replica/
├── docs/
│   ├── README.md
│   ├── product-scope.md
│   ├── screen-inventory.md
│   ├── functional-spec.md
│   ├── assumptions.md
│   └── decisions/
├── public/
├── src/
│   ├── app/
│   │   ├── App.tsx
│   │   └── routes.tsx
│   ├── components/
│   │   ├── layout/
│   │   │   ├── Sidebar.tsx
│   │   │   ├── Topbar.tsx
│   │   │   └── Breadcrumbs.tsx
│   │   └── ui/
│   ├── features/
│   │   ├── portada/
│   │   │   ├── PortadaPage.tsx
│   │   │   ├── ContentMode.tsx
│   │   │   ├── TemplateMode.tsx
│   │   │   ├── PageSelector.tsx
│   │   │   ├── Region.tsx
│   │   │   ├── ContentObject.tsx
│   │   │   ├── ObjectEditor.tsx
│   │   │   ├── ContentPicker.tsx
│   │   │   ├── mockData.ts
│   │   │   ├── types.ts
│   │   │   └── storage.ts
│   │   ├── contenidos/
│   │   ├── archivos/
│   │   ├── tags/
│   │   └── usuarios/
│   ├── lib/
│   ├── index.css
│   └── main.tsx
├── package.json
└── vite.config.ts
```

## 7. Mapa funcional del producto

La documentación pública de Thinkindot ha presentado módulos relacionados con:

- Portada.
- Contenidos.
- Tags.
- Archivos.
- Integraciones.
- Banners.
- Encuestas.
- Usuarios.
- Perfiles.
- RSS.
- Envíos/newsletters.
- Categorías.
- Spreadsheet.
- Reporte de productividad.
- General/configuración.
- Novedades.

Esta lista es una **referencia inicial de módulos documentados públicamente**, no garantía de que el producto actual tenga exactamente el mismo catálogo o las mismas características. Verificar cada módulo antes de implementarlo.

### Soluciones complementarias mencionadas públicamente
Se han identificado referencias a productos o soluciones asociadas a identidad, autenticación, IA, radar/tendencias y video. Considerarlas fuera del alcance inicial del CMS central hasta que el núcleo editorial esté funcionando y la información se haya validado.

## 8. Prioridad máxima: módulo Portada

La portada debe modelarse como una estructura editorial independiente del contenido de las noticias.

Modelo conceptual inicial:

```text
Página
└── Template
    ├── Región principal
    │   ├── Objeto destacado
    │   └── Widget/listado de noticias
    └── Región secundaria
        └── Widget/listado de noticias
```

Definiciones de trabajo:
- **Página:** instancia editorial como Home o una página de sección.
- **Template:** estructura que determina las regiones disponibles y su disposición.
- **Región:** área predefinida del template donde se colocan objetos.
- **Objeto:** bloque editorial que define qué se muestra y cómo.
- **Widget:** agrupación reutilizable de objetos o una composición configurable.
- **Contenido:** nota, noticia u otro recurso que se muestra dentro de un objeto.

Estas definiciones son un modelo de implementación inicial; validar y ajustar contra la documentación disponible.

### Modo Contenido
Debe permitir, como mínimo, dentro del prototipo:
- Seleccionar una página, por ejemplo Home.
- Visualizar las regiones predefinidas.
- Ver objetos y contenidos dentro de cada región.
- Seleccionar noticias desde un panel o modal.
- Agregar y quitar noticias.
- Reordenar objetos y noticias mediante drag and drop.
- Mover objetos entre regiones compatibles, si el modelo lo permite.
- Editar un objeto desde un menú o botón contextual.
- Modificar el título y el copete específicos de portada sin alterar los campos originales de la noticia.
- Guardar y restaurar la disposición.
- Mostrar estados de guardado, error y cambios pendientes.

### Modo Template
Debe permitir, como mínimo, dentro del prototipo:
- Ver listado de páginas y templates.
- Seleccionar un template.
- Visualizar las regiones disponibles.
- Agregar o editar objetos y widgets de ejemplo.
- Configurar orden y disposición.
- Abrir un formulario/modal de propiedades.
- Guardar la configuración local.

### Editor de objetos
Campos iniciales de ejemplo:
- Nombre del objeto.
- Tipo de objeto (destacado, listado, carrusel, etc.).
- Fuente: manual o automática.
- Cantidad de elementos.
- Orden.
- Estilo visual.
- Opciones de visualización.
- Contenido asignado, cuando sea manual.

No asumir que estos nombres y opciones coinciden literalmente con los del producto original. Hacerlos configurables y documentar las hipótesis.

### Gridstack y drag and drop
Usar Gridstack.js para la distribución de bloques donde resulte adecuado. No permitir arbitrariamente que el usuario cambie toda la estructura de la página si la estructura se supone definida por el template. Para reordenar noticias dentro de listas, se puede utilizar una implementación específica de sortable/drag and drop. Evaluar compatibilidad entre Gridstack, React y el modelo de regiones antes de acoplarlo a todos los componentes.

## 9. Inventario de pantallas para la primera entrega

Crear `docs/screen-inventory.md` con una tabla como esta:

| ID | Pantalla | Elementos | Interacciones | Estado |
|---|---|---|---|---|
| PRT-001 | Portada — Modo Contenido | Selector de página, regiones, objetos, noticias, acciones | Seleccionar, agregar, quitar, arrastrar, guardar | Pendiente |
| PRT-002 | Portada — Modo Template | Templates, regiones, objetos y widgets | Seleccionar, crear, editar, reordenar | Pendiente |
| PRT-003 | Editor de objeto | Campos, tipo, fuente, estilo, cantidad | Validar, guardar, cancelar | Pendiente |
| PRT-004 | Selector de contenidos | Búsqueda, filtros, resultados | Buscar, seleccionar, agregar | Pendiente |
| PRT-005 | Vista previa de portada | Representación de la página | Previsualizar y volver al editor | Pendiente |
| LYT-001 | Layout general | Sidebar, topbar, breadcrumbs, navegación | Navegar entre módulos | Pendiente |

Los estados sugeridos son: `Pendiente`, `En desarrollo`, `Implementado`, `Revisado` y `Validado`.

Como no hay acceso al panel original, distinguir entre:
- `Referencia pública`: descrita por documentación.
- `Inferida`: deducida de la documentación.
- `Propuesta`: diseño propio para cerrar una brecha.
- `Validada`: contrastada con evidencia fiable.

## 10. Diseño visual del panel

Crear un panel administrativo profesional y sobrio:
- Sidebar lateral con módulos.
- Barra superior con nombre del producto, contexto de página y perfil ficticio.
- Área central de trabajo.
- Breadcrumbs.
- Pestañas para Modo Contenido y Modo Template.
- Regiones claramente delimitadas.
- Tarjetas de objetos con iconos de arrastre.
- Acciones contextuales para editar, duplicar o eliminar.
- Modales o panel lateral para configuración.
- Notificaciones visibles para guardado y errores.
- Estados vacíos y confirmaciones antes de operaciones destructivas.

Usar un diseño coherente, accesible y responsive, pero priorizar desktop porque es una herramienta editorial. No utilizar imágenes decorativas innecesarias: la interfaz debe centrarse en los controles y el contenido.

Los nombres de menú y la estructura inicial pueden aproximarse a los módulos conocidos, pero deben quedar centralizados en una configuración para modificarlos fácilmente.

## 11. Datos de demostración

Crear `mockData.ts` con datos ficticios:
- Página Home.
- Una página de sección.
- Dos templates de ejemplo.
- Regiones principal y secundaria.
- Objetos de ejemplo: destacado, listado de noticias y últimas noticias.
- Entre 8 y 12 noticias ficticias con título, autor, fecha, sección, estado e imagen placeholder.
- Algunos objetos manuales y otros automáticos simulados.

No usar nombres, imágenes ni contenido que pueda confundirse con noticias reales. Marcar los datos como demostración.

## 12. Persistencia temporal

En la primera etapa, usar `localStorage` para:
- Guardar orden de objetos.
- Guardar asignación de contenidos.
- Guardar configuración de objetos.
- Restaurar el estado al recargar.
- Tener una acción de “Restaurar datos de ejemplo”.

Crear una capa `storage.ts` para no repartir llamadas a `localStorage` por todos los componentes. Preparar funciones para poder sustituir después esta implementación por llamadas a la API.

## 13. Criterios de aceptación del primer hito

La primera entrega se considera lista cuando:
1. `npm run dev` inicia sin errores.
2. El panel tiene navegación lateral y barra superior.
3. Se puede abrir Portada y alternar Modo Contenido / Modo Template.
4. Se puede seleccionar una página y ver sus regiones.
5. Los objetos se pueden reordenar con drag and drop.
6. Se puede abrir el editor de un objeto, modificar sus propiedades y guardar.
7. Se pueden agregar y quitar noticias ficticias.
8. La distribución se conserva al recargar el navegador.
9. Hay confirmación o feedback visible después de guardar.
10. La consola del navegador no tiene errores relevantes.
11. Los controles importantes funcionan; no hay botones principales meramente decorativos.
12. La documentación diferencia comportamientos confirmados de decisiones propias.

## 14. Hoja de ruta posterior

Después de validar el prototipo de portada:

1. Completar editor de templates, regiones, objetos y widgets.
2. Crear el modelo de dominio y diagramas de datos.
3. Instalar/configurar PostgreSQL nativo y conectar Prisma.
4. Crear backend NestJS con autenticación y autorización.
5. Implementar gestión de contenidos con TipTap.
6. Incorporar archivos y biblioteca multimedia.
7. Implementar autores, categorías, tags y permisos.
8. Incorporar workflow editorial, versiones y programación.
9. Añadir SEO, metadatos, sitemap y renderizado público.
10. Añadir búsqueda avanzada con OpenSearch.
11. Incorporar publicidad, RSS, encuestas e integraciones.
12. Añadir métricas, auditoría y tareas asíncronas.
13. Diseñar pruebas automatizadas y documentación de instalación.

## 15. Referencias públicas iniciales

Los enlaces pueden redirigir, desaparecer o cambiar. Si un enlace no carga, no asumir que el artículo no existe: probar el índice del centro de ayuda y búsquedas por título. Registrar qué fuentes se pudieron verificar.

- Centro de ayuda: https://help.thinkindot.com/
- Sitio de Dos al Cubo / Thinkindot: https://www.dosalcubo.com/thinkindot-cms
- Búsqueda de artículos de Portada: https://www.google.com/search?q=site%3Ahelp.thinkdot.com%2Fwiki%2Fspaces%2FTKB%2Fpages%2F+Thinkindot+Portada
- Wayback Machine: https://web.archive.org/web/*/https://help.thinkdot.com/

Algunos artículos anteriormente identificados:
- Guía de agregar/quitar noticias de la Home: `https://help.thinkindot.com/wiki/spaces/TKB/pages/328695885`
- Guía de widgets: `https://help.thinkindot.com/wiki/spaces/TKB/pages/328564855`
- Guía de páginas: `https://help.thinkindot.com/wiki/spaces/TKB/pages/282460628`

Tratar estos enlaces como referencias por comprobar, no como garantía de disponibilidad.

## 16. Instrucciones para Claude Code

Trabaja como ingeniero frontend senior y arquitecto de producto.

Primera tarea:
1. Inspeccionar el repositorio actual antes de modificarlo.
2. Comprobar si Vite, React, TypeScript y Tailwind ya están configurados.
3. Si no existe proyecto, crear la aplicación siguiendo la sección 5.
4. Implementar únicamente el layout general y la pantalla Portada — Modo Contenido con datos ficticios.
5. Añadir navegación funcional entre Modo Contenido y Modo Template, aunque la segunda pantalla pueda comenzar con una estructura básica.
6. Implementar drag and drop de objetos y persistencia temporal.
7. Crear `docs/screen-inventory.md` y `docs/assumptions.md`.
8. Ejecutar el build y corregir errores.
9. Informar archivos creados/modificados, comandos ejecutados, cómo iniciar el proyecto y qué queda pendiente.

No implementar todavía PostgreSQL, Prisma, NestJS, OpenSearch ni el sitio público. No generar todas las pantallas a la vez. Mantener componentes pequeños, tipos TypeScript claros y separación por funcionalidades.

**Resultado esperado del primer sprint:** un panel local navegable con una primera versión interactiva del editor de portada, datos de demostración y estado persistido en el navegador.
