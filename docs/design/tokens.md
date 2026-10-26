# Tokens de diseño: implementación de la guía

La fuente es [`guia-estilo.md`](guia-estilo.md), con la dirección visual del ADR 0015 (“Sala de redacción”). Los tokens viven en un solo lugar, el bloque `@theme` de `src/index.css`. A partir de ellos Tailwind genera las utilidades (`bg-primary`, `text-ink-secondary`, `border-line`, `ring-danger`…).

**Regla:** no usar paletas de Tailwind (`blue-600`, `slate-500`…) ni colores hexadecimales en los componentes; solo estos tokens.

## Colores

| Token | Valor | Guía | Uso |
|---|---|---|---|
| `primary` | `#3548F5` | igual | Botones principales, enlaces, selección, foco |
| `primary-hover` | `#2636D6` | ajustado (ADR 0015) | Hover de acciones principales |
| `primary-soft` | `#EEF0FE` | *nuevo* | Fondo de ítems activos y seleccionados |
| `ai` / `ai-soft` | `#7B35D1` / `#F2E8FF` | igual | **Reservados para funciones de IA.** Todavía no se usan, porque no hay IA. |
| `ink` | `#16181D` | `text-primary` | Títulos y texto principal |
| `ink-2` | `#3D424D` | *nuevo* | Texto de interfaz de peso medio |
| `ink-secondary` | `#5B616E` | `#77777D` → **ajustado** | Metadatos, ayudas, texto secundario |
| `ink-muted` | `#8A909C` | ajustado | **Solo** placeholders, iconos decorativos y deshabilitados |
| `surface` | `#FFFFFF` | igual | Tarjetas, paneles, barra lateral |
| `canvas` | `#F2F3F5` | `surface-subtle` | Fondo general |
| `hover` | `#ECEEF1` | *nuevo* | Hover de filas y botones fantasma |
| `line` | `#DCDFE5` | `border` | Bordes de inputs, tablas y superficies |
| `line-soft` | `#E6E8EC` | *nuevo* | Divisores dentro de una superficie (filas) |
| `success` / `-ink` / `-soft` | `#1F9E8C` / `#0F7466` / `#E7F7F4` | base igual; *-ink y -soft nuevos* | Publicado, completado |
| `warning` / `-ink` / `-soft` | `#E2A33A` / `#835607` / `#FEF6E3` | base igual | Pendiente, advertencias |
| `danger` / `-hover` / `-ink` / `-soft` | `#E83D68` / `#CF2B55` / `#B0204A` / `#FDEDF1` | base igual | Errores y acciones destructivas |

### Ajustes por accesibilidad (guía §13)

Los valores de la guía son aproximaciones. Donde no alcanzaban el contraste WCAG AA (4,5:1 para texto normal), se ajustaron:

| Par | Valor de la guía | Implementado |
|---|---|---|
| Texto secundario sobre blanco | `#77777D` → 4,45:1 | `#5B616E` → **6,21:1** (5,60:1 sobre `canvas`) |
| Texto blanco sobre botón de peligro | `#E83D68` → 3,96:1 | el botón usa `danger-hover` → **5,08:1** |
| Texto de estado “Publicada” | `#31BDAA` sobre blanco → 2,34:1 | texto `success-ink` sobre `success-soft` → **5,12:1** |
| Texto de advertencia | — | `warning-ink` sobre `warning-soft` → **5,91:1** |
| Texto de error | — | `danger-ink` sobre `danger-soft` → **5,89:1** |
| `ink-muted` (`#8A909C`) | 3,21:1 | No se usa para texto legible: solo iconos y placeholders |

Los colores base (`success`, `warning`, `danger`) se usan para iconos, bordes y anillos. Los chips de estado siempre incluyen texto: el color nunca es la única señal.

## Tipografía

- **Schibsted Grotesk** (variable), servida localmente con `@fontsource-variable/schibsted-grotesk`, sin depender de internet (ADR 0015). Inter queda en el proyecto solo como fuente del sitio.
- **Escala:**

  | Uso | Tamaño | Clase |
  |---|---|---|
  | Títulos de pantalla | 24 px, bold, interletrado −2 % | `text-2xl` |
  | Texto de interfaz | 14 px, altura de línea 1,5 | `text-sm` |
  | Etiquetas de campo | 13 px, semibold | `text-label` |
  | Metadatos y ayudas | 12 px | `text-xs` |
  | Solo marcas densas del editor de Portada | 11 px | `text-2xs` |

  No se escriben tamaños a mano.
- Títulos y etiquetas en tipo oración, sin mayúsculas sostenidas.
- `tabular-nums` solo en columnas de cifras puras: con esta fuente separa de más las fechas.

## Forma, elevación y controles

| Token | Valor | Uso |
|---|---|---|
| `--radius-md` (`rounded-md`) | 6 px | Botones, campos y marcas |
| `--radius-lg` (`rounded-lg`) | 10 px | Tablas, barras de filtros, tarjetas, regiones y modales |
| `--shadow-sm` (`shadow-sm`) | `0 1px 2px rgb(16 18 24 / .04)` | Casi nada: las superficies usan borde, no sombra |
| `--shadow-xl` / `--shadow-2xl` | sombras flotantes | Menús, notificaciones y modales |
| `--focus-ring` | `0 0 0 3px rgb(53 72 245 / .18)` | Halo de foco de botones y campos |

- **Botones** de 36 px (`md`) y 32 px (`sm`); **campos** y **desplegables** de 36 px. La clase de los botones está en `buttonClass` y la de los campos en `control`.
- Desplegables con flecha propia, igual en todos los navegadores.
- **Superficies:** `surfaceClass` (borde `line`, radio de 10 px, fondo blanco, sin sombra).
- **Estados:** `StatusLabel` (punto más texto). `Badge` es para marcas sueltas.
- **Desvío deliberado:** los botones de icono dentro de tarjetas de objetos y notas miden 32 px, para no saturar las vistas densas del editor (guía §8: “el editor puede tener más densidad”).
- Transiciones de 150 ms; `prefers-reduced-motion` las desactiva.

## Fuera de alcance de la interfaz del CMS

Los halos azules, los fondos negros y los mockups de portátiles de la guía (§10) **no** se aplican al panel: quedan para piezas promocionales.

La **vista previa** (“El Diario Demo”) imita un sitio público con tipografía serif. Usa los tokens de color, pero no pretende parecerse al CMS.
