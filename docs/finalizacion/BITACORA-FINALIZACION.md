# Bitácora de Finalización — S.I.G.A.

**Institución:** Escuela Técnica Comercial (E.T.C.) "Andrés Bello" (Unare II, Ciudad Guayana / Puerto Ordaz · Código DEA `OD01340701`)  
**Documento hermano de decisiones históricas:** [../BITACORA.md](../BITACORA.md)  
**Índice de pendientes:** [README.md](./README.md)

Este archivo registra cronológicamente cada cambio, corrección y verificación realizada durante la recta final de **S.I.G.A.** hasta alcanzar el **100 %** de finalización.

---

## Resumen de Avance Actual

- **Avance global estimado:** **~94 %**
- **Última actualización:** `2026-12-27`
- **Fase activa:** **Fase 3 · Administración y Coordinaciones** *(Fases 1 y 2 completadas en código y pruebas automatizadas; PWA P1 adelantada)*

| Bloque / Sección | Avance inicial (`2026-12-27`) | Avance actual | Estado |
| :--- | :---: | :---: | :--- |
| **1. Portada, Rutas Públicas y Autenticación** | `95 %` | `100 %` | Completada *(QA manual pendiente)* |
| **2. Sección Alumnos (`1.1`–`1.15` vigentes)** | `98 %` | `100 %` | Completada *(QA manual pendiente)* |
| **3. Sección Docentes (`2.1`–`2.6` + PEST)** | `93 %` | `96 %` | Completada *(falta Lab `2.4` en Fase 4 y QA manual)* |
| **4. Administración y Coordinaciones (`3.1`–`3.7`)** | `97 %` | `97 %` | Siguiente fase |
| **5. Aula Virtual Unificada y Laboratorios (`04`)** | `72 %` | `72 %` | En espera (Tutor RAG y simuladores) |
| **6. Infraestructura Transversal (PWA, Cron, Tests)** | `85 %` | `92 %` | En progreso *(P1 PWA lista)* |
| **GLOBAL PONDERADO** | **~91 %** | **~94 %** | **Fases 1 y 2 cerradas** |

---

## Plantilla para Futuras Entradas

Copiar y completar este bloque al final de la sección **Registro Cronológico** (o arriba de las entradas anteriores si se prefiere orden descendente):

```markdown
### [YYYY-MM-DD] · <Bloque/Módulo> — <Título breve del cambio>

- **Objetivo:** Descripción corta del pendiente que se cerró.
- **Cambios realizados:**
  - Punto 1.
  - Punto 2.
- **Archivos afectados:**
  - `ruta/al/archivo.ts`
- **Verificación ejecutada:**
  - `npm run typecheck`: OK / Error
  - `npx eslint src`: OK / Error
  - Pruebas ejecutadas (unitarias / manuales).
- **Avance actualizado:** `<Bloque>`: `XX %` → `YY %` · **Global:** `AA %` → `BB %`
```

---

## Registro Cronológico

### [2026-12-27] · General — Auditoría inicial y creación del plan de finalización

- **Objetivo:** Auditar todos los módulos/secciones de S.I.G.A. frente a la documentación oficial, calcular el porcentaje real de finalización y crear la estructura de seguimiento en `docs/finalizacion/` sin modificar código fuente.
- **Cambios realizados:**
  - Auditoría completa de `src/app`, `src/features`, `src/components`, `src/lib`, `neon/migrations/` (`00001`–`00044`) y `neon/functions/`.
  - Verificación puntual de rutas públicas, `src/proxy.ts`, flujo de login (`SigaLoginForm`, `SigaCredentialsFields`, `client.ts`, `/api/auth/*`), rutas `/sentry-test`, `proyectos/page.tsx`, `/api/ai/tutor/route.ts` y `MentionLabWorkspaceView.tsx`.
  - Creación de la carpeta `docs/finalizacion/` con 5 documentos de pendientes por bloque (`01` a `05`), índice maestro (`README.md`) y esta bitácora viva (`BITACORA-FINALIZACION.md`).
  - Definición de **Fase 1 · Portada, Rutas Públicas y Autenticación** como primer bloque a ejecutar cuando el usuario autorice modificar código.
- **Archivos afectados:**
  - `docs/finalizacion/README.md` (nuevo)
  - `docs/finalizacion/BITACORA-FINALIZACION.md` (nuevo)
  - `docs/finalizacion/01-PORTADA-RUTAS-PUBLICAS-Y-AUTH.md` (nuevo)
  - `docs/finalizacion/02-ALUMNOS-Y-DOCENTES.md` (nuevo)
  - `docs/finalizacion/03-ADMINISTRACION-Y-COORDINACIONES.md` (nuevo)
  - `docs/finalizacion/04-AULA-VIRTUAL-Y-LABORATORIOS.md` (nuevo)
  - `docs/finalizacion/05-INFRAESTRUCTURA-PWA-Y-CALIDAD.md` (nuevo)
- **Verificación ejecutada:**
  - Verificación de archivos creados en `docs/finalizacion/` y `git status` confirmando cero modificaciones en `src/`, `neon/` ni configuración del proyecto.
- **Avance actualizado:** Sin cambios de código · **Global:** **~91 %**

### [2026-12-27] · Bloque 1 (Portada, Rutas Públicas y Autenticación) — Cierre de Fase 1

- **Objetivo:** Llevar el Bloque 1 del `95 %` al `100 %` cerrando los 7 puntos de [01-PORTADA-RUTAS-PUBLICAS-Y-AUTH.md](./01-PORTADA-RUTAS-PUBLICAS-Y-AUTH.md).
- **Cambios realizados:**
  - **Proxy (`src/proxy.ts`):** Reemplazado `"/representante"` por `"/proyectos"` en `PROTECTED_DASHBOARD_PREFIXES` y preservada la query string original (`pathname + search`) en `?next=...`.
  - **Validación y propagación segura de `?next=`:** Añadido `next` opcional a `loginCredentialsSchema`, creado `resolveSafePostLoginRedirect` (anti-bucle, RBAC por rol y restricciones `provisional_cedula`) y propagado `next` en `/`, `/login`, `SigaBaselineLanding`, `SigaLoginForm`, `SigaCredentialsFields`, `startGoogleWorkspaceOAuth` y `POST /api/auth/login`.
  - **Redirección en `/login` con sesión activa:** `/login` valida sesión en servidor y redirige automáticamente al destino permitido o al inicio del rol cuando no hay `auth_error`.
  - **Acceso biométrico Passkey *fail-closed*:** Agregado `signInWithInstitutionalPasskey`, nuevo Route Handler `POST /api/auth/passkey-verify` (rate limit, `verifyPreEnrolledAccess` y revocación inmediata `signOutServerSession()` ante rechazo) y botón discreto **«Ingresar con llave biométrica»** en `SigaLoginForm.tsx` cuando el navegador soporta WebAuthn.
  - **Privacidad IndexedDB K12:** Agregado `"siga_study_zone_v1"` a `USER_INDEXED_DB_NAMES` en `src/lib/auth/client.ts`.
  - **Higiene SEO K12:** Creados `src/app/robots.ts` (bloqueando rutas privadas, `/api/`, `/login`, `/evaluar-pasantia`, `/sentry-test` y `/portafolio` por privacidad K12) y `src/app/sitemap.ts` (solo `/`, `/legal`, `/legal/en`, `/verificar`).
  - **Diagnóstico Sentry (P7):** Conservadas protegidas `/sentry-test` y `/api/sentry-test` (Opción A: `404` en producción sin `ALLOW_SENTRY_TEST=true`, rol `direccion` y rate limit).
  - **Pruebas:** Añadidos casos para `loginCredentialsSchema` con `next`, `resolveSafePostLoginRedirect`, cobertura de `/proyectos` y actualizada aserción obsoleta de `/representante` en `security-hardening.test.ts`.
- **Archivos afectados:**
  - `src/proxy.ts`
  - `src/lib/validators/auth.ts`
  - `src/lib/auth/verification.ts`
  - `src/lib/auth/client.ts`
  - `src/lib/auth/passkeys.ts`
  - `src/app/api/auth/login/route.ts`
  - `src/app/api/auth/passkey-verify/route.ts` *(nuevo)*
  - `src/app/login/page.tsx`
  - `src/app/(landing)/page.tsx`
  - `src/components/landing/SigaBaselineLanding.tsx`
  - `src/components/auth/SigaCredentialsFields.tsx`
  - `src/components/auth/SigaLoginForm.tsx`
  - `src/app/robots.ts` *(nuevo)*
  - `src/app/sitemap.ts` *(nuevo)*
  - `src/lib/security/__tests__/security-hardening.test.ts`
  - `docs/finalizacion/01-PORTADA-RUTAS-PUBLICAS-Y-AUTH.md`
  - `docs/finalizacion/README.md`
  - `docs/finalizacion/BITACORA-FINALIZACION.md`
- **Verificación ejecutada:**
  - `npm run typecheck`: OK (0 errores).
  - `npx eslint src`: OK (0 errores; 53 warnings preexistentes en el repo, 2 preexistentes en `SigaLoginForm.tsx` y `SigaBaselineLanding.tsx`).
  - `npx tsx --test src/lib/auth/__tests__/rbac.test.ts src/lib/security/__tests__/security-hardening.test.ts`: OK (**13 pass / 0 fail**).
- **Avance actualizado:** `Portada, Rutas Públicas y Autenticación`: `95 %` → `100 %` · **Global:** `~91 %` → `~92 %`

### [2026-12-27] · Gobernanza de Desarrollo — Bitácora obligatoria en `siga-feature-development`

- **Objetivo:** Asegurar que todo cambio futuro realizado en S.I.G.A. quede registrado obligatoriamente en la bitácora de finalización.
- **Cambios realizados:**
  - Añadido el punto `11` en la Sección 2 de `.agents/skills/siga-feature-development/SKILL.md` exigiendo el registro cronológico de cada cambio en `docs/finalizacion/BITACORA-FINALIZACION.md` y la actualización de checkboxes/resúmenes en `docs/finalizacion/`.
  - Añadido el ítem correspondiente al checklist final de la Sección 5 de la misma skill.
- **Archivos afectados:**
  - `.agents/skills/siga-feature-development/SKILL.md`
  - `docs/finalizacion/BITACORA-FINALIZACION.md`
- **Verificación ejecutada:**
  - `git diff .agents/skills/siga-feature-development/SKILL.md` revisado para confirmar formato limpio sin alterar contenido existente.
- **Avance actualizado:** Sin cambios de porcentaje · **Global:** **~92 %**

### [2026-12-27] · Bloques 2, 3 y 6-P1 (Alumnos, Docentes y PWA) — Cierre de Fase 2

- **Objetivo:** Completar los pendientes de [02-ALUMNOS-Y-DOCENTES.md](./02-ALUMNOS-Y-DOCENTES.md) aplicando **Opción A** en ambos puntos (adelantar capa PWA blindada K12 y formalizar polling inteligente con refresco al reconectar), corregir los 2 bugs reales del escáner Carnet QR y añadir pruebas unitarias para Docente.
- **Cambios realizados:**
  - **Escáner Carnet QR multi-navegador (`DocenteAsistenciaView.tsx` + `jsqr`):** Instalado `jsqr` (JS puro con tipos incluidos) cargado dinámicamente solo cuando `BarcodeDetector` nativo no existe o no soporta `qr_code` (Safari/Firefox). Corregidos 2 bugs reales: `<video ref={videoRef}>` se mantiene montado siempre dentro del modal (evitando `srcObject` nulo) y `processQrTokenRef` evita reiniciar la cámara por cada escaneo. Corregido además cleanup de `videoElAtStart` (0 warnings ESLint).
  - **Capa PWA blindada K12 (P1 de Fase 5 adelantado):** Creados `src/app/manifest.ts`, `public/sw.js` (*Cache-First* para estáticos inmutables, *Network-First* solo para `/estudiante/estudio`, `/estudiante/cartelera` y `/docente/asistencia`, exclusión estricta de `/control-estudios/orientacion`, `/api/`, `/login`, `/sentry-test`, `/evaluar-pasantia` y `?_rsc=`) y `src/components/pwa/PwaServiceWorkerRegister.tsx` (activo solo en producción) montado en `src/app/layout.tsx`. Añadida purga `SIGA_CLEAR_USER_CACHES` y borrado de `siga-offline-pages-v1` al cerrar sesión en `src/lib/auth/client.ts`.
  - **Notificaciones (`NotificationsProvider.tsx`):** Formalizado el polling inteligente (60 s + visibilidad) sobre Neon Serverless y agregado listener `window.addEventListener("online", ...)` para refrescar al instante al recuperar conexión.
  - **Esquemas puros y pruebas Docente:** Extraídos todos los esquemas Zod y helpers de reglas académicas a `src/features/docente/docente-schemas.ts` (re-exportando tipos desde `docente-actions.ts`) y creada la suite `src/features/docente/__tests__/docente.test.ts` (planificación 100 %, escalas MPPE `1–20`/`A–E`, reservas audiovisuales, asistencia/diario/QR y sanitización de errores).
- **Archivos afectados:**
  - `package.json`, `package-lock.json` (`jsqr`)
  - `src/features/docente/components/DocenteAsistenciaView.tsx`
  - `src/app/manifest.ts` *(nuevo)*
  - `public/sw.js` *(nuevo)*
  - `src/components/pwa/PwaServiceWorkerRegister.tsx` *(nuevo)*
  - `src/app/layout.tsx`
  - `src/lib/auth/client.ts`
  - `src/components/shared/NotificationsProvider.tsx`
  - `src/features/docente/docente-schemas.ts` *(nuevo)*
  - `src/features/docente/docente-actions.ts`
  - `src/features/docente/__tests__/docente.test.ts` *(nuevo)*
  - `docs/finalizacion/02-ALUMNOS-Y-DOCENTES.md`
  - `docs/finalizacion/03-ADMINISTRACION-Y-COORDINACIONES.md`
  - `docs/finalizacion/05-INFRAESTRUCTURA-PWA-Y-CALIDAD.md`
  - `docs/finalizacion/README.md`
  - `docs/finalizacion/BITACORA-FINALIZACION.md`
- **Verificación ejecutada:**
  - `npm run typecheck`: OK (0 errores).
  - `npx eslint src`: OK (0 errores; 0 warnings en todos los archivos creados/modificados de Fase 2).
  - `npx tsx --test` (8 suites: `docente`, `estudiante`, `estudio`, `proyectos`, `portafolio`, `pasantias`, `rbac`, `security-hardening`): **56 pass / 1 fail**. El único fallo es **preexistente** en `src/features/proyectos/__tests__/projects.test.ts:239` (`coordinador_mencion` vs `/docente/proyectos`, desalineado con `src/lib/auth/rbac.ts`), registrado para atenderse en Fase 3.
- **Avance actualizado:** `Alumnos`: `98 %` → `100 %` · `Docentes`: `93 %` → `96 %` · `Infraestructura`: `85 %` → `92 %` · **Global:** `~92 %` → `~94 %`

### [2026-12-27] · UI Global (Pantalla de Carga) — Rediseño geométrico propio de S.I.G.A.

- **Objetivo:** Reemplazar el antiguo círculo giratorio de `SigaGlobalLoader` por una animación geométrica distintiva de la E.T.C. "Andrés Bello" con formas que ruedan y mezclan sus colores entre sí.
- **Cambios realizados:**
  - Rediseñado `src/components/ui/ai-loader.tsx` (Server Component puro, manteniendo firma y exportaciones compatibles) con cuadrado redondeado cobalto (`--siga-accent`), triángulo verde laurel, forma morfológica dorado Guayana (círculo ↔ rombo redondeado), núcleo prismático central en la fusión, marco fino rotativo, sombra elástica inferior, tipografía animada suavemente y 3 micro-figuras de acento representando las 3 menciones.
  - Reemplazada la sección 10 de `src/app/globals.css` (`loaderCircle`/`loaderLetter`) por los keyframes `sigaGeo*`, mezcla cromática real por figura (`mix-blend-mode: multiply` en claro / `screen` en oscuro con `isolation: isolate` en `.siga-geo-blend`) y composición estática equilibrada en `@media (prefers-reduced-motion: reduce)`, preservando `.animate-siga-loader-autohide` por retrocompatibilidad.
- **Archivos afectados:**
  - `src/components/ui/ai-loader.tsx`
  - `src/app/globals.css`
  - `docs/finalizacion/BITACORA-FINALIZACION.md`
- **Verificación ejecutada:**
  - Ninguna verificación ejecutada (`typecheck`, `eslint`, tests ni `build`), según indicación expresa del usuario debido a trabajo concurrente de otro agente en el repositorio.
- **Avance actualizado:** Mejora visual transversal · **Global:** **~94 %**

### [2026-12-27] · UI Global (Pantalla de Carga) — Ajuste minimalista estilo Luma Spin

- **Objetivo:** Simplificar `SigaGlobalLoader` al estilo minimalista **Luma Spin** solicitado por el usuario, sin subtítulos ni adornos adicionales, mostrando únicamente la animación y `S.I.G.A`.
- **Cambios realizados:**
  - Actualizado `src/components/ui/ai-loader.tsx` como Server Component puro (sin `<style jsx>` ni `"use client"`), manteniendo firmas/exportaciones compatibles, con el cuadrado de `65px` y dos trazos animados en paralelo más el texto `S.I.G.A`.
  - Reemplazada la sección 10 de `src/app/globals.css` (`sigaGeo*`) por `@keyframes sigaLumaSpin` (con `87.5%: inset: 0 0 35px 0;` fiel a la referencia), `.animate-siga-luma`, `.animate-siga-luma-delay` y soporte `prefers-reduced-motion`.
- **Archivos afectados:**
  - `src/components/ui/ai-loader.tsx`
  - `src/app/globals.css`
  - `docs/finalizacion/BITACORA-FINALIZACION.md`
- **Verificación ejecutada:**
  - Ninguna verificación ejecutada por solicitud del usuario debido a trabajo concurrente de otro agente.
- **Avance actualizado:** Mejora visual transversal · **Global:** **~94 %**

### [2026-12-27] · Bloque 1 (Portada / Landing) — Rediseño atmosférico estilo cielo vivo, selector lateral de momento del día y footer ilustrado de Ciudad Guayana

- **Objetivo:** Rediseñar la portada de S.I.G.A. inspirada en las animaciones atmosféricas y fluidez de `air.inc` (sin copia exacta), conservando el carrusel 3D (`SponsorWarpCarousel`), el acceso minimalista directo en portada y reemplazando el footer por un paisaje ilustrado y animado de Ciudad Guayana junto a un selector lateral de Amanecer, Día, Tarde y Noche.
- **Cambios realizados:**
  - **Cielo vivo persistente (`LivingSkyCanvas.tsx` + `time-of-day.ts`):** Shader WebGL ligero de pantalla completa con nubes volumétricas, halo solar/lunar, estrellas nocturnas, paralaje con scroll/cursor y transición suave entre **Amanecer**, **Día**, **Tarde** y **Noche** (sin parpadeo negro al redimensionar y con soporte `prefers-reduced-motion`).
  - **Selector lateral derecho (`TimeOfDaySwitcher.tsx`):** Dock vertical flotante en el borde derecho con píldora activa animada mediante `motion/react`, tooltips, navegación por teclado (`radiogroup`) y sincronización bidireccional con `ThemeToggle` y `localStorage`.
  - **Portada reestructurada (`SigaBaselineLanding.tsx` + `siga-landing-data.ts` + `globals.css`):** Emblema escultórico de cinta de vidrio en Hero, acceso directo intacto (`Ingresar con Google` + despliegue in-place `Usar correo y contraseña` con `SigaCredentialsFields`), escenario 3D flotante interactivo por rol con barra de pestañas y auto-avance de 5s, manifiesto tipográfico monumental ligado al scroll, galería visual interactiva de las 3 menciones reales (`Telemática`, `Aduanas`, `Turismo`) con fotos del plantel, Bento traslúcido sobre las nubes, 3 capítulos gigantes (`REGISTRA`, `ACOMPAÑA`, `CERTIFICA`), banda de métricas institucionales reales con conteo animado y conservación íntegra de `SponsorWarpCarousel` armonizado al momento del día.
  - **Footer ilustrado y animado de Ciudad Guayana (`CiudadGuayanaFooter.tsx` + `public/images/institucion/ciudad-guayana-footer.jpg`):** Ilustración panorámica estilo acuarela/gouache generada con IA (Parque La Llovizna, araguaneyes en flor, Puente Orinoquia, confluencia Orinoco–Caroní y perfil de Puerto Ordaz) fusionada suavemente con el cielo vivo, iluminación adaptable por momento del día, canvas animado (destellos del río, neblina de las cascadas, guacamayas en vuelo, pétalos dorados de araguaney o luciérnagas y luces nocturnas del puente/ciudad) y wordmark escultórico traslúcido `S.I.G.A.` con paralaje.
  - **Pruebas unitarias (`landing-config.test.ts`):** Validación de los 4 perfiles de momento del día, existencia en disco de los activos de portada y ausencia de jerga técnica en el copy visible.
- **Archivos afectados:**
  - `src/components/landing/time-of-day.ts` *(nuevo)*
  - `src/components/landing/LivingSkyCanvas.tsx` *(nuevo)*
  - `src/components/landing/TimeOfDaySwitcher.tsx` *(nuevo)*
  - `src/components/landing/CiudadGuayanaFooter.tsx` *(nuevo)*
  - `src/components/landing/__tests__/landing-config.test.ts` *(nuevo)*
  - `public/images/institucion/ciudad-guayana-footer.jpg` *(nuevo)*
  - `src/components/landing/SigaBaselineLanding.tsx`
  - `src/components/landing/siga-landing-data.ts`
  - `src/app/globals.css`
  - `docs/finalizacion/BITACORA-FINALIZACION.md`
- **Verificación ejecutada:**
  - `npm run typecheck`: OK (0 errores).
  - `npx eslint src`: OK (0 errores; 0 warnings en todos los archivos nuevos y modificados de landing).
  - `npx tsx --test src/components/landing/__tests__/landing-config.test.ts src/lib/auth/__tests__/rbac.test.ts src/lib/security/__tests__/security-hardening.test.ts`: OK (**16 pass / 0 fail**).
  - `npm run build`: OK (compilación y generación de 80 rutas sin errores).
- **Avance actualizado:** `Portada, Rutas Públicas y Autenticación`: `100 %` *(rediseño atmosférico completado; QA visual en navegador pendiente)* · **Global:** **~94 %**

### [2026-12-27] · Infraestructura — Consultas en vivo con Neon Realtime (beta)

- **Objetivo:** Habilitar Neon Realtime en la rama `development`, añadir una consulta SQL en vivo sellada en servidor y un cliente suscrito con el SDK oficial, y demostrar la recepción de un cambio real.
- **Cambios realizados:**
  - Vinculado el proyecto y habilitado Realtime (`preview.realtime` con orígenes `http://localhost:3000` y `http://127.0.0.1:3000`) mediante `neon init`, `neon config add realtime` y `neon deploy --env .env.local`; `neon env pull --service postgres --service realtime` actualizó `DATABASE_URL`, `NEON_REALTIME_URL` y `NEON_REALTIME_SECRET` en `.env.local` (sin exponer secretos).
  - Creada la migración `00045_neon_realtime_demo_messages.sql` con la tabla `public.realtime_demo_messages` (PK `id`, índice por `created_at`, sin RLS por requisito de Realtime beta).
  - Añadida la consulta sellada en servidor en `src/lib/neon/realtime.ts` (Raw SQL con `createRealtime().seal()`, secreto solo en servidor) y las rutas `POST /api/realtime-demo/live` (renovación del sello, `Cache-Control: private, no-store`) y `POST /api/realtime-demo/messages` (validación Zod e inserción que retorna `txid`).
  - Creada la vista `/realtime-demo` con `RealtimeProvider` + `useLiveQuery` (`@neon/realtime/client` y `@neon/realtime-react`) para altas y actualizaciones en vivo.
  - Añadido `npm run realtime:verify` (`scripts/realtime/verify-live-query.mjs`) que sella la consulta vía API, se suscribe con el SDK cliente, inserta una fila y verifica la recepción del cambio y su `txid`.
- **Archivos afectados:**
  - `package.json`, `package-lock.json` (`@neon/realtime`, `@neon/realtime-react`, `@neon/env`)
  - `neon.ts`
  - `neon/migrations/00045_neon_realtime_demo_messages.sql` *(nuevo)*
  - `.env.example`
  - `src/lib/neon/realtime.ts` *(nuevo)*
  - `src/features/realtime-demo/RealtimeDemoView.tsx` *(nuevo)*
  - `src/features/realtime-demo/types.ts` *(nuevo)*
  - `src/app/realtime-demo/page.tsx` *(nuevo)*
  - `src/app/api/realtime-demo/live/route.ts` *(nuevo)*
  - `src/app/api/realtime-demo/messages/route.ts` *(nuevo)*
  - `scripts/realtime/verify-live-query.mjs` *(nuevo)*
  - `src/types/database.types.ts`
  - `docs/finalizacion/BITACORA-FINALIZACION.md`
- **Verificación ejecutada:**
  - `npm run typecheck`: OK (0 errores).
  - `npx eslint src`: OK (0 errores; sin hallazgos en los archivos nuevos).
  - `npm run db:migrate`: aplicada `00045_neon_realtime_demo_messages.sql`.
  - `npm run realtime:verify`: OK — la fila insertada llegó al suscriptor en vivo (`onUpdate changes: upsert, move`, `txidConfirmadoEnLote: true`).
  - `GET /realtime-demo`: 200; `POST /api/realtime-demo/live`: 200 con fingerprint estable; `POST /api/realtime-demo/messages` con cuerpo vacío: 400.
- **Avance actualizado:** Sin cambio de porcentaje (infraestructura Realtime beta) · **Global:** **~94 %**

### [2026-12-27] · Portada `/` — Auditoría visual en navegador y correcciones de LCP, proyección del footer, responsividad y accesibilidad

- **Objetivo:** Verificar en navegador real (escritorio `1440×900`, portátil `1280×800`, móvil `375×812` y `prefers-reduced-motion: reduce`) el rediseño atmosférico de la portada y corregir cada defecto detectado.
- **Cambios realizados:**
  - **Visibilidad inmediata del Hero (LCP):** Eliminado el bloqueo inicial de `opacity: 0` dependiente de hidratación JS (`heroReady`) en `#hero-title`, subtítulo y botones de acceso; reemplazado por animaciones CSS puras (`.siga-hero-clip-in`, `.siga-hero-fade-in`) y montaje diferido de `SponsorWarpCarousel` por `IntersectionObserver` (`rootMargin: 650px`) para no competir con el primer pintado.
  - **Proyección exacta en `CiudadGuayanaFooter`:** Añadida la función pura y testeada `projectCoverBottomPoint(...)` en `time-of-day.ts` para alinear con precisión de píxel las balizas del Puente Orinoquia, luces de Puerto Ordaz, bruma de La Llovizna y destellos del río Caroní–Orinoco bajo `object-cover object-bottom` + `scale(1.03)` + paralaje en cualquier relación de aspecto, descartando puntos fuera de encuadre en móvil. Migrado el paralaje de `useState` a `useRef` para evitar re-renders continuos.
  - **Responsividad sin solapamientos en `TimeOfDaySwitcher`:** Conservado como selector lateral vertical derecho en escritorio (`xl:`) y adaptado a barra flotante horizontal inferior centrada en móvil/tablet (`< xl`) con resguardo inferior en el footer (`pb-20 xl:pb-10`) y `#aliados` alineado a `max-w-6xl`.
  - **Persistencia `ThemeToggle` ↔ `TimeOfDaySwitcher`:** Sincronizado `siga-landing-tod` en `localStorage` cuando el usuario alterna modo oscuro/claro desde el encabezado.
  - **Movimiento reducido (`prefers-reduced-motion: reduce`) y contraste:** Desactivadas las transformaciones de scroll en `MonumentalSkyStatement` y `PillarChapterBlock` (`.siga-rm-static`), la inclinación 3D del escenario y el paralaje del footer; reforzado el contraste del encabezado al hacer scroll (`bg-[#061128]/58`) y de la opción «Usar correo y contraseña».
- **Archivos afectados:**
  - `src/components/landing/time-of-day.ts`
  - `src/components/landing/CiudadGuayanaFooter.tsx`
  - `src/components/landing/TimeOfDaySwitcher.tsx`
  - `src/components/landing/SigaBaselineLanding.tsx`
  - `src/app/globals.css`
  - `src/components/landing/__tests__/landing-config.test.ts`
  - `docs/finalizacion/BITACORA-FINALIZACION.md`
- **Verificación ejecutada:**
  - `npm run typecheck`: OK (0 errores).
  - `npx eslint src`: OK (0 errores; 0 warnings en todos los archivos de landing).
  - `npx tsx --test src/components/landing/__tests__/landing-config.test.ts src/lib/auth/__tests__/rbac.test.ts src/lib/security/__tests__/security-hardening.test.ts`: OK (**17 pass / 0 fail**).
  - `npm run build`: OK (80/80 rutas generadas).
  - Auditoría Playwright + capturas visuales en `1440×900`, `1280×800`, `375×812` y `prefers-reduced-motion: reduce`: 0 errores de consola/red, Hero visible inmediatamente en móvil, 0 solapamientos del selector, balizas y luces alineadas sobre el Puente Orinoquia y Puerto Ordaz, persistencia verificada tras recarga y cumplimiento estricto de `prefers-reduced-motion`.
- **Avance actualizado:** `Portada, Rutas Públicas y Autenticación`: `100 %` *(QA visual y funcional en navegador completado)* · **Global:** **~94 %**

### [2026-12-27] · Portada `/` — Logotipo escrito caligráfico único (`SIGA / E.T.C. Andrés Bello`) en apertura, encabezado y cierre

- **Objetivo:** Reemplazar la escultura tubular de vidrio por un logotipo escrito caligráfico único (`SIGA` + subtítulo `E.T.C. Andrés Bello`) que se traza en grande en la apertura, se traslada y acopla idéntico en el centro del encabezado, dispara la formación central del escenario 3D y reaparece con revelación en perspectiva sobre el paisaje animado de Ciudad Guayana.
- **Cambios realizados:**
  - Creado `src/components/landing/SigaWrittenLogo.tsx` (8 trazos caligráficos SVG `S`, `I`, `G`, `A` + rúbrica + subtítulo `E.T.C. Andrés Bello` dentro del mismo `viewBox="0 0 380 148"`, helper puro `computeWrittenDockTransform`, componente `SigaWrittenLogo` reutilizable e intro `SigaWrittenIntro` con skip por scroll y soporte de `prefers-reduced-motion`).
  - Eliminado `src/components/landing/SigaGlassIntro.tsx` (escultura WebGL tipo globo).
  - Actualizado `src/components/landing/SigaBaselineLanding.tsx` para centrar exactamente el mismo `<SigaWrittenLogo />` en el encabezado en escritorio y móvil (`grid-cols-[2.5rem_1fr_2.5rem]`), sincronizar los retardos del titular/acceso/escenario con la llegada del logotipo (`2020ms`–`2620ms`), corregir la advertencia `react-hooks/set-state-in-effect` y evitar retrasos al cambiar de pestaña tras terminar la apertura (`introFinished`).
  - Actualizado `src/components/landing/CiudadGuayanaFooter.tsx` para mostrar el mismo `<SigaWrittenLogo />` con revelación 3D en perspectiva sobre el horizonte ilustrado de Ciudad Guayana.
  - Simplificada la transición `.siga-header-brand-dock` en `src/app/globals.css` a un fundido puro de opacidad (`140ms ease-out`) para un acople sin saltos.
  - Actualizadas las pruebas unitarias en `src/components/landing/__tests__/landing-config.test.ts` validando los 8 trazos y `computeWrittenDockTransform` en escritorio y móvil.
- **Archivos afectados:**
  - `src/components/landing/SigaWrittenLogo.tsx` *(nuevo)*
  - `src/components/landing/SigaGlassIntro.tsx` *(eliminado)*
  - `src/components/landing/SigaBaselineLanding.tsx`
  - `src/components/landing/CiudadGuayanaFooter.tsx`
  - `src/app/globals.css`
  - `src/components/landing/__tests__/landing-config.test.ts`
  - `docs/finalizacion/BITACORA-FINALIZACION.md`
- **Verificación ejecutada:**
  - `npm run typecheck`: OK (0 errores).
  - `npx eslint "src/components/landing" "src/app/(landing)"`: OK (0 errores; 0 warnings en archivos nuevos/modificados; 1 warning preexistente en `SponsorWarpCarousel.tsx`).
  - `npx tsx --test src/components/landing/__tests__/landing-config.test.ts`: OK (**5 pass / 0 fail**).
  - `npm run build`: OK (80/80 rutas generadas).
  - Capturas en Chrome headless (puerto temporal `3124`, cerrado al finalizar): `desktopHeader` y `mobileHeader` centrados al píxel (`headerCenterDiff: 0`, `opacity: "1"`), 0 errores de consola o página, apertura escrita verificada y formación central del escenario 3D confirmada.
- **Avance actualizado:** `Portada, Rutas Públicas y Autenticación`: `100 %` · **Global:** **~94 %**

### [2026-12-27] · Portada `/` — Limpieza del footer, pista horizontal `REGISTRA → ACOMPAÑA → CERTIFICA` y compactación vertical

- **Objetivo:** Retirar la etiqueta de ubicación del footer, eliminar los tres globitos superiores en la sección de pilares, convertir `REGISTRA / ACOMPAÑA / CERTIFICA` en un recorrido horizontal fijado de derecha a izquierda al hacer scroll y acortar la altura total de la portada.
- **Cambios realizados:**
  - `src/components/landing/CiudadGuayanaFooter.tsx`: eliminada la píldora `Unare II · Ciudad Guayana, Estado Bolívar` y el import no usado de `MapPin`; compactada la altura del footer (`min-h-[520px] sm:min-h-[580px]`, paddings más ajustados).
  - `src/components/landing/SigaBaselineLanding.tsx`: sustituido `PillarChapterBlock` por `HorizontalPillarTrack` + `HorizontalPillarSlide` (sección `sticky` de `215svh` que desliza `REGISTRA → ACOMPAÑA → CERTIFICA` de derecha a izquierda con `translateX(0% -> -66.6667%)` y una línea de progreso mínima, sin globitos ni puntos de color, con fallback estático de 3 columnas bajo `prefers-reduced-motion`). Corregidos los rangos de entrada de `useTransform` para mantenerse estrictamente crecientes en `[0, 1]` y evitar errores de WAAPI ScrollTimeline (`Offsets must be monotonically non-decreasing`).
  - Compactados los paddings verticales del Hero, manifiesto monumental, menciones, bento, métricas, aliados (carrusel `430px`), tarjeta de acceso final y footer.
- **Archivos afectados:**
  - `src/components/landing/CiudadGuayanaFooter.tsx`
  - `src/components/landing/SigaBaselineLanding.tsx`
  - `docs/finalizacion/BITACORA-FINALIZACION.md`
- **Verificación ejecutada:**
  - `npm run typecheck`: OK (0 errores).
  - `npx eslint "src/components/landing" "src/app/(landing)"`: OK (0 errores; 0 warnings en archivos modificados; 1 warning preexistente en `SponsorWarpCarousel.tsx`).
  - `npx tsx --test src/components/landing/__tests__/landing-config.test.ts`: OK (**5 pass / 0 fail**).
  - `npm run build`: OK (80/80 rutas generadas).
  - Playwright + capturas en Chrome headless (puerto temporal `3124`, cerrado al terminar): altura total reducida de `8716px` a `8170px`; `0` globitos/píldoras presentes en DOM; `stickyTop: 0`; desplazamiento horizontal verificado (`0%` → `-33.24%` → `-66.54%`); `0` errores de consola/página; capturas revisadas visualmente.
- **Avance actualizado:** `Portada, Rutas Públicas y Autenticación`: `100 %` · **Global:** **~94 %**
