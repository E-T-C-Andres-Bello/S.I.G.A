---
name: frontend-design
description: >-
  Sistema de Diseño oficial ligero de la aplicación S.I.G.A. (E.T.C. "Andrés Bello"), inspirado en la arquitectura visual sólida, táctil y calmada de Fernly. Úsala SIEMPRE al diseñar, crear, refactorizar o revisar interfaces del área autenticada (src/app/(dashboard)/ y vistas de módulos). Define el motor cromático dinámico color-mix() con Cobalto #1c47c4 por defecto, las 3 superficies tonales sólidas sin Glassmorphism, la tipografía Plus Jakarta Sans, las primitivas Bento y las microinteracciones ligeras con motion/react.
---

# Sistema de Diseño Ligero — Aplicación S.I.G.A.

Esta guía define el lenguaje visual obligatorio para toda la **aplicación autenticada de S.I.G.A.** (`src/app/(dashboard)/` y sus vistas en `src/components/` y `src/features/`).

> **Límites de aislamiento:** La **Landing Page** (`src/app/(landing)/`, `src/components/landing/`) y el **Aula Virtual** (`src/app/(dashboard)/aula-virtual/**`, `src/components/aula-virtual/**`) conservan su propia identidad visual independiente. Todas las reglas de este documento se encapsulan dentro de `.siga-app-shell` para no interferir jamás con la Landing ni con el Aula Virtual.

---

## 1. Principios de Ligereza y Rendimiento (No Negociables)

1. **Cero Glassmorphism en la aplicación:** Prohibido usar `backdrop-filter: blur(...)`, `siga-glass-*`, fondos con múltiples gradientes radiales apilados o bordes SVG animados en tarjetas, barras o paneles del dashboard. La profundidad visual se logra mediante **3 planos sólidos tonales** y sombras ligeras.
2. **Cero bucles `requestAnimationFrame` infinitos en reposo:** Prohibido animar gráficos u ondas en bucle continuo mientras el usuario no interactúa. Todas las animaciones de entrada y transición son finitas y respetan `MotionConfig reducedMotion="user"`.
3. **Interfaz 100 % humana:** Prohibido mostrar al usuario nombres de tablas, columnas, archivos `.sql`/`.tsx`, rutas crudas (`/verificar`), RPCs o jerga de infraestructura (`Supabase`, `RLS`, `HMAC`, `PostgREST`). Copy en español institucional claro, voz activa y sin relleno.
4. **Cero pérdida de datos o indicadores reales:** Ninguna simplificación visual puede ocultar métricas, filtros, acciones, PDFs, QR o flujos de IA existentes. Si no hay datos reales, mostrar estado vacío honesto o `—`.

---

## 2. Sistema de 3 Superficies Sólidas y Motor Cromático Dinámico (`color-mix()`)

Toda la paleta de la aplicación deriva de **una única variable CSS `--siga-accent`** (predeterminada `#1c47c4`, **Cobalto Andrés Bello**), permitiendo al usuario elegir cualquiera de los presets institucionales o **cualquier color personalizado en formato hex (`#RRGGBB`)** con adaptación automática a modo claro y modo oscuro:

```css
/* Escala tonal generada dinámicamente desde --siga-accent */
--fy-950: color-mix(in srgb, var(--siga-accent) 46%, #000);
--fy-800: color-mix(in srgb, var(--siga-accent) 76%, #000);
--fy-700: var(--siga-accent);
--fy-600: color-mix(in oklab, var(--siga-accent) 86%, #fff);
--fy-400: color-mix(in oklab, var(--siga-accent) 60%, #fff);
--fy-100: color-mix(in oklab, var(--siga-accent) 13%, #fff);
```

### Jerarquía de 3 Planos Tonales (dentro de `.siga-app-shell`)

| Nivel | Token | Radio | Uso |
| :--- | :--- | :--- | :--- |
| **Nivel 0 — Marco exterior** | `--background` (tinte sutil 4–5 % del acento sobre neutro frío `#eaecee` / `#090b0f`) | — | Lienzo exterior del viewport |
| **Nivel 1 — Contenedores estructurales** | `--muted` (`#f5f6f8` claro / `#10141b` oscuro) | `rounded-[26px]` | Sidebar, barra superior, lienzo principal `<main>`, sub-bandejas internas (`rounded-[14px]`) |
| **Nivel 2 — Tarjetas elevadas** | `--card` (`#fdfdfe` claro / `#161c26` oscuro) | `rounded-[20px]` | Tarjetas KPI, gráficas, listas, formularios, popovers (`shadow-[var(--fy-shadow)]`) |
| **Énfasis Hero / Swirl** | `.siga-hero` y `.siga-swirl` | `rounded-[20px]` | Primera tarjeta KPI destacada, tarjeta de acceso rápido al Aula Virtual o widgets de pulso |

### Presets Institucionales (y Soporte Hex Libre)

| Preset | Hex | Referencia |
| :--- | :--- | :--- |
| **Cobalto Andrés Bello** *(defecto)* | `#1c47c4` | Azul institucional oficial |
| **Laurel Bellista** | `#1d7347` | Verde laurel del escudo / referencia Fernly |
| **Esmeralda Orinoco** | `#0f766e` | Verde fluvial de Guayana |
| **Ámbar Guayana** | `#b1491d` | Terracota / dorado cálido |
| **Índigo Tecnológico** | `#4f46e5` | Mención Telemática |
| **Carmesí Institucional** | `#be123c` | Acento editorial cálido |
| **Personalizado** | Cualquier `#RRGGBB` | Elegido dinámicamente en Apariencia |

### Colores Semánticos Fijos (independientes del acento)

- **Éxito / Aprobado / Completado:** `--fy-text` sobre `--fy-soft` (o esmeralda `#15803d` / `#4ade80` en datos binarios de aprobación).
- **Alerta / En curso:** `--fy-amber` sobre `--fy-amber-bg` (`#b06d0a` / `#fdf3e2` claro; `#f0b45a` / `rgb(240 180 90 / .12)` oscuro).
- **Riesgo / Pendiente urgente / Destructivo:** `--fy-rose` sobre `--fy-rose-bg` (`#c23b3b` / `#fdeceb` claro; `#f39191` / `rgb(243 145 145 / .12)` oscuro).

---

## 3. Tipografía y Escala

- **Familia principal en `.siga-app-shell`:** `Plus Jakarta Sans` (`var(--font-jakarta)`), `15px` base, `line-height: 1.45`, `font-variant-numeric: tabular-nums` en toda cifra, nota, porcentaje y fecha.
- **Título de vista (`RiseTitle` / `AppViewHead`):** `30px` móvil → `34px` tablet → `38px` escritorio (`font-semibold leading-[1.1] tracking-[-0.035em]`).
- **Subtítulo de vista:** `15px`, `text-muted-foreground`, conciso en una sola línea cuando sea posible.
- **Título de tarjeta (`AppCardTitle`):** `18px`, `font-medium tracking-[-0.02em]`.
- **Cifras KPI (`AppStatCard`):** `40px` móvil → `48px` escritorio (`font-semibold leading-none tracking-[-0.04em] tabular-nums`).
- **Evitar:** etiquetas en MAYÚSCULAS excesivas sobre cada bloque, palabras en cursiva decorativa artificial dentro de encabezados o fuentes condensadas dentro del dashboard.

---

## 4. Arquitectura del Shell y Navegación Dual (`Sidebar` ↔ `Dock Inferior`)

El usuario puede alternar libremente y con animación fluida (`AnimatePresence` + `layout` spring) entre dos modos de navegación en escritorio (en móvil/tablet `<1024px` siempre se utiliza el Dock inferior flotante):

1. **Modo Barra Lateral (`sidebar`, defecto en escritorio):**
   - Panel izquierdo fijo `w-[224px] xl:w-[252px] rounded-[26px] bg-muted`, sin curvas SVG ni tracking de puntero.
   - Cabecera con escudo oficial + `S.I.G.A.` y rol.
   - Grupos `Menú` y `General` con **riel indicador activo vertical** (`5px` × `40px`, `rounded-r-md`, `bg-[var(--fy-700)]`) animado con `useAnimate`.
   - Tarjeta inferior `.siga-swirl` para salto directo al **Aula Virtual** (para roles autorizados).
2. **Modo Dock Inferior (`dock`, opcional en escritorio y estándar en móvil):**
   - Cápsula flotante centrada en la parte inferior (`rounded-full bg-card shadow-[var(--fy-pop)]`), con pastilla activa `.siga-primary` animada mediante `layoutId`.
   - En escritorio muestra los accesos directos del rol + botón `Más` si exceden el cupo + acceso rápido al Aula Virtual; en móvil muestra 3 accesos principales + hoja flotante `Más`.
3. **Barra Superior (`header`, `rounded-[26px] bg-muted`):**
   - Izquierda: buscador rápido de módulos y secciones (`rounded-full bg-card`, con navegación instantánea y cierre con `Escape`).
   - Derecha: botones circulares `bg-card` para alternar `Sidebar ↔ Dock` (escritorio), Tema Claro/Oscuro animado, Campana de Avisos con bandeja flotante `.siga-pop` y píldora de Perfil.

---

## 5. Catálogo de Primitivas Obligatorias (`src/components/dashboard/AppPrimitives.tsx`)

Antes de crear UI nueva en cualquier módulo de `(dashboard)`, reutiliza estas primitivas:

| Primitiva | Propósito |
| :--- | :--- |
| `AppViewHead` + `RiseTitle` | Cabecera de toda pantalla con título animado por carácter, subtítulo y acciones derechas |
| `AppMagneticButton` | Botones primarios (`.siga-primary`, `rounded-full`) y secundarios (`.siga-ghost`) con atracción magnética sutil en mouse |
| `AppCard` / `AppCardTitle` | Tarjeta elevada sólida (`rounded-[20px] bg-card p-[18px] sm:p-5 shadow-[var(--fy-shadow)]`) con entrada animada opcional |
| `AppStatCard` | Tarjeta KPI con variante `hero` (`.siga-hero` en la 1.ª tarjeta), botón circular `ArrowUpRight` que rota 45° en hover, `CountUp` y píldora de tendencia |
| `AppSegmented` | Selector de pestañas o filtros en cápsula (`rounded-full bg-card`) con píldora activa animada (`layoutId`) |
| `AppPillBarsChart` | Gráfico de barras verticales redondeadas con tramado diagonal `.siga-hatch` para pendientes y tooltip flotante `.siga-stem` |
| `AppProgressGauge` | Medidor semicircular SVG de avance (completado, en curso, pendiente tramado) con porcentaje `CountUp` central |
| `AppSwirlCard` | Tarjeta oscura atmosférica con anillos concéntricos CSS puros (cero canvas) para widgets de destaque o accesos directos |
| `AppChip` | Botón píldora compacto (`h-9 rounded-full`) para acciones secundarias dentro de tarjetas |
| `AppRadios` / `AppSwitch` | Controles accesibles (`radiogroup` / `switch`) para vistas de Configuración y Preferencias |

---

## 6. Reglas de Movimiento y Accesibilidad

- **Curvas oficiales:** `E_OUT = [0.22, 1, 0.36, 1]`, `E_P4 = [0.16, 1, 0.3, 1]`, `E_IN = [0.4, 0, 1, 1]`, `E_INOUT = [0.65, 0, 0.35, 1]`, y springs sin rebote excesivo (`{ type: "spring", bounce: 0, duration: 0.45 }`).
- **Accesibilidad obligatoria:** Envolver en `<MotionConfig reducedMotion="user">`, foco visible `.siga-focus` / `.siga-focus-in` en todo control interactivo, contraste AA sobre superficies claras/oscuras con cualquier acento, y soporte completo de teclado (`Tab`, `Escape`, flechas en tabs/radiogroups).

---

## 7. Checklist Rápido de Revisión UI

- [ ] ¿Cero clases `siga-glass-*` o `backdrop-blur` en tarjetas del dashboard?
- [ ] ¿Todos los colores de marca responden dinámicamente a `--siga-accent` sin hex fijos azules/verdes innecesarios?
- [ ] ¿Se conserva toda la data real, filtros, acciones, PDFs, QR e IA del módulo?
- [ ] ¿Funciona impecable tanto con **Barra lateral** como con **Dock inferior** en escritorio y móvil, en modo claro y oscuro?
- [ ] ¿Copy 100 % natural en español sin rutas crudas ni nombres técnicos?
