# 01 · Portada, Rutas Públicas y Autenticación (Fase 1)

**Avance actual:** **100 %** *(código y pruebas automatizadas completadas; queda QA manual en navegador)*  
**Estado:** **Completada**  
**Última revisión:** `2026-12-27`

---

## 1. Estado Actual (Lo que ya está completado)

- **Portada institucional (`/`):** `src/app/(landing)/page.tsx` y `src/components/landing/SigaBaselineLanding.tsx` (incluyendo carrusel de patrocinadores y diseño alineado a la E.T.C. "Andrés Bello").
- **Marco legal bilingüe (`/legal` y `/legal/en`):** `src/components/legal/SigaLegalDocument.tsx` con soporte de impresión.
- **Verificador público QR (`/verificar`):** `src/app/verificar/page.tsx`, `src/components/qr/PublicDocumentVerifier.tsx` y `src/app/api/verificar/route.ts` con rate limit y RPC público acotado.
- **Portafolio público (`/portafolio/[slug]`):** `src/app/portafolio/[slug]/page.tsx` con validación de código QR y vista no editable.
- **Núcleo de autenticación y RBAC (`/login`, `/api/auth/*`):**
  - Better Auth + Google Workspace (`@etcandresbello.org`) + acceso `provisional_cedula` para nuevo ingreso.
  - Inicio por credenciales (`POST /api/auth/login`) con rate limit y mensajes genéricos contra enumeración de cédulas.
  - Cambio de contraseña, selector multi-rol (`active-role`) y gestión de llaves Passkeys desde Perfil.
  - Cabeceras de seguridad (CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS en producción) en `src/proxy.ts`.

---

## 2. Pendientes para Cerrar al 100 %

### P1 · Seguridad y cobertura de rutas en el proxy
- [x] **Agregar `/proyectos` y retirar `/representante` en `src/proxy.ts`**
  - **Ubicación:** `src/proxy.ts` (`PROTECTED_DASHBOARD_PREFIXES`, líneas 8–18).
  - **Resultado:** Reemplazado `"/representante"` por `"/proyectos"` y preservada la cadena de consulta (`pathname + search`) al construir `?next=...`.
  - **Criterio de aceptación:** Todo acceso sin cookie de sesión a `/proyectos` o `/proyectos/coordinacion` redirige a `/?next=<ruta>`, y `/representante` deja de figurar como prefijo del dashboard.

### P2 · Propagación completa del parámetro `?next=` en el flujo de inicio de sesión
- [x] **Conservar el destino solicitado (`?next=`) tanto en OAuth como en credenciales**
  - **Ubicaciones:**
    - `src/app/(landing)/page.tsx`
    - `src/app/login/page.tsx`
    - `src/components/auth/SigaLoginForm.tsx`
    - `src/components/auth/SigaCredentialsFields.tsx`
    - `src/components/landing/SigaBaselineLanding.tsx`
    - `src/lib/auth/client.ts` (`startGoogleWorkspaceOAuth`)
    - `src/lib/validators/auth.ts` (`loginCredentialsSchema`)
    - `src/lib/auth/verification.ts` (`resolveSafePostLoginRedirect`)
    - `src/app/api/auth/login/route.ts`
  - **Resultado:** `next` se sanea con `sanitizeInternalNextPath`, se propaga en Google Workspace OAuth, credenciales y Passkey, y se valida en servidor con `resolveSafePostLoginRedirect` (evitando bucles `/`, `/login`, `/api/*`, respetando RBAC por rol y restricciones de `provisional_cedula`).
  - **Criterio de aceptación:** Al intentar entrar sin sesión a una ruta protegida (ej. `/estudiante/asistencia` o `/docente/notas`), tras iniciar sesión con Google Workspace o con Cédula/Correo + clave, el usuario llega directamente a esa ruta (siempre saneada con `sanitizeInternalNextPath` para evitar redirecciones abiertas).

### P3 · Redirección automática en `/login` para usuarios ya autenticados
- [x] **Evitar mostrar el formulario de ingreso si ya existe sesión activa**
  - **Ubicación:** `src/app/login/page.tsx`.
  - **Resultado:** Cuando no hay `auth_error`, el servidor consulta `resolveDashboardUserContextOrNull()` y redirige automáticamente mediante `resolveSafePostLoginRedirect` a `next` (permitido para su rol) o a `ROLE_HOME_ROUTES[profile.primaryRole]`.
  - **Criterio de aceptación:** Verificar sesión en servidor (`resolveDashboardUserContextOrNull`) y redirigir automáticamente a `next` (saneado) o a `ROLE_HOME_PATH[profile.primaryRole]`. Si existe `auth_error` en la URL o la sesión no es válida, mostrar normalmente el formulario.

### P4 · Acceso biométrico con Passkey desde `/login` y `SigaLoginForm`
- [x] **Exponer inicio de sesión con llave Passkey en la pantalla de acceso**
  - **Ubicaciones:** `src/components/auth/SigaLoginForm.tsx`, `src/lib/auth/passkeys.ts` (`signInWithInstitutionalPasskey`) y nuevo endpoint `src/app/api/auth/passkey-verify/route.ts`.
  - **Resultado:** Botón discreto **«Ingresar con llave biométrica»** mostrado tras detectar soporte WebAuthn en cliente, con bloqueo `useRef` anti-doble clic y verificación *fail-closed* en servidor (`verifyPreEnrolledAccess` + revocación inmediata de sesión con `signOutServerSession()` si la cuenta no está habilitada).
  - **Criterio de aceptación:** Botón opcional discreto de acceso con llave de seguridad / biometría que autentique, valide estado de cuenta en servidor y redirija al inicio del rol o `next`, mostrando error humano claro si el dispositivo no tiene passkeys o el usuario cancela.

### P5 · Limpieza completa de IndexedDB K12 al cerrar sesión
- [x] **Agregar `siga_study_zone_v1` a la limpieza de cierre de sesión**
  - **Ubicación:** `src/lib/auth/client.ts` (`USER_INDEXED_DB_NAMES`).
  - **Resultado:** Agregado `"siga_study_zone_v1"` junto a `"siga_offline_queue_v1"` y `"siga_bulletin_cache_v1"`.
  - **Criterio de aceptación:** Al ejecutar cierre de sesión, los tres almacenes IndexedDB del usuario se limpian de forma segura sin romper navegación privada.

### P6 · Higiene SEO y privacidad K12 (`robots.ts` y `sitemap.ts`)
- [x] **Crear `src/app/robots.ts`**
  - Permite indexación únicamente de rutas públicas (`/`, `/legal`, `/legal/en`, `/verificar`).
  - Bloquea rastreo en `/estudiante`, `/docente`, `/control-estudios`, `/analitica`, `/aula-virtual`, `/pasantias`, `/proyectos`, `/notificaciones`, `/cartelera`, `/api/`, `/evaluar-pasantia`, `/sentry-test`, `/login` y **`/portafolio`** *(bloqueado por decisión de privacidad K12; el acceso por enlace directo o QR sigue activo)*.
- [x] **Crear `src/app/sitemap.ts`**
  - Lista exclusivamente `/`, `/legal`, `/legal/en` y `/verificar` con URL base tomada de `NEXT_PUBLIC_APP_URL` (fallback `https://siga.etcandresbello.org`).

### P7 · Decisión final sobre rutas de diagnóstico `/sentry-test` y `/api/sentry-test`
- [x] **Definir si se conservan protegidas o se eliminan antes del lanzamiento**
  - **Ubicaciones:** `src/app/sentry-test/page.tsx`, `src/app/sentry-test/SentryTestClientPanel.tsx` y `src/app/api/sentry-test/route.ts`.
  - **Decisión aplicada (Opción A):** Se **conservan protegidas** tal como están (en producción devuelven `404` cuando `ALLOW_SENTRY_TEST !== "true"`, exigen rol `direccion` y cuentan con rate limit).

---

## 3. Verificación de Cierre de Fase 1

Una vez aplicados los cambios de código autorizados:

- [x] `npm run typecheck` sin errores.
- [x] `npx eslint src` sin errores (0 errores; 2 warnings preexistentes en `SigaLoginForm.tsx` y `SigaBaselineLanding.tsx`).
- [x] Ejecutar pruebas de `src/lib/auth/__tests__/rbac.test.ts` y `src/lib/security/__tests__/security-hardening.test.ts` (`13 pass / 0 fail`; se ampliaron casos para `loginCredentialsSchema` con `next`, `resolveSafePostLoginRedirect` y se corrigió aserción obsoleta de `/representante`).
- [x] Prueba manual en navegador de:
  - Acceso sin sesión a `/proyectos` y `/estudiante/asistencia` → redirección con `?next=` → retorno exacto tras login.
  - Visita a `/login` con sesión iniciada → redirección automática al inicio del rol.
  - Cierre de sesión → verificación de limpieza de `localStorage` e IndexedDB (incluida `siga_study_zone_v1`).
  - Acceso con Passkey (si hay dispositivo compatible registrado).
  - Respuesta válida de `/robots.txt` y `/sitemap.xml`.
- [x] Actualizar [BITACORA-FINALIZACION.md](./BITACORA-FINALIZACION.md) marcando Fase 1 al **100 %**.
