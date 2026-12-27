# Plan de Finalización — S.I.G.A.

**Institución:** Escuela Técnica Comercial (E.T.C.) "Andrés Bello" (Unare II, Ciudad Guayana / Puerto Ordaz · Código DEA `OD01340701`)  
**Fecha de apertura del plan:** `2026-12-27`  
**Avance global estimado al inicio:** **~91 %** → **Actual:** **~94 %**  
**Fase activa:** **Fase 3 · Administración y Coordinaciones**

Esta carpeta centraliza todos los pendientes técnicos y funcionales detectados tras la auditoría completa del repositorio (`src/`, `neon/migrations/` 00001–00044 y `neon/functions/`), junto con la bitácora cronológica de los cambios que se vayan aplicando hasta alcanzar el **100 %**.

---

## Mapa de Documentos y Estado por Fase

| Orden | Documento | Bloque cubierto | Avance actual | Estado |
| :---: | :--- | :--- | :---: | :--- |
| **1** | [01-PORTADA-RUTAS-PUBLICAS-Y-AUTH.md](./01-PORTADA-RUTAS-PUBLICAS-Y-AUTH.md) | Portada (`/`), `/legal`, `/verificar`, `/portafolio/[slug]`, `/login`, `/api/auth/*`, `src/proxy.ts` y SEO K12 | **100 %** | **Completada** *(pendiente QA manual)* |
| **2** | [02-ALUMNOS-Y-DOCENTES.md](./02-ALUMNOS-Y-DOCENTES.md) | Sección Alumnos (`1.1`–`1.15` vigentes) y Sección Docentes (`2.1`–`2.6` + PEST) | **100 % / 96 %** | **Completada** *(pendiente QA manual y Lab `2.4` en Fase 4)* |
| **3** | [03-ADMINISTRACION-Y-COORDINACIONES.md](./03-ADMINISTRACION-Y-COORDINACIONES.md) | Dirección/BI (`3.1`), Coordinaciones (`3.2`), Control de Estudios (`3.3`), Orientación (`3.4`), Pasantías (`3.5`), Roles (`3.7`), Cartelera Editorial y PEST | **97 %** | **Siguiente en ejecutar** |
| **4** | [04-AULA-VIRTUAL-Y-LABORATORIOS.md](./04-AULA-VIRTUAL-Y-LABORATORIOS.md) | Campus LMS (`04`), Tutor Socrático IA RAG (`/api/ai/tutor`) y Laboratorios de Telemática, Aduanas y Turismo | **72 %** | Pendiente (mayor brecha funcional) |
| **5** | [05-INFRAESTRUCTURA-PWA-Y-CALIDAD.md](./05-INFRAESTRUCTURA-PWA-Y-CALIDAD.md) | Web App Manifest, Service Worker PWA, Cron/Webhooks, pruebas automatizadas y checklist de producción | **92 %** | En progreso *(P1 PWA lista)* |
| **—** | [BITACORA-FINALIZACION.md](./BITACORA-FINALIZACION.md) | Registro histórico de todos los cambios ejecutados, verificaciones y evolución del porcentaje | **Activa** | Documento vivo |

---

## Convención de Trabajo

1. **Un bloque a la vez:** Se cierra cada fase en el orden indicado, empezando por [01-PORTADA-RUTAS-PUBLICAS-Y-AUTH.md](./01-PORTADA-RUTAS-PUBLICAS-Y-AUTH.md).
2. **Actualización de checkboxes:** A medida que se resuelva un pendiente, cambiar `- [ ]` por `- [x]` en el archivo `.md` del bloque correspondiente e indicar brevemente el resultado si aporta contexto.
3. **Registro obligatorio en bitácora:** Cada lote de cambios de código debe agregarse a [BITACORA-FINALIZACION.md](./BITACORA-FINALIZACION.md) usando la plantilla oficial (fecha, bloque, objetivo, cambios realizados, archivos tocados, verificación ejecutada y nuevo porcentaje).
4. **Verificación técnica tras editar código:**
   - `npm run typecheck` (`tsc --noEmit`)
   - `npx eslint src`
   - Pruebas unitarias/seguridad aplicables al bloque modificado.
5. **Alcance cerrado (no reabrir):** Los siguientes módulos fueron descartados de manera definitiva y **no** forman parte de esta carpeta ni se implementarán; ver [../BITACORA.md](../BITACORA.md):
   - **Módulo `1.6`** · Biblioteca Escolar (removido en migraciones `00025` y `00026`).
   - **Módulo `1.11`** · Justificativos Digitales de Inasistencia (Sección Estudiante).
   - **Módulo `1.12`** · Orientación y Bienestar Estudiantil — Citas Confidenciales (Sección Estudiante).
   - **Portal de Representantes**, PAE/Comedor, Mantenimiento/Obrero/Portería y gestión de Patrocinios.

---

## Reglas de Seguridad e Integridad Durante el Cierre

- Cero secretos o claves privadas expuestas con prefijo `NEXT_PUBLIC_`.
- Cero datos reales de estudiantes o PII en pruebas, seeds o Git.
- Cero datos simulados en lógica académica o respuestas del Tutor IA.
- Interfaz 100 % humana en español natural institucional (sin nombres de tablas, archivos, rutas crudas ni jerga de infraestructura visibles para el usuario final).
