# Guía de estilo visual — Thinkindot CMS

## 1. Objetivo

Esta guía describe el lenguaje visual observado en las referencias de Thinkindot CMS para utilizarlo como base de diseño de una interfaz editorial moderna. Está pensada como referencia para diseñar o implementar una réplica local del CMS, manteniendo una estética coherente sin asumir que los valores indicados son los tokens oficiales de la marca.

## 2. Concepto visual

El diseño combina una interfaz editorial limpia con una estética tecnológica y minimalista:

- **Minimalista y funcional:** la interfaz prioriza la lectura, la edición y la gestión de contenidos.
- **Fondos claros:** predominan el blanco y los grises muy suaves.
- **Acentos intensos:** el azul eléctrico y el violeta destacan acciones, estados activos y funciones de IA.
- **Tarjetas y paneles:** la información se agrupa en superficies blancas con bordes suaves y separación generosa.
- **Profundidad controlada:** sombras difusas y elementos superpuestos crean volumen sin recargar la interfaz.
- **Estética SaaS:** aspecto de producto web profesional, con controles compactos y jerarquía visual clara.
- **Presentación promocional:** las imágenes de marketing usan portátiles, tarjetas flotantes, fondos negros y halos de color; la interfaz real se mantiene más sobria.

## 3. Paleta de colores

Los siguientes valores son una **aproximación visual** basada en las capturas, no una paleta oficial.

| Token | Color aproximado | Uso recomendado |
|---|---|---|
| `primary` | `#3548F5` | Botones principales, enlaces activos, selección y contornos destacados |
| `primary-hover` | `#2939D8` | Hover de acciones principales |
| `violet` | `#7B35D1` | Funciones de IA, sugerencias y ayudas contextuales |
| `violet-soft` | `#F2E8FF` | Fondos de sugerencias, paneles de IA y etiquetas |
| `text-primary` | `#191919` | Títulos y texto principal |
| `text-secondary` | `#77777D` | Descripciones, metadatos y texto secundario |
| `text-muted` | `#96969C` | Placeholders, contadores y elementos deshabilitados |
| `surface` | `#FFFFFF` | Tarjetas, formularios y paneles |
| `surface-subtle` | `#F7F7F8` | Fondo general y áreas de trabajo |
| `border` | `#DADADD` | Bordes de inputs, divisores y tarjetas |
| `success` | `#31BDAA` | Estado publicado o acción completada |
| `warning` | `#F4B83F` | Advertencias y estados pendientes |
| `danger` | `#E83D68` | Errores y acciones destructivas |

### Criterios de uso

- Usar el azul como color de interacción general.
- Reservar el violeta para IA y asistencia editorial, para que tenga un significado reconocible.
- Mantener el texto principal casi negro, evitando el negro puro en grandes bloques de texto.
- Utilizar los colores de estado solo cuando comuniquen información real.
- Asegurar contraste suficiente entre texto, fondo y controles.

## 4. Tipografía

La referencia utiliza una sans serif moderna, geométrica y de buena legibilidad.

**Alternativas recomendadas:** `Inter`, `Manrope` o una sans serif del sistema. Para una implementación web, `Inter` es una opción segura y consistente.

### Jerarquía tipográfica orientativa

| Elemento | Tamaño orientativo | Peso |
|---|---:|---:|
| Título principal de página | 28–36 px | 600–700 |
| Título de tarjeta o sección | 18–22 px | 600 |
| Título de contenido | 16–20 px | 600–700 |
| Texto de interfaz | 14–16 px | 400–500 |
| Metadatos y ayudas | 12–13 px | 400 |
| Etiquetas de campos | 14–16 px | 600 |

- Usar títulos con jerarquía clara, sin abusar de mayúsculas.
- Mantener una altura de línea de aproximadamente `1.45–1.65` para textos largos.
- Utilizar pesos medios para etiquetas y negrita para acciones o títulos importantes.
- Evitar mezclar muchas familias tipográficas.

## 5. Espaciado y composición

La interfaz se apoya en espacios amplios y alineaciones consistentes.

- Usar una escala de espaciado basada en múltiplos de 4 px.
- Padding habitual de tarjetas: `20–28 px`.
- Separación entre campos de formulario: `16–24 px`.
- Separación entre secciones: `24–40 px`.
- Altura habitual de inputs y botones: `40–48 px`.
- Mantener una alineación clara entre etiquetas, campos, botones y ayudas.
- Evitar que los paneles queden visualmente saturados.

### Escala sugerida

| Token | Valor |
|---|---:|
| `space-1` | 4 px |
| `space-2` | 8 px |
| `space-3` | 12 px |
| `space-4` | 16 px |
| `space-5` | 20 px |
| `space-6` | 24 px |
| `space-8` | 32 px |
| `space-10` | 40 px |
| `space-12` | 48 px |

## 6. Tarjetas, bordes y sombras

### Tarjetas

- Fondo blanco.
- Radio de borde moderado: `8–14 px`.
- Borde fino y neutro cuando sea necesario delimitar la superficie.
- Padding interno generoso.
- Evitar líneas divisorias innecesarias.

### Sombras

Las sombras deben ser suaves y amplias, no oscuras ni demasiado marcadas.

- Tarjetas de uso diario: sombra casi imperceptible.
- Menús, popovers y tarjetas flotantes: sombra más profunda.
- Paneles superpuestos: combinar sombra y borde sutil para separarlos del fondo.

Valores orientativos para CSS:

```css
--shadow-card: 0 2px 12px rgba(20, 20, 35, 0.05);
--shadow-floating: 0 12px 36px rgba(20, 20, 35, 0.14);
```

## 7. Componentes de interfaz

### Botones

- Altura aproximada de 40–44 px.
- Radio de 6–9 px.
- Botón primario azul con texto blanco.
- Acciones de IA en violeta.
- Botones secundarios con fondo blanco o gris claro y borde fino.
- Los estados hover, focus, disabled y loading deben ser visibles.

### Campos de formulario

- Fondo blanco.
- Borde gris claro.
- Radio de 5–8 px.
- Etiqueta arriba del campo.
- Placeholder gris, sin sustituir la etiqueta.
- Contadores de caracteres y ayudas en gris secundario.
- Estado de foco con borde azul y, si corresponde, un halo discreto.

### Etiquetas y estados

Usar chips compactos para estados como `Publicado`, `Pendiente` o `Borrador`. El color debe acompañar al texto o icono; no depender exclusivamente del color para comunicar el estado.

### Divisores

- Líneas finas de gris claro.
- Usarlos para separar grupos de información, no cada elemento de forma indiscriminada.

### Avatares y asignaciones

- Avatares circulares pequeños.
- Nombres alineados horizontalmente con el avatar.
- Agrupar responsables por etapa de trabajo, como gestión, revisión y edición.
- Mantener la información de asignación legible incluso en listas densas.

### Tarjetas de contenido

Para artículos o contenidos editoriales, priorizar:
1. Imagen principal.
2. Sección o categoría.
3. Título.
4. Resumen.
5. Estado editorial y metadatos.

La tarjeta debe permitir identificar el contenido rápidamente sin convertirse en una vista previa demasiado recargada.

## 8. Editor editorial y SEO

El editor puede tener más densidad informativa que el resto del CMS, pero debe conservar el mismo lenguaje visual.

- Separar claramente título, volanta, copete/bajada, cuerpo y etiquetas.
- Mantener etiquetas de campo visibles.
- Diferenciar el contenido editable de las herramientas auxiliares.
- Mostrar contadores de caracteres cerca del campo correspondiente.
- Usar iconos familiares para formato, enlaces, listas y acciones.
- Evitar que las recomendaciones SEO interrumpan el área principal de escritura.

### Indicadores SEO

- Mostrar la puntuación como chip o indicador compacto.
- Usar verde o turquesa para valores favorables, ámbar para advertencias y rojo para errores.
- Acompañar los indicadores con una explicación concreta.
- No depender únicamente de un número global: señalar qué campo requiere atención.

## 9. Funciones de inteligencia artificial

La IA utiliza un lenguaje visual diferenciado, con el violeta como acento.

- Paneles de sugerencias con fondo violeta muy claro.
- Bordes violeta suaves.
- Etiquetas compactas para tipos de sugerencia: título, bajada, cuerpo y tags.
- Acciones explícitas, por ejemplo, “Usar” y “Copiar”.
- Sugerencias presentadas en bloques plegables cuando hay varias.
- Iconografía sencilla y consistente.
- Los mensajes deben ser concretos y accionables: indicar qué cambiar y por qué.

La IA debe funcionar como asistente del editor, no como protagonista permanente de la pantalla. El usuario debe conservar el control sobre la aplicación de cada sugerencia.

## 10. Fondos y recursos gráficos promocionales

Las imágenes de marketing incluidas en las referencias utilizan recursos más expresivos que la interfaz del producto:

- Fondo negro o gris muy oscuro.
- Halos grandes, difusos y granulados en azul eléctrico.
- Tarjetas blancas flotantes.
- Líneas de contorno azules o violetas.
- Capturas del CMS dentro de mockups de portátiles.
- Elementos superpuestos para representar flujos editoriales o asistencia de IA.

Estos efectos deben reservarse para páginas promocionales, presentaciones y hero sections. **No conviene aplicarlos al fondo de cada pantalla del CMS**, porque perjudicarían la legibilidad y aumentarían el ruido visual.

## 11. Iconografía y microinteracciones

- Utilizar una sola familia de iconos lineales.
- Mantener tamaños coherentes: 16 px para acciones pequeñas y 20–24 px para acciones principales.
- Añadir tooltips a iconos cuya función no sea evidente.
- Usar transiciones breves de aproximadamente 150–220 ms.
- Evitar animaciones decorativas constantes.
- Incluir estados de foco visibles para navegación con teclado.
- No comunicar estados solo mediante movimiento o color.

## 12. Diseño adaptable

Aunque las referencias se centran en pantallas de escritorio, el sistema debe adaptarse a distintas resoluciones.

- En escritorio, permitir paneles laterales y columnas cuando aporten contexto.
- En pantallas medianas, reducir columnas y priorizar el área de edición.
- En móvil, apilar formularios y tarjetas en una sola columna.
- Convertir paneles auxiliares en secciones plegables o pestañas cuando falte espacio.
- Evitar que las acciones principales queden ocultas fuera de pantalla.
- Asegurar que tablas y listas densas tengan una alternativa usable en pantallas pequeñas.

## 13. Accesibilidad

- Mantener contraste adecuado entre texto y fondo.
- No usar solo el color para estados, errores o puntuaciones.
- Asociar etiquetas con sus campos.
- Garantizar foco visible en botones, enlaces, inputs y menús.
- Asegurar navegación por teclado en diálogos, pestañas y paneles desplegables.
- Respetar `prefers-reduced-motion`.
- Utilizar áreas interactivas suficientemente grandes.

## 14. Tokens CSS de referencia

Los siguientes tokens pueden servir como punto de partida para la implementación:

```css
:root {
  /* Colores */
  --color-primary: #3548f5;
  --color-primary-hover: #2939d8;
  --color-ai: #7b35d1;
  --color-ai-soft: #f2e8ff;

  --color-text: #191919;
  --color-text-secondary: #77777d;
  --color-text-muted: #96969c;

  --color-surface: #ffffff;
  --color-surface-subtle: #f7f7f8;
  --color-border: #dadadd;

  --color-success: #31bdaa;
  --color-warning: #f4b83f;
  --color-danger: #e83d68;

  /* Tipografía */
  --font-family: "Inter", "Manrope", system-ui, sans-serif;
  --font-size-xs: 12px;
  --font-size-sm: 14px;
  --font-size-md: 16px;
  --font-size-lg: 20px;
  --font-size-xl: 28px;

  /* Espaciado */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --space-8: 32px;
  --space-10: 40px;
  --space-12: 48px;

  /* Forma y elevación */
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;
  --shadow-card: 0 2px 12px rgba(20, 20, 35, 0.05);
  --shadow-floating: 0 12px 36px rgba(20, 20, 35, 0.14);

  /* Controles */
  --control-height: 44px;
  --focus-ring: 0 0 0 3px rgba(53, 72, 245, 0.18);
}
```

## 15. Ejemplo de aplicación

```css
body {
  margin: 0;
  color: var(--color-text);
  background: var(--color-surface-subtle);
  font-family: var(--font-family);
  font-size: var(--font-size-sm);
  line-height: 1.5;
}

.card {
  background: var(--color-surface);
  border: 1px solid rgba(25, 25, 25, 0.06);
  border-radius: var(--radius-md);
  padding: var(--space-6);
  box-shadow: var(--shadow-card);
}

.button-primary {
  min-height: var(--control-height);
  padding: 0 var(--space-4);
  color: #fff;
  background: var(--color-primary);
  border: 0;
  border-radius: var(--radius-sm);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 180ms ease, box-shadow 180ms ease;
}

.button-primary:hover {
  background: var(--color-primary-hover);
}

.button-primary:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}

.ai-panel {
  padding: var(--space-4);
  color: var(--color-text);
  background: var(--color-ai-soft);
  border: 1px solid rgba(123, 53, 209, 0.18);
  border-radius: var(--radius-md);
}
```

## 16. Principios para mantener la coherencia

1. **La tarea principal manda:** la interfaz debe facilitar la edición y gestión de contenidos.
2. **El color tiene significado:** azul para interacción general, violeta para IA y colores semánticos para estados.
3. **La jerarquía debe ser evidente:** títulos, campos, metadatos y acciones no deben competir entre sí.
4. **Menos ruido, más contexto:** usar sombras, bordes y divisores con moderación.
5. **Consistencia antes que decoración:** un mismo tipo de control debe verse y comportarse igual en todo el CMS.
6. **Separar producto y marketing:** los halos, mockups y fondos dramáticos pertenecen a las piezas promocionales, no al espacio de trabajo habitual.

## 17. Instrucción breve para herramientas de IA

Si esta guía se utiliza como contexto para un asistente de programación, se puede añadir la siguiente instrucción:

> Implementa una interfaz editorial inspirada en las referencias visuales de Thinkindot CMS: diseño SaaS minimalista, superficies blancas, fondos gris muy claro, tipografía sans serif moderna, texto casi negro, azul eléctrico para acciones principales y violeta para herramientas de IA. Usa tarjetas con radios moderados, bordes finos, sombras discretas, espaciado generoso y jerarquía clara. Mantén el editor como foco principal, con paneles SEO y de IA claramente diferenciados. Los efectos de halos azules y fondos oscuros deben limitarse a piezas promocionales. Los colores y tamaños de esta guía son aproximaciones visuales y deben centralizarse en tokens reutilizables.
