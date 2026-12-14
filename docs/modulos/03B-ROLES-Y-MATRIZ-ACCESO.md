# 03B · Catálogo Maestro de Roles Administrativos, Coordinaciones y Matriz de Acceso — S.I.G.A.

**Institución:** Escuela Técnica Comercial (E.T.C.) "Andrés Bello" (Unare II, Ciudad Guayana / Puerto Ordaz · Código DEA `OD01340701`)  
**Adscripción:** Ministerio del Poder Popular para la Educación (**MPPE**)  
**Documento Complementario:** [03 · Sección Administración y Coordinaciones](./03-ADMINISTRACION.md) · **Modelo de Datos:** [00 · Modelo Relacional BD](./00-MODELO-RELACIONAL-BD.md)

Este documento constituye la especificación funcional y de seguridad RBAC/RLS para el bloque administrativo y de coordinaciones de **S.I.G.A.**, alineada con el **Organigrama Institucional oficial** de la E.T.C. "Andrés Bello" y con el alcance vigente de la plataforma.

---

## 1. Contexto y Organigrama Institucional Oficial (E.T.C. "Andrés Bello")

La estructura organizativa oficial del plantel se articula bajo una **Dirección** con tres órganos consultivos/de apoyo (**P.A.E.**, **Consejo Educativo** y **O.B.E.**) y tres ramas directivas (**Subdirección Administrativa**, **Subdirección Académica** y **Subdirección Técnica**), de las cuales dependen las coordinaciones operativas del liceo técnico.

```mermaid
flowchart TD
    DIR["Director"]

    DIR -.-> PAE["P.A.E."]
    DIR -.-> CE["Consejo Educativo"]
    DIR -.-> OBE["O.B.E."]

    DIR --> SUB_ADM["Subdirector Administrativo"]
    DIR --> SUB_ACA["Subdirector Académico"]
    DIR --> SUB_TEC["Subdirector Técnico"]

    SUB_ADM --> LAB_TALL["Coord. de Laboratorios y Talleres"]
    SUB_ADM --> BIENES["Coord. de Bienes Públicos"]
    SUB_ADM --> PERS["Personal Docente, Administrativo, Obrero, Cocineras y Vigilantes"]

    SUB_TEC --> VINC["Coord. de Vinculación y Práctica Profesional"]

    SUB_ACA --> FG["Coord. Pedag. Admon. para las Áreas de Formación General"]
    SUB_ACA --> FCT["Coord. Pedag. Admon. para las Áreas de Formación Científica y Tecnológica"]
    SUB_ACA --> EVAL["Coord. de Evaluación y Planificación de los Aprendizajes"]
    SUB_ACA --> CTRL["Coord. de Registro y Control de Estudio"]
    SUB_ACA --> CRA["Coord. de Recursos para el Aprendizaje"]
    SUB_ACA --> ORI["Coord. de Orientación y Convivencia y Bienestar Estudiantil"]
    SUB_ACA --> CULT["Coord. de Cultura"]
```

### Decisiones Organizacionales Clave sobre el Organigrama

1. **Unificación operativa de Registro/Control de Estudio y Evaluación/Planificación (`control_estudios`):**
   - En la operación diaria del plantel, la **Coord. de Registro y Control de Estudio** y la **Coord. de Evaluación y Planificación de los Aprendizajes** comparten procesos, personal y expedientes.
   - Para evitar fricciones burocráticas o duplicidad de pantallas, ambas coordinaciones se unifican bajo el rol maestro **`control_estudios`**, concentrando estructura académica, inscripciones/OCR, trámites/QR/aranceles, notas MPPE, materias pendientes, reaperturas auditadas y reportes CDCE.
2. **Convivencia del rol por Mención (`coordinador_mencion`) con las dos Coordinaciones Pedagógicas por Componente:**
   - Aunque el organigrama oficial divide la supervisión curricular entre **Formación General** y **Formación Científica y Tecnológica**, S.I.G.A. ya cuenta con el rol **`coordinador_mencion`** acotado por `mencion_id` (*Telemática*, *Aduana*, *Turismo*).
   - Se **mantiene `coordinador_mencion`** (útil cuando una jefatura o coordinación supervisa integralmente una especialidad técnica de 1.º a 6.º año) y **se suman encima** los dos roles oficiales del organigrama: **`coordinador_formacion_cientifica`** y **`coordinador_formacion_general`**, alineados de forma nativa con la columna `curriculum_component` de `public.curriculum_subjects` (`formacion_cientifica_tecnologica` y `formacion_general` en `neon/seed/catalogos_base.sql`).
3. **Núcleo Imprescindible + Coordinación de Cultura:**
   - Del organigrama completo pasan a tener acceso administrativo/coordinación **10 roles** (9 cargos del núcleo académico-directivo-técnico-bienestar más **Coordinación de Cultura**).
   - Las unidades sin flujo académico dentro del alcance actual de S.I.G.A. (como P.A.E., Bienes Públicos, CRA/Biblioteca, Consejo Educativo, O.B.E. a nivel administrativo, y personal obrero/cocineras/vigilantes) permanecen **sin panel administrativo** (ver Sección 6).

---

## 2. Catálogo Maestro de los 10 Roles Administrativos y de Coordinación

Todo personal directivo, administrativo y coordinador listado a continuación tiene `requires_workspace = true`: su autenticación exige obligatoriamente cuenta verificada de Google Workspace institucional **`@etcandresbello.org`** (`access_tier = 'verified_workspace'`).

| # | Código (`roles.code`) | Nombre Oficial en S.I.G.A. | Cargo en Organigrama | `hierarchy_level` | `requires_workspace` | Alcance / Filtro RLS | Ruta de Inicio Sugerida | Estado Actual |
| :-: | :--- | :--- | :--- | :-: | :-: | :--- | :--- | :--- |
| 1 | `direccion` | **Dirección / Supervisión** | Director del Plantel | `90` | `true` | Global institucional (incluye resguardo legal de Orientación) | `/analitica` | **Existente** |
| 2 | `subdirector_academico` | **Subdirección Académica** | Subdirector Académico | `80` | `true` | Global académico-pedagógico (sin Orientación confidencial ni gestión de `user_roles`) | `/analitica` | **Nuevo** |
| 3 | `subdirector_tecnico` | **Subdirección Técnica** | Subdirector Técnico | `75` | `true` | Área técnico-productiva, menciones, PEST y Pasantías 6.º año | `/analitica/mencion` | **Nuevo** |
| 4 | `control_estudios` | **Control de Estudios, Registro y Evaluación** | Coord. de Registro y Control de Estudio + Coord. de Evaluación y Planificación de los Aprendizajes | `65` | `true` | Global de matrícula, estructura, trámites/QR, notas MPPE y evaluación | `/control-estudios` | **Existente** *(unificado)* |
| 5 | `orientacion` | **Orientación, Convivencia y Bienestar** | Coord. de Orientación y Convivencia y Bienestar Estudiantil | `55` | `true` | Global para derivaciones, expedientes cifrados K12 y riesgo estudiantil | `/control-estudios/orientacion` | **Existente** |
| 6 | `coordinador_pasantias` | **Vinculación y Práctica Profesional (6.º Año)** | Coord. de Vinculación y Práctica Profesional | `50` | `true` | Cohorte 6.º año, empresas receptoras y tutores | `/pasantias` | **Existente** |
| 7 | `coordinador_formacion_cientifica` | **Coord. Formación Científica y Tecnológica** | Coord. Pedag. Admon. para las Áreas de Formación Científica y Tecnológica | `48` | `true` | `curriculum_component = 'formacion_cientifica_tecnologica'` (`PEST`, `ADU-FTA`, `TUR-GSTH`, `TEL-PDSR`) | `/analitica/mencion` | **Nuevo** |
| 8 | `coordinador_formacion_general` | **Coord. Formación General** | Coord. Pedag. Admon. para las Áreas de Formación General | `46` | `true` | `curriculum_component = 'formacion_general'` (`LYL`, `MAT`, `IDI`, `EDF`, `BAT`, `GHSN`) | `/analitica/mencion` | **Nuevo** |
| 9 | `coordinador_mencion` | **Coordinación de Mención Técnica** | Jefatura / Supervisión por Especialidad (*Telemática*, *Aduanas*, *Turismo*) | `40` | `true` | Estricto por `user_roles.mencion_id` (1.º a 6.º año de esa mención) | `/analitica/mencion` | **Existente** |
| 10 | `coordinador_cultura` | **Coordinación de Cultura** | Coord. de Cultura | `35` | `true` | Difusión cultural en Cartelera y logística de actos/ferias | `/cartelera/gestion` | **Nuevo** |

> [!NOTE]
> **Roles no administrativos complementarios:** Completan el catálogo total de **12 roles** de `public.roles` los perfiles operativos de aula: **`docente`** (`hierarchy_level = 20`, `requires_workspace = true`, inicio en `/docente`) y **`estudiante`** (`hierarchy_level = 10`, `requires_workspace = false` con acceso inicial `provisional_cedula` antes de vincular `@etcandresbello.org`, inicio en `/estudiante`).

---

## 3. Fichas Extensas por Rol (Los 10 Roles uno por uno)

### 3.1 `direccion` — Director del Plantel

- **Identidad y Jerarquía:**
  - **Código:** `direccion` (`hierarchy_level = 90`).
  - **Dependencia:** Máxima autoridad ejecutiva del plantel ante el MPPE y el CDCE.
  - **Requisito de acceso:** Cuenta Google Workspace `@etcandresbello.org` verificada (`verified_workspace`).
  - **Ruta de inicio:** `/analitica`.
- **Misión dentro de S.I.G.A.:**
  Ejercer la conducción estratégica, académica y legal de la E.T.C. "Andrés Bello", garantizando el cumplimiento de los tiempos pedagógicos, la integridad de las calificaciones MPPE, la transparencia documental y el gobierno seguro de roles y respaldos.
- **Módulos y Rutas a los que accede:**
  - **Control Total / Escritura:** `/analitica` (BI y exportación CDCE), `/analitica/roles` (asignación/revocación de `user_roles`, auditoría inmutable y monitoreo de respaldo), `/cartelera/gestion` (publicación y moderación editorial).
  - **Intervención / Supervisión Estratégica:** `/control-estudios` y `/control-estudios/tramites` (supervisión de cola SLA y facultad de revocar documentos oficiales), `/control-estudios/gestion` (lectura de estructura, matrícula y facultad excepcional de reapertura auditada de momentos), `/proyectos/coordinacion`, `/pasantias`, `/analitica/mencion`, `/aula-virtual` (supervisión).
  - **Solo Lectura / Resguardo Legal:** `/control-estudios/orientacion` (acceso de respaldo legal y auditoría junto a `orientacion`).
- **Acciones y Responsabilidades Clave:**
  1. Monitorear el Radar SLA docente y de secretaría, materias filtro y alertas tempranas de deserción escolar.
  2. Exportar matrices estadísticas oficiales para el CDCE y Zona Educativa.
  3. Administrar asignaciones multi-rol en `user_roles` (otorgar o revocar coordinaciones, fijar `mencion_id` y vigencias `valid_until`) mediante el RPC auditado `siga_gestionar_user_role`.
  4. Revisar `grade_audit_logs` y la salud de sincronización analítica hacia Neon (`sync_watermarks` / `moment_snapshots`).
  5. Autorizar en última instancia reaperturas excepcionales de momentos cerrados y revocaciones de documentos QR comprometidos.
- **Restricciones Estrictas y Seguridad RLS:**
  - El sistema impide auto-revocarse el último rol `direccion` activo del plantel para evitar bloqueo institucional.
  - No puede alterar registros en `grade_audit_logs` (tabla estrictamente *append-only*, protegida contra `UPDATE` y `DELETE`).
  - Su lectura sobre `orientation_records` queda sujeta al secreto escolar K12 y jamás se replica a analítica pública ni Realtime.

---

### 3.2 `subdirector_academico` — Subdirector Académico

- **Identidad y Jerarquía:**
  - **Código:** `subdirector_academico` (`hierarchy_level = 80`).
  - **Dependencia:** Reporta directamente al **Director**; coordina transversalmente a las 7 coordinaciones académicas del organigrama (Formación General, Formación Científica y Tecnológica, Control de Estudios/Evaluación, Orientación y Cultura).
  - **Requisito de acceso:** Cuenta Google Workspace `@etcandresbello.org` verificada.
  - **Ruta de inicio:** `/analitica`.
- **Misión dentro de S.I.G.A.:**
  Dirigir y supervisar el cumplimiento pedagógico global de 1.º a 6.º año en todas las áreas de formación (generales y técnicas), asegurando calidad evaluativa, continuidad de clases ante ausencias docentes y articulación entre coordinaciones.
- **Módulos y Rutas a los que accede:**
  - **Control Total / Escritura en su rama:** `/analitica` (BI institucional completo y reportes CDCE), Notas MPPE y reaperturas auditadas en `/control-estudios/gestion` (tab Notas), Supervisión Pedagógica / Planes de Evaluación / Escenarios / Ausencias Docentes (`/analitica/mencion` en modo transversal), `/proyectos/coordinacion` (Feria y Proyectos PEST en todas las menciones y grados), `/cartelera/gestion` (Cartelera Editorial).
  - **Solo Lectura:** `/analitica/roles` (solo consulta de auditoría e integridad, **sin** asignar ni revocar roles), `/control-estudios/gestion` (tabs Estructura e Inscripciones), `/control-estudios/tramites` (consulta de cola y métricas de trámites), `/pasantias` (consulta de avance 6.º año), `/aula-virtual` (supervisión).
- **Acciones y Responsabilidades Clave:**
  1. Supervisar la carga oportuna de Planes de Evaluación y notas de los 3 Momentos Pedagógicos en todas las áreas.
  2. Intervenir operativamente en correcciones y reaperturas excepcionales de momentos cerrados junto con Control de Estudios (dejando traza inmutable en `grade_audit_logs`).
  3. Atender escalamientos de inasistencias docentes y reorganizaciones académicas entre Formación General y Formación Científica.
  4. Coordinar de punta a punta la evaluación institucional de Proyectos PEST y su Feria Socioproductiva.
  5. Derivar casos estudiantiles de riesgo académico o conductual hacia Orientación (creando derivación, nunca leyendo expedientes).
- **Restricciones Estrictas y Seguridad RLS:**
  - **Bloqueo total de Orientación Confidencial (`/control-estudios/orientacion`):** No tiene `SELECT` ni `INSERT`/`UPDATE` sobre `orientation_records` ni `orientation_followups` (protección estricta K12).
  - **Bloqueo de Gobierno RBAC:** No puede ejecutar `siga_gestionar_user_role` (`rbac.assign_roles` permanece reservado exclusivamente para `direccion`).
  - No modifica aranceles ni emite/revoca constancias de Secretaría.

---

### 3.3 `subdirector_tecnico` — Subdirector Técnico

- **Identidad y Jerarquía:**
  - **Código:** `subdirector_tecnico` (`hierarchy_level = 75`).
  - **Dependencia:** Reporta directamente al **Director**; supervisa a la **Coord. de Vinculación y Práctica Profesional (6.º año)** y articula técnicamente con las menciones de *Telemática*, *Aduanas* y *Turismo*.
  - **Requisito de acceso:** Cuenta Google Workspace `@etcandresbello.org` verificada.
  - **Ruta de inicio:** `/analitica/mencion`.
- **Misión dentro de S.I.G.A.:**
  Garantizar la pertinencia técnica, productiva y laboral de las menciones de la E.T.C. "Andrés Bello" desde 1.º hasta la Práctica Profesional de 1440 horas en 6.º año, integrando los entornos de laboratorio, los proyectos PEST y la vinculación con el sector productivo de Ciudad Guayana.
- **Módulos y Rutas a los que accede:**
  - **Control Total / Escritura en su rama:** `/pasantias` (supervisión e intervención operativa sobre empresas, matchmaking, cartas y seguimiento 6.º año), `/proyectos/coordinacion` (Feria y Proyectos PEST), `/analitica/mencion` (supervisión de escenarios prácticos, laboratorios e incidencias de las 3 menciones), `/cartelera/gestion` (Cartelera Editorial).
  - **Acceso Acotado:** `/analitica` (BI filtrado a asignaturas técnicas, menciones y cohorte de 6.º año).
  - **Solo Lectura:** `/control-estudios/gestion` (consulta de secciones, matrícula y notas técnicas), `/aula-virtual` (supervisión de laboratorios de *Telemática*, *Aduanas* y *Turismo*).
- **Acciones y Responsabilidades Clave:**
  1. Validar estándares de prácticas en laboratorios y simuladores para las 3 menciones (`mention_lab_scenarios`).
  2. Supervisar y desbloquear la operación de la Coordinación de Vinculación y Práctica Profesional (cupos en empresas de Ciudad Guayana, asignaciones y cierre de 1440 h).
  3. Impulsar y evaluar la vinculación socioproductiva de los Proyectos PEST desde 1.º hasta 5.º año como antesala a las pasantías.
  4. Monitorear indicadores técnicos de rendimiento y deserción en materias de especialidad.
- **Restricciones Estrictas y Seguridad RLS:**
  - **Sin acceso** a `/control-estudios/orientacion` (expedientes psicopedagógicos cifrados).
  - **Sin acceso** a `/analitica/roles` (ni asignación de roles ni auditoría global) ni a `/control-estudios/tramites` (aranceles/constancias).
  - No interviene ni edita calificaciones de áreas de Formación General.

---

### 3.4 `control_estudios` — Coord. de Registro, Control de Estudio y Evaluación

- **Identidad y Jerarquía:**
  - **Código:** `control_estudios` (`hierarchy_level = 65`).
  - **Dependencia:** Reporta a **Subdirección Académica** (y a Dirección para actas oficiales y cierres). **Unifica en un único rol operativo** a la *Coord. de Registro y Control de Estudio* y a la *Coord. de Evaluación y Planificación de los Aprendizajes* del organigrama.
  - **Requisito de acceso:** Cuenta Google Workspace `@etcandresbello.org` verificada.
  - **Ruta de inicio:** `/control-estudios`.
- **Misión dentro de S.I.G.A.:**
  Sustituir por completo sistemas heredados (*Sisconot* y hojas sueltas) mediante la administración integral del ciclo escolar MPPE: estructura académica, matrícula e inscripciones asistidas por OCR, trámites estudiantiles con QR, consolidación de notas `1–20` / `A–E`, materias pendientes, ventanas de evaluación y matrices estadísticas CDCE.
- **Módulos y Rutas a los que accede:**
  - **Control Total / Escritura:** `/control-estudios` (resumen operativo y cola prioritaria), `/control-estudios/tramites` (atención de `student_requests`, emisión/revocación de constancias y certificados con QR, configuración de `tramite_fee_configs` y datos de pago institucionales), `/control-estudios/gestion` (los 3 módulos unificados: **Períodos y Secciones**, **Inscripciones y OCR IA** incluyendo prosecución anual y acceso `provisional_cedula`, y **Notas MPPE** con materias pendientes de 4 momentos y reapertura auditada), `/cartelera/gestion` (Cartelera Editorial).
  - **Acceso Acotado / Lectura:** `/analitica` (SLA de secretaría, SLA de carga de notas docentes, materias filtro, reporte CDCE), `/analitica/roles` (solo lectura de auditoría de notas `grade_audit_logs`, **sin** gestionar roles de usuario), `/proyectos/coordinacion` (lectura de aprobación/notas vinculadas a PEST), `/pasantias` (lectura de solvencia y egreso de 6.º año).
- **Acciones y Responsabilidades Clave:**
  1. Configurar `school_years`, abrir/cerrar/bloquear los 3 `momentos`, crear `sections`, mallas `curriculum_subjects` y asignar carga horaria (`teacher_assignments`).
  2. Ejecutar inscripciones de nuevo ingreso con digitalización OCR (Gemini 2.5 Flash), prosecución masiva por lotes y control de activación de cuentas `@etcandresbello.org`.
  3. Atender solicitudes estudiantiles dentro de los SLA, validar pagos/exoneraciones y emitir documentos oficiales verificables en `/verificar`.
  4. Administrar cierres de ventanas de notas, autorizar reaperturas justificadas (`siga_reabrir_momento_auditado`) y controlar los 4 momentos reglamentarios de materias pendientes (`pending_subject_attempts`).
  5. Supervisar la entrega puntual de Planes de Evaluación y notas docentes para emitir boletines y actas finales MPPE.
- **Restricciones Estrictas y Seguridad RLS:**
  - **Bloqueo total de Orientación Confidencial (`/control-estudios/orientacion`):** Secretaría y Evaluación **no deben acceder** al expediente psicopedagógico cifrado (`orientation_records`, `orientation_followups`). *(Nota de brecha: retirar el acceso QA temporal en código para `control_estudios`).*
  - **Sin facultad para otorgar o revocar roles (`rbac.assign_roles`):** Solo `direccion` administra `user_roles`.
  - Toda reapertura o ajuste posterior al cierre queda registrado de manera inmutable en `grade_audit_logs`.

---

### 3.5 `orientacion` — Coord. de Orientación, Convivencia y Bienestar Estudiantil

- **Identidad y Jerarquía:**
  - **Código:** `orientacion` (`hierarchy_level = 55`).
  - **Dependencia:** Reporta a **Subdirección Académica**; actúa con autonomía técnica bajo confidencialidad reforzada K12.
  - **Requisito de acceso:** Cuenta Google Workspace `@etcandresbello.org` verificada.
  - **Ruta de inicio:** `/control-estudios/orientacion`.
- **Misión dentro de S.I.G.A.:**
  Proteger el bienestar socioemocional, la permanencia escolar y la convivencia estudiantil mediante la atención oportuna de derivaciones docentes y alertas tempranas, manteniendo el resguardo cifrado más estricto de los expedientes del menor.
- **Módulos y Rutas a los que accede:**
  - **Control Total / Escritura:** `/control-estudios/orientacion` (creación y actualización de `orientation_records`, descifrado bajo demanda, notas de evolución en `orientation_followups`, atención de derivaciones desde `class_diary_entries`, emisión de citaciones estudiantiles internas).
  - **Acceso Acotado:** `/analitica` (acceso exclusivo al panel/pestaña de **Alerta Temprana de Riesgo Estudiantil** en `analytics_student_risk`, sin métricas docentes globales ni exportación masiva CDCE), `/cartelera/gestion` (Cartelera Editorial acotada a campañas de bienestar, convivencia, prevención y citaciones generales).
  - **Solo Lectura Acotada:** Ficha básica de matrícula y datos de contacto de emergencia/representante (`enrollments`: nombre, cédula, teléfono y parentesco del contacto) para gestionar citaciones o emergencias.
- **Acciones y Responsabilidades Clave:**
  1. Revisar diariamente las derivaciones marcadas por profesores en el diario de clases (`derive_to_orientation = true`) y las alertas generadas por ausentismo o bajo rendimiento.
  2. Abrir y actualizar expedientes confidenciales cifrados (actas de compromiso, acuerdos de convivencia, vulnerabilidad socioeconómica y seguimiento psicopedagógico).
  3. Emitir citaciones internas a estudiantes (mediante notificaciones in-app sin filtrar el contenido clínico del caso).
  4. Publicar orientación preventiva y jornadas de bienestar en Cartelera Escolar.
- **Restricciones Estrictas y Seguridad RLS:**
  - **Blindaje K12 en BD y Caché:** Las tablas `orientation_records` y `orientation_followups` tienen RLS exclusivo para `orientacion` y `direccion`, nunca se publican en Realtime y jamás se guardan en cachés compartidas ni en reportes CDCE.
  - **Sin acceso** a edición de notas MPPE, inscripción/estructura, trámites/aranceles ni gestión de roles.

---

### 3.6 `coordinador_pasantias` — Coord. de Vinculación y Práctica Profesional (6.º Año)

- **Identidad y Jerarquía:**
  - **Código:** `coordinador_pasantias` (`hierarchy_level = 50`).
  - **Dependencia:** Reporta directamente al **Subdirector Técnico**.
  - **Requisito de acceso:** Cuenta Google Workspace `@etcandresbello.org` verificada.
  - **Ruta de inicio:** `/pasantias`.
- **Misión dentro de S.I.G.A.:**
  Gestionar integralmente la Práctica Profesional de **1440 horas** de los estudiantes de 6.º año en las 3 menciones, vinculando el plantel con empresas receptoras de Ciudad Guayana, emitiendo documentos legales con QR y cerrando evaluaciones empresariales mediante enlaces seguros de un solo uso.
- **Módulos y Rutas a los que accede:**
  - **Control Total / Escritura:** `/pasantias` (CRM de `internship_companies`, revisión de propuestas estudiantiles, matchmaking por mención/zona/promedio, asignación de `academic_tutor_user_id`, emisión de cartas de postulación/aceptación/compromiso con QR verificable, monitoreo de bitácoras semanales y emisión de **Magic Links** para `internship_evaluations`).
  - **Acceso Acotado:** `/analitica` (indicadores de cohorte 6.º año: cobertura de ubicación, horas acumuladas hacia las 1440 h, empresas activas por sector y tasas de cierre), `/cartelera/gestion` (Cartelera Editorial acotada a convocatorias de pasantías, inducciones y defensas).
  - **Solo Lectura:** `/proyectos/coordinacion` (consulta de proyectos PEST de 5.º año para identificar competencias y perfiles de estudiantes próximos a pasantía).
- **Acciones y Responsabilidades Clave:**
  1. Mantener actualizado el directorio de empresas aliadas de Ciudad Guayana por sector (*Telemática*, *Aduanas*, *Turismo*, *Administración*) y cupos disponibles.
  2. Ejecutar ubicación directa o asistida por IA de pasantes de 6.º año y asignarles tutor académico del plantel.
  3. Validar propuestas externas de empresas traídas por los estudiantes y generar cartas oficiales verificables en `/verificar`.
  4. Generar y enviar `internship_magic_links` (hash SHA-256, expiración controlada, 1 solo uso) para que el tutor empresarial evalúe sin contraseña en `/evaluar-pasantia/[token]`.
  5. Hacer seguimiento del cumplimiento de las 14 Normas del Informe Final y su defensa.
- **Restricciones Estrictas y Seguridad RLS:**
  - **Sin acceso** a matrícula/inscripciones generales de 1.º–5.º año, aranceles de secretaría, edición de notas MPPE de aula regular, Orientación confidencial ni Roles/Auditoría.
  - Los *Magic Links* jamás exponen datos del resto del expediente escolar al tutor empresarial externo (`tutor_empresarial_externo`).

---

### 3.7 `coordinador_formacion_cientifica` — Coord. Pedag. Admon. para las Áreas de Formación Científica y Tecnológica

- **Identidad y Jerarquía:**
  - **Código:** `coordinador_formacion_cientifica` (`hierarchy_level = 48`).
  - **Dependencia:** Reporta al **Subdirector Académico** (y articula técnicamente con el **Subdirector Técnico**).
  - **Requisito de acceso:** Cuenta Google Workspace `@etcandresbello.org` verificada.
  - **Ruta de inicio:** `/analitica/mencion`.
- **Misión dentro de S.I.G.A.:**
  Supervisar la calidad pedagógica, los planes de evaluación, la práctica en laboratorios y los Proyectos de Economía Socioproductiva y Tecnología (**PEST**) de todas las asignaturas clasificadas en `curriculum_component = 'formacion_cientifica_tecnologica'` a lo largo de las 3 menciones (*Telemática*, *Aduanas* y *Turismo*).
- **Módulos y Rutas a los que accede:**
  - **Control Total / Escritura en su componente:** `/proyectos/coordinacion` (gestión completa de proyectos PEST, fases, aprobaciones, asignación/seguimiento de jurados y nominaciones a Feria Socioproductiva), `/analitica/mencion` (supervisión de asignaturas `PEST`, `ADU-FTA`, `TUR-GSTH`, `TEL-PDSR`, gestión de escenarios base de laboratorio `mention_lab_scenarios` y atención de inasistencias docentes de su componente).
  - **Acceso Acotado:** `/analitica` (BI filtrado exclusivamente a asignaturas de Formación Científica y Tecnológica), `/cartelera/gestion` (publicación de actividades técnicas, ferias científicas y avisos de su área).
  - **Solo Lectura Acotada:** `/control-estudios/gestion` (consulta de planes de estudio y notas de asignaturas de su componente, sin modificar actas), `/pasantias` (lectura de articulación hacia 6.º año), `/aula-virtual` (supervisión de salas `[courseId]` de materias científicas/tecnológicas y laboratorios).
- **Acciones y Responsabilidades Clave:**
  1. Revisar y dar seguimiento al avance de Planes de Evaluación y cumplimiento docente de `PEST`, `ADU-FTA`, `TUR-GSTH` y `TEL-PDSR` en todas las secciones de 1.º a 5.º año.
  2. Coordinar la Feria Socioproductiva anual y validar el progreso metodológico de los equipos PEST.
  3. Aprobar escenarios prácticos en los laboratorios de Telemática, Aduanas y Turismo junto con los coordinadores de mención.
  4. Gestionar sustituciones o actividades de contingencia cuando falte un docente de su área (`teacher_absences`).
- **Restricciones Estrictas y Seguridad RLS:**
  - **Acotado por componente curricular (`curriculum_component = 'formacion_cientifica_tecnologica'`):** No gestiona asignaturas de Formación General ni puede alterar calificaciones consolidadas en `moment_final_grades`.
  - **Sin acceso** a Orientación confidencial, Trámites/Aranceles ni Roles/Auditoría.

---

### 3.8 `coordinador_formacion_general` — Coord. Pedag. Admon. para las Áreas de Formación General

- **Identidad y Jerarquía:**
  - **Código:** `coordinador_formacion_general` (`hierarchy_level = 46`).
  - **Dependencia:** Reporta directamente al **Subdirector Académico**.
  - **Requisito de acceso:** Cuenta Google Workspace `@etcandresbello.org` verificada.
  - **Ruta de inicio:** `/analitica/mencion` *(en vista de Supervisión Pedagógica filtrada a Formación General)*.
- **Misión dentro de S.I.G.A.:**
  Asegurar la continuidad académica, el cumplimiento de los Planes de Evaluación y la reducción de tasas de reprobación en las asignaturas troncales de **Formación General** (`curriculum_component = 'formacion_general'`: *Lengua y Literatura*, *Matemática*, *Idiomas*, *Educación Física*, *Biología, Ambiente y Tecnología*, y *Geografía, Historia y Soberanía Nacional*) de 1.º a 5.º año.
- **Módulos y Rutas a los que accede:**
  - **Control Total / Escritura en su componente:** Panel de Supervisión Pedagógica (`/analitica/mencion` adaptado por componente curricular: seguimiento de Planes de Evaluación, atención y reorganización de `teacher_absences` en docentes de Formación General, seguimiento de incidencias del diario de clases en materias generales).
  - **Acceso Acotado:** `/analitica` (BI filtrado exclusivamente a asignaturas de Formación General: auditoría de "materias filtro" como Matemática, Lengua o Biología, SLA docente de su área y riesgo académico), `/cartelera/gestion` (publicación de olimpiadas académicas, recuperaciones, horarios especiales y avisos de su área).
  - **Solo Lectura Acotada:** `/control-estudios/gestion` (lectura de notas de materias generales para análisis pedagógico, sin editar actas), `/aula-virtual` (supervisión de salas `[courseId]` correspondientes a Formación General).
- **Acciones y Responsabilidades Clave:**
  1. Monitorear el semáforo de carga de Planes de Evaluación y notas de los profesores de áreas generales.
  2. Analizar trimestralmente las materias filtro de Formación General y proponer planes de nivelación antes del cierre de cada Momento Pedagógico.
  3. Atender de inmediato los avisos de inasistencia docente de su componente y coordinar cobertura en aula.
  4. Detectar secciones con alta inasistencia o bajo rendimiento en áreas básicas para activar derivaciones preventivas.
- **Restricciones Estrictas y Seguridad RLS:**
  - **Acotado por componente curricular (`curriculum_component = 'formacion_general'`):** No gestiona laboratorios técnicos de menciones, Feria PEST ni Pasantías de 6.º año.
  - **Sin acceso** a Orientación confidencial, Trámites/Aranceles ni Roles/Auditoría.

---

### 3.9 `coordinador_mencion` — Coordinación de Mención Técnica (*Telemática*, *Aduanas*, *Turismo*)

- **Identidad y Jerarquía:**
  - **Código:** `coordinador_mencion` (`hierarchy_level = 40`).
  - **Dependencia:** Articula pedagógicamente con la **Coord. de Formación Científica y Tecnológica** y reporta a la **Subdirección Técnica / Académica**.
  - **Requisito de acceso:** Cuenta Google Workspace `@etcandresbello.org` verificada + **`user_roles.mencion_id` obligatorio** (acotado a una única mención: `TELEMATICA`, `ADUANAS` o `TURISMO`).
  - **Ruta de inicio:** `/analitica/mencion`.
- **Misión dentro de S.I.G.A.:**
  Velar por la coherencia formativa, el desempeño estudiantil y la calidad de los entornos prácticos de **una mención técnica específica** desde 1.º hasta 6.º año, actuando como enlace cercano con sus secciones, docentes técnicos y pasantes.
- **Módulos y Rutas a los que accede:**
  - **Control Total / Escritura acotada a su `mencion_id`:** `/analitica/mencion` (supervisión académica de sus secciones 1.º–6.º, aprobación de escenarios base en `mention_lab_scenarios` de su especialidad y atención/reorganización de `teacher_absences` en secciones de su mención), `/proyectos/coordinacion` (Feria y Proyectos PEST filtrados a su mención).
  - **Acceso Acotado:** `/analitica` (BI filtrado estrictamente a `sections.mencion_id = user_roles.mencion_id`), `/cartelera/gestion` (publicación de anuncios de su mención).
  - **Solo Lectura Acotada:** `/aula-virtual` (campus y laboratorio exclusivo de su especialidad: `/aula-virtual/telematica`, `/aula-virtual/aduanas` o `/aula-virtual/turismo`), `/pasantias` (lectura de pasantes de 6.º año de su mención).
- **Acciones y Responsabilidades Clave:**
  1. Supervisar asistencia, avance de evaluaciones y rendimiento académico en todas las secciones pertenecientes únicamente a su `mencion_id`.
  2. Estandarizar ejercicios prácticos en los simuladores de S.I.G.A. (SQL/redes en Telemática; aranceles/CIF-FOB/B/L en Aduanas; rutas/eventos/recepción hotelera en Turismo).
  3. Reorganizar actividades o suplencias ante ausencias docentes en sus secciones.
  4. Acompañar la preparación técnica de los proyectos PEST de su mención rumbo a la Feria Socioproductiva.
- **Restricciones Estrictas y Seguridad RLS:**
  - **Aislamiento estricto por `mencion_id`:** La función SQL `siga_user_coord_mencion_id()` impide consultar o editar datos de secciones de otras menciones.
  - **Sin acceso** a Orientación confidencial, Secretaría/Trámites/Aranceles ni Roles/Auditoría.

---

### 3.10 `coordinador_cultura` — Coordinación de Cultura

- **Identidad y Jerarquía:**
  - **Código:** `coordinador_cultura` (`hierarchy_level = 35`).
  - **Dependencia:** Reporta directamente al **Subdirector Académico**.
  - **Requisito de acceso:** Cuenta Google Workspace `@etcandresbello.org` verificada.
  - **Ruta de inicio:** `/cartelera/gestion`.
- **Misión dentro de S.I.G.A.:**
  Planificar, difundir y articular la vida cívica, cultural, patrimonial y conmemorativa de la E.T.C. "Andrés Bello" (lunes cívicos, semana aniversario del 19 de enero, actos culturales, muestras gastronómicas/artísticas y actos de grado), manteniendo informada a toda la comunidad bellista.
- **Módulos y Rutas a los que accede (Alcance Operativo Actual):**
  - **Control Total / Escritura en su ámbito:** `/cartelera/gestion` (Estudio Editorial de Cartelera Escolar con asistente IA para redactar, ilustrar y publicar efemérides, convocatorias culturales, cronogramas cívicos y anuncios del plantel).
  - **Solo Lectura:** `/proyectos/coordinacion` (consulta del calendario, participantes y stands de la Feria Socioproductiva PEST para coordinar logística protocolar, espacios de Patio Central y agenda cultural), `/estudiante/cartelera` (vista pública de cartelera) y `/notificaciones` (bandeja de avisos).
- **Acciones y Responsabilidades Clave:**
  1. Mantener activa la Cartelera Escolar con la agenda cultural, efemérides patrias y celebraciones institucionales.
  2. Apoyar la organización protocolar y logística de ferias socioproductivas, eventos de Turismo/aniversarios y actos de grado en conjunto con Subdirección Académica y las menciones.
- **Restricciones Estrictas y Seguridad RLS:**
  - **Cero acceso académico o administrativo sensible:** No accede a Analítica BI, Roles/Auditoría, Estructura, Inscripciones OCR, Trámites/Aranceles, Notas MPPE, Pasantías ni Orientación confidencial.
- **Extensión Futura Opcional (Documentada para Fase Posterior):**
  - Si en el futuro el plantel decide llevar en S.I.G.A. los **Grupos de Creación, Recreación y Producción (CRP)** (ya contemplados en la escala literal `A–E` de `moment_final_grades`) y un **Calendario Cultural/Cívico** propio, este rol podrá recibir permisos acotados para gestionar inscripciones de grupos CRP, calendario oficial de actos cívicos y registro de asistencia a actividades culturales.

---

## 4. Matriz Maestra de Acceso por Módulo y Permisos Granulares

### 4.1 Leyenda de Niveles de Acceso

| Etiqueta | Significado Operativo y en Base de Datos (RLS) |
| :--- | :--- |
| **Total** | Lectura, creación, edición y acciones operativas completas del módulo en todo el plantel. |
| **Acotado** | Lectura y escritura restringida al alcance del rol (`mencion_id`, `curriculum_component`, cohorte de 6.º año o temática propia). |
| **Lectura** | Consulta global y exportación de reportes (si aplica), sin permisos de escritura ni modificación. |
| **Lectura acotada** | Consulta restringida exclusivamente a los registros de su área, mención, componente o cohorte. |
| **—** | **Sin acceso** (ruta bloqueada en `rbac.ts`, oculta en navegación y denegada por RLS en PostgreSQL). |

### 4.2 Matriz de Acceso a los 11 Módulos / Rutas de S.I.G.A.

| Rol (`roles.code`) | Analítica BI y CDCE (`/analitica`) | Roles y Auditoría (`/analitica/roles`) | Estructura e Inscripciones OCR (`/control-estudios/gestion`) | Trámites, QR y Aranceles (`/control-estudios/tramites`) | Notas MPPE y Pendientes (`/control-estudios/gestion`) | Supervisión Planes, Labs y Ausencias (`/analitica/mencion`) | Feria y Proyectos PEST (`/proyectos/coordinacion`) | Pasantías 6.º Año (`/pasantias`) | Orientación Confidencial K12 (`/control-estudios/orientacion`) | Cartelera Editorial (`/cartelera/gestion`) | Aula Virtual Supervisión (`/aula-virtual`) y Avisos |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`direccion`** | **Total** | **Total** *(asigna roles)* | **Lectura** | **Lectura** *(y revocar QR)* | **Lectura** *(y reapertura)* | **Lectura** | **Lectura** | **Lectura** | **Lectura** *(resguardo legal)* | **Total** | **Lectura** + Avisos |
| **`subdirector_academico`** | **Total** | **Lectura** *(solo auditoría)* | **Lectura** | **Lectura** | **Total** *(supervisión y reapertura)* | **Total** *(todas las áreas)* | **Total** | **Lectura** | **—** *(solo derivar)* | **Total** | **Lectura** + Avisos |
| **`subdirector_tecnico`** | **Acotado** *(técnico y 6.º)* | **—** | **Lectura** | **—** | **Lectura acotada** *(técnicas)* | **Acotado** *(área técnica / labs)* | **Total** | **Total** *(supervisión)* | **—** | **Total** | **Lectura acotada** *(labs técnicos)* + Avisos |
| **`control_estudios`** | **Acotado** *(SLA sec./doc. y CDCE)* | **Lectura** *(solo auditoría notas)* | **Total** | **Total** *(emisión, QR, aranceles)* | **Total** *(cierre, pendientes, actas)* | **—** *(solo ve SLA plan en BI)* | **Lectura** | **Lectura** *(egreso 6.º)* | **—** *(retirar QA shortcut)* | **Total** | Avisos *(sin Aula Virtual)* |
| **`orientacion`** | **Acotado** *(solo riesgo `analytics_student_risk`)* | **—** | **Lectura acotada** *(solo contacto emergencia)* | **—** | **—** | **—** *(recibe derivaciones)* | **—** | **—** | **Total** | **Acotado** *(bienestar)* | Avisos *(sin Aula Virtual)* |
| **`coordinador_pasantias`** | **Acotado** *(cohorte 6.º año)* | **—** | **—** | **—** | **—** | **—** | **Lectura** *(insumo 5.º año)* | **Total** | **—** | **Acotado** *(pasantías)* | Avisos *(sin Aula Virtual)* |
| **`coordinador_formacion_cientifica`** | **Acotado** *(comp. científico-tecnol.)* | **—** | **Lectura acotada** *(malla técnica)* | **—** | **Lectura acotada** *(su componente)* | **Acotado** *(comp. científico + labs)* | **Total** | **Lectura** *(articulación 6.º)* | **—** | **Acotado** *(su área)* | **Lectura acotada** *(su componente)* + Avisos |
| **`coordinador_formacion_general`** | **Acotado** *(comp. general)* | **—** | **Lectura acotada** *(malla general)* | **—** | **Lectura acotada** *(su componente)* | **Acotado** *(comp. general)* | **—** | **—** | **—** | **Acotado** *(su área)* | **Lectura acotada** *(su componente)* + Avisos |
| **`coordinador_mencion`** | **Acotado** *(solo su `mencion_id`)* | **—** | **—** | **—** | **Lectura acotada** *(su `mencion_id`)* | **Acotado** *(su `mencion_id`)* | **Acotado** *(su `mencion_id`)* | **Lectura acotada** *(su `mencion_id`)* | **—** | **Acotado** *(su mención)* | **Lectura acotada** *(lab de su mención)* + Avisos |
| **`coordinador_cultura`** | **—** | **—** | **—** | **—** | **—** | **—** | **Lectura** *(logística actos/feria)* | **—** | **—** | **Total** *(agenda cultural)* | Avisos *(sin Aula Virtual)* |

### 4.3 Catálogo de Permisos Granulares (`permissions` ↔ `role_permissions`)

Para evitar lógica rígida acoplada a nombres de rol sueltos, el catálogo de permisos en `neon/seed/catalogos_base.sql` combina los permisos ya existentes con los nuevos permisos propuestos para esta matriz:

| Código del Permiso (`permissions.code`) | Módulo | Estado | Roles que lo reciben |
| :--- | :--- | :--- | :--- |
| `rbac.assign_roles` | `administracion` | **Existente** | `direccion` |
| `audit.view_logs` | `administracion` | **Propuesto** | `direccion`, `subdirector_academico`, `control_estudios` |
| `analytics.view_institutional` | `analitica` | **Existente** | `direccion`, `subdirector_academico`, `control_estudios` |
| `analytics.view_scoped` | `analitica` | **Propuesto** | `subdirector_tecnico`, `orientacion` *(solo riesgo)*, `coordinador_pasantias` *(6.º)*, `coordinador_formacion_cientifica`, `coordinador_formacion_general`, `coordinador_mencion` |
| `enrollment.manage_structure` | `control_estudios` | **Propuesto** | `control_estudios` *(escritura)*; `direccion`, `subdirector_academico` *(lectura)* |
| `tramites.manage_requests` | `control_estudios` | **Propuesto** | `control_estudios` *(escritura)*; `direccion` *(supervisión/revocación)* |
| `grades.write_open_moment` | `docentes` | **Existente** | `docente`, `control_estudios` |
| `grades.reopen_closed_moment` | `control_estudios` | **Existente** | `direccion`, `subdirector_academico`, `control_estudios` |
| `pedagogy.supervise_area` | `coordinacion` | **Propuesto** | `subdirector_academico` *(global)*, `subdirector_tecnico` *(técnica)*, `coordinador_formacion_cientifica`, `coordinador_formacion_general`, `coordinador_mencion` |
| `menciones.use_labs` | `menciones` | **Existente** | `estudiante`, `docente`, `coordinador_mencion`, `coordinador_formacion_cientifica`, `subdirector_tecnico`, `direccion` |
| `pest.manage_coordination` | `proyectos` | **Propuesto** | `subdirector_academico`, `subdirector_tecnico`, `coordinador_formacion_cientifica`, `coordinador_mencion` *(su mención)* |
| `pasantias.manage_companies` | `pasantias` | **Existente** | `coordinador_pasantias`, `subdirector_tecnico`, `direccion` *(supervisión)* |
| `orientation.read_confidential` | `orientacion` | **Existente** | `orientacion`, `direccion` *(resguardo legal exclusivo)* |
| `bulletin.manage_editorial` | `cartelera` | **Propuesto** | Los 10 roles administrativos (acotado al ámbito de cada coordinación en el caso de las coordinaciones temáticas) |

---

## 5. Modelo Multi-Rol y Selector de Cambio de Vista (Active Role Switcher)

En la realidad operativa de la E.T.C. "Andrés Bello", es frecuente que un miembro del personal ejerza **más de un rol simultáneamente** en `public.user_roles`:
- Un profesor de aula (`docente`) que además funge como `coordinador_formacion_general`, `coordinador_mencion` o `coordinador_pasantias`.
- Una autoridad o coordinador con una encargaduría temporal (`valid_from` / `valid_until`) en un segundo cargo administrativo.

### Reglas de Experiencia de Usuario (UX) — Alternar Vista sin Mezclar Menús

1. **Un solo cargo visible a la vez:** En lugar de apilar todas las rutas de `docente` y de coordinación en una barra lateral interminable, el usuario inicia sesión en su rol de mayor jerarquía (`primaryRole`) y visualiza únicamente el menú de ese rol.
2. **Botón / Selector de Alternancia de Vista:**
   - Cuando el usuario posee **2 o más roles activos** en `user_roles` (`activeRoles.length > 1`), la interfaz muestra un control limpio de **"Alternar vista / Rol activo"** en el encabezado del menú de perfil (y accesible desde la parte superior de la barra lateral).
   - Al seleccionar otro de sus cargos asignados (por ejemplo, cambiar de *Coord. Formación General* a *Docente*, o viceversa), la aplicación actualiza el contexto activo de vista, redirige a la ruta de inicio del rol seleccionado y recalcula instantáneamente los ítems de la barra lateral.
   - Si el usuario tiene **un solo rol activo** (`activeRoles.length === 1`), el selector **no se renderiza**, manteniendo la interfaz minimalista.

### Reglas de Seguridad (Servidor y PostgreSQL RLS)

- **La preferencia de vista nunca otorga privilegios:** El selector únicamente filtra la UI y comunica la vista elegida (por ejemplo mediante cookie firmada / parámetro de sesión validado en servidor contra `activeRoles[]`). Si un usuario intenta forzar en la cookie o URL un rol que no tiene activo en `user_roles`, el servidor lo rechaza (*fail-closed*) y revierte a `primaryRole`.
- **Validación temporal vigente:** Tanto `siga_get_dashboard_session_context` como los helpers RLS deben verificar `ur.is_active = true`, `(ur.valid_from IS NULL OR ur.valid_from <= CURRENT_DATE)` y `(ur.valid_until IS NULL OR ur.valid_until >= CURRENT_DATE)`.
- **Reglas RLS aditivas en BD:** En PostgreSQL, `siga_internal.has_any_role(...)` evalúa los roles vigentes del usuario en `user_roles` para que sus acciones válidas en aula o en coordinación sigan protegidas a nivel de fila sin depender de estado en el navegador.

```mermaid
flowchart LR
    U["Usuario @etcandresbello.org"] --> AUTH["Sesión Better Auth + Neon"]
    AUTH --> UR["Consulta user_roles vigentes"]
    UR --> CHK{"¿Más de 1 rol activo?"}
    CHK -- "No (1 rol)" --> SINGLE["Renderiza solo su rol único (sin selector)"]
    CHK -- "Sí (2+ roles)" --> SW["Muestra botón 'Alternar vista' en Sidebar / Perfil"]
    SW --> ACT["Usuario elige vista (ej. Docente o Coordinador)"]
    ACT --> VAL["Servidor valida rol dentro de activeRoles[]"]
    VAL --> UI["Recarga barra lateral y redirige a ruta inicio del rol"]
```

---

## 6. Unidades del Organigrama Excluidas o Diferidas (Sin Acceso Administrativo)

Para preservar el enfoque académico y la arquitectura limpia de S.I.G.A. (conforme a las exclusiones declaradas en [docs/modulos/README.md](./README.md#L20-L27)), las siguientes unidades del organigrama institucional **no tienen rol ni panel administrativo** en la aplicación:

| Unidad del Organigrama | Decisión | Justificación Arquitectónica y Operativa |
| :--- | :--- | :--- |
| **Subdirector Administrativo** | **Diferido / Opcional** | S.I.G.A. no incluye nómina, contabilidad presupuestaria, compras ni mantenimiento físico. Solo tendría sentido crearle acceso ligero en una etapa posterior si el plantel desea separar la validación de **aranceles/pagos de trámites** (hoy atendida en Control de Estudios) o darle lectura de matrícula en Analítica BI. |
| **Coord. de Recursos para el Aprendizaje (CRA / Biblioteca)** | **Excluida** | El módulo de Biblioteca Escolar fue retirado explícitamente del alcance del sistema (documentado en `docs/modulos/README.md` y ejecutado en la migración `00025_remove_library_module.sql`). Si en el futuro comparte guías digitales o eventos de lectura, puede canalizarse vía docentes en Aula Virtual o Cartelera. |
| **P.A.E. (Programa de Alimentación Escolar)** | **Excluida** | La gestión de comedor, menús e insumos alimentarios está fuera del alcance funcional de S.I.G.A. |
| **Coord. de Bienes Públicos** | **Excluida** | El inventario patrimonial de mobiliario, equipos y bienes nacionales no forma parte del dominio académico de S.I.G.A. |
| **Coord. de Laboratorios y Talleres** | **Sin rol independiente** | El mantenimiento físico e inventario de talleres están excluidos del alcance; la supervisión **académica** de prácticas y escenarios de laboratorio ya está cubierta por **`coordinador_formacion_cientifica`**, **`coordinador_mencion`** y **`subdirector_tecnico`**. *(Solo se reconsideraría si en una fase futura se habilita un módulo de reservas físicas de laboratorios).* |
| **Consejo Educativo** | **Sin acceso** | Órgano consultivo y comunitario externo sin cuentas `@etcandresbello.org`. Recibe informes y estadísticas en PDF/Excel exportados desde Dirección o Control de Estudios y consulta avisos públicos. |
| **O.B.E. (Organización Bolivariana de Estudiantes)** | **Sin acceso administrativo** | Está integrada por estudiantes del plantel; sus miembros ingresan con su cuenta normal de rol **`estudiante`** (`/estudiante`), nunca con privilegios administrativos. |
| **Personal Obrero, Cocineras y Vigilantes** | **Sin acceso** | No operan procesos académicos, evaluativos ni documentales dentro de S.I.G.A. *(Nota: dentro de esa caja del organigrama también se nombra al **Personal Docente**, quienes ya poseen su módulo `/docente` + `/aula-virtual`, y al **Personal Administrativo** de secretaría, quienes operan bajo `control_estudios`).* |

---

## 7. Estado de Implementación y Brechas Resueltas

Esta especificación fue **implementada de forma integral** mediante la migración `neon/migrations/00042_rbac_ten_official_roles_and_multi_role.sql`, la actualización de `neon/seed/catalogos_base.sql` y la capa de autorización de Next.js:

1. **Catálogo SQL y RLS ampliados (`00042` + `catalogos_base.sql`) — Implementado:**
   - Se incorporaron los **10 roles administrativos** más `docente` y `estudiante` con sus jerarquías exactas y los 7 permisos granulares nuevos en `public.permissions` y `public.role_permissions`.
   - Todas las políticas RLS, vistas BI y RPCs (`siga_get_dashboard_session_context`, `siga_get_analytics_bi_overview`, `siga_gestionar_momento_estado`, `siga_registrar_nota_control_estudios`, `siga_derivar_estudiante_orientacion`, pasantías, PEST y cartelera) validan las dos subdirecciones, las dos coordinaciones de componente curricular (`formacion_general` vs. `formacion_cientifica_tecnologica`) y la vigencia temporal (`valid_from` / `valid_until`) en `user_roles`.
2. **Soporte Multi-Rol y Selector "Alternar vista" — Implementado:**
   - `siga_get_dashboard_session_context`, `src/lib/auth/verification.ts` y `src/lib/auth/dashboard-session.ts` devuelven `activeRoles[]` completo y resuelven la preferencia mediante la cookie HttpOnly `siga_active_role` validada en servidor (`POST /api/auth/active-role`) de forma *fail-closed*.
   - `DashboardShell.tsx` renderiza el selector **"Alternar vista / Rol activo"** en el menú de perfil únicamente cuando `activeRoles.length > 1`.
3. **Alineación de `src/lib/auth/rbac.ts`, barra lateral y vistas con modo solo lectura — Implementado:**
   - Todos los módulos (`/analitica`, `/analitica/mencion`, `/analitica/roles`, `/control-estudios/*`, `/pasantias`, `/proyectos/coordinacion`, `/cartelera/gestion`, `/aula-virtual`) aplican alcances reales en servidor, acciones y UI con vistas de solo lectura para roles supervisores.
   - La ruta inicial de `coordinador_mencion` pasó a `/analitica/mencion` y se añadieron pruebas automatizadas en `src/lib/auth/__tests__/rbac.test.ts`.
4. **Cierre de privacidad en Orientación (Retiro de atajo QA) — Implementado:**
   - Eliminado el atajo temporal de `control_estudios` sobre `/control-estudios/orientacion`; el acceso confidencial K12 es exclusivo para **`orientacion`** y **`direccion`**.
5. **Pendiente menor fuera de este alcance:**
   - Evaluar en limpieza posterior el archivo residual `src/app/(dashboard)/representante/page.tsx`, dado que el Portal de Representantes quedó formalmente excluido en `docs/modulos/README.md`.
