# 02 · Sección Alumnos y Sección Docentes

**Avance actual:** Alumnos **100 %** · Docentes **96 %** *(solo falta completar simuladores del Módulo `2.4` en Fase 4)*  
**Estado:** **Completada en código y pruebas** *(pendiente QA manual en navegador y Módulo `2.4` de Fase 4)*  
**Última revisión:** `2026-12-27`

---

## 1. Sección Alumnos (**98 %** del alcance vigente)

> **Alcance excluido (no reabrir):** `1.6` Biblioteca Escolar, `1.11` Justificativos Digitales de Inasistencia y `1.12` Citas Confidenciales de Orientación. Ver [../BITACORA.md](../BITACORA.md).

### Módulos ya completados al 100 %
- **1.1** Portal del Estudiante, Simulador de Notas, Horario + PDF y Carnet QR (`/estudiante`, `/estudiante/carnet`).
- **1.2** Asignaturas, Plan de Estudios Oficial y Expediente por Área (`/estudiante/asignaturas`, `/[codigo]`).
- **1.3** Trámites Express y Documentos Verificables QR (`/estudiante/tramites`).
- **1.4** Perfil, Foto `.webp`, Seguridad/Passkeys y Apariencia (`/estudiante/perfil`).
- **1.7** Mi Día Escolar, Ausencias Docentes y Semáforo 75 % MPPE (`/estudiante/asistencia`).
- **1.8** La Cartelera Bellista (`/estudiante/cartelera`).
- **1.10** Proyecto Socioproductivo — Área PEST (`/estudiante/proyectos`).
- **1.13** Portal del Pasante de 6.º Año · 1440 h (`/pasantias` vista estudiante).
- **1.14** Portafolio Técnico y Hoja de Vida PDF + QR (`/estudiante/portafolio`).
- **1.15** Boletín Histórico y Récord Multianual (`/estudiante/historial`).

### Pendientes puntuales en Alumnos
- [x] **Módulo 1.9 · Zona de Estudio Offline (`/estudiante/estudio`, 100 %):** Habilitada carga en frío sin conexión mediante `src/app/manifest.ts`, `public/sw.js` (registrado en producción con `PwaServiceWorkerRegister.tsx`) y purga automática de caché de usuario al cerrar sesión (`SIGA_CLEAR_USER_CACHES`).
- [x] **Módulo 1.5 · Bandeja de Notificaciones (`/notificaciones`, 100 %):** Confirmada la **Opción A** (polling inteligente de 60 s + refresco por visibilidad de pestaña sobre Neon Serverless, costo \$0) y añadido refresco inmediato al evento `online` en `src/components/shared/NotificationsProvider.tsx`.

---

## 2. Sección Docentes (**93 %**)

### Módulos ya completados al 100 %
- **Inicio Docente** (`/docente`).
- **2.1** Planificación Académica Asistida por IA (`/docente/planificacion`, Gemini 2.5 Flash en `/api/ai/docente/planificacion`).
- **2.3** Notas MPPE y Asistente Pedagógico IA (`/docente/notas`, generador de preguntas/rúbricas y pre-evaluador con detección de similitud por *shingles* en `/api/ai/docente/evaluacion`).
- **2.5** Cierre de Momentos y Observaciones Cualitativas IA (`/docente/notas`, Gemini 2.5 Flash en `/api/ai/docente/observaciones`).
- **2.6** Tutoría de Pasantías y Reservas Audiovisuales (`/pasantias/tutor`, `/docente/audiovisual`).
- **Tutoría de Proyectos PEST** (`/docente/proyectos`).

### Pendientes puntuales en Docentes
- [x] **Módulo 2.2 · Escáner Carnet QR multi-navegador (`/docente/asistencia`, 100 %):**
  - **Ubicación:** `src/features/docente/components/DocenteAsistenciaView.tsx`.
  - **Resultado:** Instalado `jsqr` con importación dinámica de respaldo para Safari/Firefox (0 KB extra cuando existe `BarcodeDetector` nativo). Corregidos además 2 bugs reales: `<video ref={videoRef}>` permanece siempre montado dentro del modal (evitando `srcObject` nulo al abrir la cámara) y `processQrTokenRef` evita reiniciar el stream de cámara tras cada escaneo.
- [x] **Módulo 2.2 · Apertura offline en frío (`/docente/asistencia`):** Incluida en `SAFE_OFFLINE_PAGE_PATHS` dentro de `public/sw.js` (junto a cola IndexedDB + `/api/offline/sync` ya operativa).
- [ ] **Módulo 2.4 · Entornos prácticos por mención (75 %):** La gestión de escenarios, enlace a `evaluation_items` y calificación ya funcionan; los simuladores avanzados por especialidad se rastrean en [04-AULA-VIRTUAL-Y-LABORATORIOS.md](./04-AULA-VIRTUAL-Y-LABORATORIOS.md).
- [x] **Pruebas unitarias para Docente:** Extraídos los esquemas y helpers puros a `src/features/docente/docente-schemas.ts` y creada la suite `src/features/docente/__tests__/docente.test.ts` (planificación 100 %, escalas MPPE `1–20` / `A–E`, reservas audiovisuales, asistencia/diario/QR y sanitización de errores).

---

## 3. Verificación de Cierre

- [x] `npm run typecheck` (0 errores) y `npx eslint src` (0 errores; 0 warnings en archivos tocados de Fase 2).
- [x] Pruebas unitarias de `docente`, `estudiante`, `estudio`, `portafolio`, `pasantias`, `rbac` y `security-hardening` en verde (`56 pass / 1 fail` en 8 suites; el único fallo es preexistente en `src/features/proyectos/__tests__/projects.test.ts:239`, registrado para Fase 3).
- [ ] Verificación manual del escáner QR en Chrome y Firefox/Safari, además del registro offline + reconexión y purga de caché en build de producción.
- [x] Registrar avance en [BITACORA-FINALIZACION.md](./BITACORA-FINALIZACION.md).
