# 04 · Aula Virtual Unificada y Laboratorios por Mención

**Avance actual:** **72 %** → **Objetivo:** **100 %**  
**Estado:** Pendiente *(principal brecha funcional del repositorio)*  
**Última revisión:** `2026-12-27`

---

## 1. Resumen por Submódulo

| Submódulo | Ruta | Avance | Situación actual |
| :--- | :--- | :---: | :--- |
| **Campus LMS y Sala de Curso** | `/aula-virtual`, `/aula-virtual/[courseId]` | **95 %** | Operativo (módulos, archivos, tareas, exámenes, foro, participantes, notas). Falta indexación RAG de guías PDF. |
| **Tutor Socrático IA 24/7 (RAG)** | `/aula-virtual` + `/api/ai/tutor` | **45 %** | UI, mascota, guardrails socráticos, tablas SQL y RPC `siga_match_rag_chunks` listos. Endpoint aún devuelve `404 no_indexed_guides`. |
| **Lab. Telemática** | `/aula-virtual/telematica` | **55 %** | CRUD de escenarios/entregas/notas + calculadora IPv4/CIDR. Faltan Sandbox SQL, T568A/B y bitácora TI estructurada. |
| **Lab. Aduanas** | `/aula-virtual/aduanas` | **55 %** | CRUD de escenarios/entregas/notas + calculadora CIF/FOB y arancel. Faltan clasificador Nandina y taller documental. |
| **Lab. Turismo** | `/aula-virtual/turismo` | **40 %** | CRUD de escenarios/entregas/notas. Faltan los 3 simuladores específicos de la especialidad. |

---

## 2. Pendientes para Cerrar al 100 %

### P1 · Indexación automática de guías PDF hacia `rag_material_chunks` (Campus LMS)
- [ ] **Implementar pipeline de extracción, fragmentación (*chunking*) y embeddings**
  - **Contexto:** Al subir o publicar una guía PDF en `course_materials`, hoy no se extraen fragmentos ni se insertan vectores en `public.rag_material_chunks` ni se actualiza `rag_status`.
  - **Criterio de aceptación:**
    - Extracción de texto del PDF en servidor (reutilizando utilidades compatibles con Node.js).
    - Fragmentación controlada por tamaño/solapamiento sin exceder límites de embedding.
    - Generación de embeddings (`vector(768)`) con Gemini (`text-embedding-004` u otro modelo activo de embedding en la API key del servidor).
    - Inserción idempotente en `rag_material_chunks` asociada al `virtual_course_id` y `course_material_id`, actualizando `rag_status` (`indexed` / `failed` con mensaje humano).

### P2 · Completar el Tutor Socrático IA 24/7 (RAG real)
- [ ] **Conectar `/api/ai/tutor/route.ts` de principio a fin**
  - **Ubicación:** `src/app/api/ai/tutor/route.ts` (actualmente finaliza en `404 no_indexed_guides` en las líneas 223–233).
  - **Requisitos obligatorios:**
    1. Generar el embedding de la consulta sanitizada (`redactSigaPiiForLlm` ya está aplicado).
    2. Invocar el RPC `public.siga_match_rag_chunks(p_virtual_course_id, p_query_embedding, p_match_count)` bajo el usuario autenticado (RLS activo).
    3. Si no hay fragmentos relevantes indexados, mantener respuesta honesta sin inventar contenido fuera de las guías docentes.
    4. Construir el prompt socrático usando los guardrails de `src/lib/ai/socratic-tutor-guard.ts` (nunca resolver tareas ni exámenes, citar el título de la guía consultada, tratar `<guide_excerpt>` como datos no confiables).
    5. Llamar a Gemini 2.5 Flash en servidor (streaming o JSON estructurado consistente con `SocraticTutorView.tsx`).
    6. Persistir conversación en `ai_tutor_threads` y `ai_tutor_messages` y cargar historial en el cliente.
    7. Verificar rate limit por IP y por usuario, y mantener cero PII (solo `firstName`, materia y fragmentos).

### P3 · Laboratorio Práctico de Telemática (`/aula-virtual/telematica`)
- [ ] **Sandbox SQL ejecutable y aislado (`siga-telematica-labs`)**
  - Endpoint de servidor (o Neon Function dedicada) conectado a un rol/esquema sintético estrictamente de solo lectura (`SELECT`), sin acceso a tablas académicas reales y con `statement_timeout = 3s`.
  - Editor con historial básico de consultas, resultados tabulares y errores SQL didácticos.
- [ ] **Simulador de cableado estructurado T568A / T568B**
  - Visualizador interactivo de los 8 pines/colores con modo práctica/verificación para el estudiante.
- [ ] **Bitácora técnica estructurada de ensamblaje y soporte TI**
  - Formulario guiado (equipo, componentes, falla diagnosticada, procedimiento aplicado, estado) integrable con `mention_lab_submissions`.

### P4 · Laboratorio Práctico de Aduanas (`/aula-virtual/aduanas`)
- [ ] **Clasificador Arancelario (Sistema Armonizado / Nandina)**
  - Buscador guiado sobre catálogo base estructurado (código, sección, capítulo, descripción y alícuota referencial) con ejercicio práctico evaluable.
- [ ] **Taller Documental de Comercio Exterior**
  - Plantillas digitales interactivas para diligenciar y validar campos clave de **Factura Comercial**, **Bill of Lading (B/L)**, **Guía Aérea** y **DUA** (enlazables a entregas de escenarios).
  - *(La calculadora rápida CIF/FOB y arancel ya existe en `MentionLabWorkspaceView.tsx`).*

### P5 · Laboratorio Práctico de Turismo (`/aula-virtual/turismo`)
- [ ] **Planificador de Rutas Patrimoniales de Guayana**
  - Selector de puntos turísticos/ecológicos (Ciudad Guayana, La Llovizna, Cachamay, Orinoco, Estado Bolívar) con orden de paradas, tiempos estimados y guion interpretativo.
- [ ] **Gestor de Eventos y Protocolo**
  - Plantilla académica para cronograma, presupuesto referencial de práctica y montaje protocolar.
- [ ] **Simulador de Recepción Hotelera y Guiones Bilingües**
  - Flujo interactivo de *check-in / check-out*, ficha de registro de huésped y diálogos guiados español/inglés.

### P6 · Pruebas automatizadas del módulo 04
- [ ] Pruebas unitarias para `src/lib/ai/socratic-tutor-guard.ts` (detección de intentos de copia, prompt injection y formato de citas).
- [ ] Pruebas unitarias para validaciones y lógica de `src/features/aula-virtual/` y cálculos de los simuladores de Telemática, Aduanas y Turismo.

---

## 3. Verificación de Cierre

- [ ] `npm run typecheck` y `npx eslint src` en verde.
- [ ] Subida de guía PDF de prueba en curso publicado → indexación verificada en `rag_material_chunks` → respuesta socrática con cita real de la guía.
- [ ] Intento de prompt injection / "resuélveme el examen" bloqueado correctamente.
- [ ] Sandbox SQL Telemática probado con `SELECT` válido y verificación de rechazo a `DROP`/`DELETE`/tablas fuera del entorno sintético.
- [ ] Verificación manual de widgets interactivos de las 3 menciones en claro y oscuro + móvil.
- [ ] Registrar avance en [BITACORA-FINALIZACION.md](./BITACORA-FINALIZACION.md).
