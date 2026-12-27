# 03 · Administración y Coordinaciones

**Avance actual:** **97 %** → **Objetivo:** **100 %**  
**Estado:** Pendiente  
**Última revisión:** `2026-12-27`

---

## 1. Módulos ya Completados al 100 %

- **3.3 · Control de Estudios y Secretaría** (`/control-estudios`, `/gestion`, `/tramites`, `/horarios`): Estructura académica, inscripciones, prosecución, OCR real con Gemini 2.5 Flash (`/api/ai/control-estudios/ocr`), recaudos, notas MPPE, materias pendientes, reaperturas auditadas, boletines ZIP/PDF, creador de horarios y centro de trámites/aranceles/QR.
- **3.4 · Orientación y Psicopedagogía K12** (`/control-estudios/orientacion`): Expedientes cifrados bajo demanda, seguimientos, derivaciones, citaciones internas y RBAC estricto (`orientacion` y `direccion`).
- **3.7 · Roles RBAC (10 oficiales), Auditoría y Respaldo** (`/analitica/roles`): Catálogo de 10 roles administrativos + `docente`/`estudiante` (migración `00042`), asignación/revocación auditada, `grade_audit_logs` inmutable y estado de salud Neon.
- **Estudio Editorial de Cartelera** (`/cartelera/gestion`): Editor enriquecido, portadas, plantillas, asistente IA (`workflow-bulletin-ai-assistant`) y difusión por correo (`workflow-bulletin-publish-email`).

---

## 2. Pendientes para Cerrar al 100 %

### P1 · Corrección de redirección multi-rol en `/proyectos`
- [ ] **Incluir todos los roles autorizados en `src/app/(dashboard)/proyectos/page.tsx`**
  - **Ubicación:** `src/app/(dashboard)/proyectos/page.tsx` (líneas 19–25).
  - **Hallazgo:** Actualmente solo redirige a `/proyectos/coordinacion` a `coordinador_mencion`, `direccion` y `control_estudios`, omitiendo los demás roles autorizados en `PEST_COORD_READ_ROLES` (`src/lib/auth/rbac.ts`): `subdirector_academico`, `subdirector_tecnico`, `coordinador_formacion_cientifica`, `coordinador_pasantias` y `coordinador_cultura`.
  - **Criterio de aceptación:** Reutilizar `PEST_COORD_READ_ROLES` (o `canRoleAccessDashboardPath`) en `proyectos/page.tsx` para evitar desincronización entre RBAC y redirecciones.
- [ ] **Alinear aserción obsoleta en `src/features/proyectos/__tests__/projects.test.ts:239`**
  - **Hallazgo detectado en Fase 2:** El test espera `canRoleAccessDashboardPath("coordinador_mencion", "/docente/proyectos") === true`, mientras que `src/lib/auth/rbac.ts` restringe `/docente` a `docente`, `subdirector_academico` y `direccion` (los coordinadores de mención usan `/proyectos/coordinacion`). Confirmar regla deseada y alinear código/test.

### P2 · Módulo 3.1 · Analítica BI y Exportación CDCE (95 %)
- [ ] **Evaluar exportación `.xlsx` nativa**
  - **Ubicación:** `src/features/analitica/export-cdce.ts` (hoy genera CSV compatible con Excel con BOM UTF-8 y `CdceReportPdfDocument.tsx` genera PDF).
  - **Decisión pendiente:** Confirmar si el formato CSV + PDF es suficiente para la entrega institucional al CDCE o si se incorpora exportación `.xlsx` nativa con pestañas/estilos.
- [ ] **Evaluar automatización de snapshots y resúmenes periódicos**
  - Coordinar con [05-INFRAESTRUCTURA-PWA-Y-CALIDAD.md](./05-INFRAESTRUCTURA-PWA-Y-CALIDAD.md) para decidir si se implementan jobs programados en `/api/cron/` o si los RPCs en vivo de Neon cubren la operación actual.

### P3 · Módulo 3.2 · Coordinación de Mención y Pedagógicas (95 %)
- [ ] **Confirmar cobertura final de escenarios de laboratorio**
  - Depende de los nuevos simuladores documentados en [04-AULA-VIRTUAL-Y-LABORATORIOS.md](./04-AULA-VIRTUAL-Y-LABORATORIOS.md) para que las coordinaciones aprueben/gestionen escenarios sobre los tres laboratorios completos.

### P4 · Módulo 3.5 · Matchmaking de Pasantías (95 %)
- [ ] **Definir si se mantiene el puntaje heurístico o se añade recomendación IA**
  - **Ubicación:** `src/components/pasantias/PasantiasCoordinacionView.tsx` (`computeMatchBreakdown`: sector, promedio, cupos y zona).
  - **Decisión pendiente:** Confirmar con Coordinación de Pasantías si el algoritmo determinístico actual cubre la necesidad operativa (sin latencia ni consumo de cuota LLM) o si se desea una sugerencia textual asistida por IA.

### P5 · Pruebas automatizadas del bloque administrativo
- [ ] **Agregar pruebas unitarias** para lógica crítica en `src/features/analitica/`, `src/features/menciones/` y `src/features/orientacion/` (validación de esquemas, scoping por componente/mención y sanitización de exportación CSV).

---

## 3. Verificación de Cierre

- [ ] `npm run typecheck` y `npx eslint src` en verde.
- [ ] Prueba de redirección a `/proyectos` con todos los roles de `PEST_COORD_READ_ROLES`.
- [ ] Validación de pruebas nuevas de `analitica`, `menciones` y `orientacion`.
- [ ] Registrar avance en [BITACORA-FINALIZACION.md](./BITACORA-FINALIZACION.md).
