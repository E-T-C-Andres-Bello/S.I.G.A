# Bitácora de Decisiones de Alcance y Cambios — S.I.G.A.

**Institución:** Escuela Técnica Comercial "Andrés Bello" (Unare II, Puerto Ordaz, Estado Bolívar · Código DEA `OD01340701`)  
**Propósito:** Registrar formalmente las decisiones de alcance, módulos descartados o retirados y cambios arquitectónicos relevantes del proyecto **S.I.G.A.**

---

## [2026-12-14] Retiro definitivo de los Módulos 1.11 y 1.12 (Sección Estudiante)

- **Decisión:** Se descartan de manera definitiva y **no se implementarán** en S.I.G.A. los siguientes módulos estudiantiles que figuraban en la especificación inicial de [docs/modulos/01-ALUMNOS.md](./modulos/01-ALUMNOS.md):
  1. **Módulo 1.11 · Justificativos Digitales de Inasistencia** (previsto en `/estudiante/asistencia?vista=justificativos`, con envío de reposos/soportes `.webp`, tabla `attendance_excuses`, bucket privado y RPCs dedicados).
  2. **Módulo 1.12 · Orientación y Bienestar Estudiantil — Citas Confidenciales** (previsto en `/estudiante/orientacion`, con solicitud/cancelación de citas con Orientación, tabla `orientation_appointments` y guías vocacionales por mención).
- **Acciones tomadas:**
  - Eliminada toda especificación, tabla planificada, ruta propuesta y mención operativa de los módulos **1.11** y **1.12** de [docs/modulos/01-ALUMNOS.md](./modulos/01-ALUMNOS.md) y [docs/GUIA_APIS_CLOUDFLARE_NEON.md](./GUIA_APIS_CLOUDFLARE_NEON.md).
  - Registrada su exclusión explícita en [docs/modulos/README.md](./modulos/README.md) y [docs/ESTRUCTURA_PROYECTO.md](./ESTRUCTURA_PROYECTO.md).
  - Verificado en el repositorio (`src/` y `neon/`) que **no existía código, rutas, tablas ni migraciones creadas** para 1.11 ni 1.12, por lo que no quedaron artefactos huérfanos en la base de datos ni en la aplicación.
- **Lo que se conserva intacto:**
  - El **Módulo 1.7** (`/estudiante/asistencia`) y el registro docente/administrativo de inasistencias justificadas (`attendance_records.status = 'justified'`) siguen plenamente operativos.
  - El **Módulo 3.4 · Orientación y Psicopedagogía K12** (`/control-estudios/orientacion`, uso interno confidencial para roles `orientacion` y `direccion`) se mantiene intacto.
- **Estado de la Sección Estudiante:** Con este cierre de alcance y la finalización del Módulo 1.10 (Proyectos Socioproductivos — Área PEST), la **Sección Estudiante (`1.1`–`1.5`, `1.7`–`1.10`, `1.13`–`1.15`)** queda **100 % completada**.

---

## [2026-11-28] Retiro histórico del Módulo 1.6 (Biblioteca Escolar)

- **Decisión:** El **Módulo 1.6 (Biblioteca Escolar)** fue retirado del alcance operativo y removido de la base de datos mediante la migración [neon/migrations/00025_remove_library_module.sql](../neon/migrations/00025_remove_library_module.sql) y [00026_drop_legacy_library_loan_rpc.sql](../neon/migrations/00026_drop_legacy_library_loan_rpc.sql).
