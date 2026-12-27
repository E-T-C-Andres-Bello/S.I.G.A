# 05 · Infraestructura Transversal, PWA y Calidad

**Avance actual:** **92 %** → **Objetivo:** **100 %**  
**Estado:** En progreso *(P1 · Capa PWA real completada en Fase 2)*  
**Última revisión:** `2026-12-27`

---

## 1. Componentes ya Completados al 100 %

- **Base de datos Neon Serverless PostgreSQL (`neon/migrations/` `00001`–`00044`):** Esquema relacional completo, políticas RLS multi-rol, RPCs `SECURITY DEFINER`, auditoría inmutable `grade_audit_logs` y bootstrap RBAC.
- **Neon Functions y Object Storage (`neon/functions/*`, `src/lib/storage/neon-storage.ts`):** 6 workflows desplegables (correos Mailtrap de trámites y cartelera, IA de cartelera, estudio, portafolio y revisor de pasantías).
- **Generación PDF client-side (`src/components/pdf/*`):** 9 plantillas `@react-pdf/renderer` (0 MB en servidor) y empaquetador ZIP en memoria (`src/lib/pdf/zip-store.ts`).

---

## 2. Pendientes para Cerrar al 100 %

### P1 · Capa PWA real (Instalación y carga en frío sin red)
- [x] **Crear Web App Manifest (`src/app/manifest.ts`)**
  - Usa los iconos institucionales existentes en `public/images/institucion/` (`icon-192.png`, `icon-512.png`, `apple-touch-icon.png`).
  - Configurados `name`, `short_name` (`S.I.G.A.`), `start_url`, `display: "standalone"`, `theme_color` (`#1c47c4`), `background_color` y `lang: "es-VE"`.
- [x] **Implementar Service Worker compatible con Next.js 16.4 (`public/sw.js`)**
  - Service Worker liviano registrado únicamente en producción mediante `src/components/pwa/PwaServiceWorkerRegister.tsx` (montado en `src/app/layout.tsx`) para no interferir con `npm run dev`.
  - **Aislamiento K12 estricto:** Nunca cachea `/control-estudios/orientacion`, `/api/`, `/login`, `/sentry-test`, `/evaluar-pasantia` ni payloads `?_rsc=`; estáticos inmutables usan *Cache-First* y `/estudiante/estudio`, `/estudiante/cartelera` y `/docente/asistencia` usan *Network-First* con respaldo local.
  - Purga automática de `siga-offline-pages-v1` al cerrar sesión (`SIGA_CLEAR_USER_CACHES` desde `src/lib/auth/client.ts`).

### P2 · Cron Jobs y Webhooks (`src/app/api/cron/`, `src/app/api/webhooks/`)
- [ ] **Definir implementación o limpieza**
  - **Estado actual:** Ambos directorios solo contienen `.gitkeep` (`0 %`).
  - **Opciones:**
    - *Opción A:* Implementar rutas autenticadas por secreto de cron (ej. snapshots periódicos de analítica BI o limpieza de registros efímeros de rate limit/tokens vencidos).
    - *Opción B:* Retirar los directorios `.gitkeep` vacíos si toda tarea programada se delegará fuera de Next.js (p. ej. n8n o Neon).

### P3 · Cobertura de pruebas automatizadas y QA E2E
- [ ] **Ampliar pruebas unitarias**
  - Hoy existen **11 suites** (`cartelera` × 2, `control-estudios`, `docente`, `estudiante`, `estudio`, `pasantias`, `portafolio`, `proyectos`, `rbac`, `security-hardening`).
  - Agregar cobertura faltante para: `aula-virtual` + `socratic-tutor-guard`, `analitica`, `menciones` y `orientacion`.
- [ ] **Pruebas E2E de flujos críticos (Playwright o equivalente)**
  - Inicio de sesión (Google Workspace / credenciales / `next`) y cierre de sesión con limpieza local.
  - Pase de asistencia offline + sincronización al recuperar conexión.
  - Carga de notas docentes y cierre de momento con auditoría.
  - Emisión de documento oficial y validación pública en `/verificar`.
  - Flujo de Magic Link de evaluación empresarial (`/evaluar-pasantia/[token]`).

### P4 · Checklist Final de Despliegue a Producción
- [ ] `npm run typecheck` (`tsc --noEmit`) sin errores.
- [ ] `npx eslint src` sin errores.
- [ ] `npm run build` exitoso (verificar generación limpia en `.next` sin colisiones con `.next-dev`).
- [ ] Auditoría de privacidad Git (`git-repo-privacy-audit`): cero secretos, llaves API o PII real en árbol de trabajo e historial.
- [ ] Revisión de variables de entorno requeridas en plataforma (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `GEMINI_API_KEY`, `ORIENTATION_CIPHER_KEY`, credenciales Object Storage, webhooks n8n, `NEXT_PUBLIC_APP_URL`, `SENTRY_DSN`).
- [ ] Confirmar estado desplegado de las 6 Neon Functions (`neon deploy`) y migraciones aplicadas (`npm run db:status`).
- [ ] Confirmar que `ALLOW_SENTRY_TEST` no esté activo en producción (o que `/sentry-test` haya sido eliminado según decisión en Fase 1).
- [ ] Registrar cierre total en [BITACORA-FINALIZACION.md](./BITACORA-FINALIZACION.md).
