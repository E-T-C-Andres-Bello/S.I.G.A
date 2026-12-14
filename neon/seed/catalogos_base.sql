-- ============================================================================
-- S.I.G.A. — Catálogos Base Estructurales (Sin PII ni Contraseñas)
-- Seguro para versionar en Git y aplicar de forma idempotente en entornos nuevos.
-- Incluye: Menciones Técnicas (con Especialidad), Roles RBAC, Permisos,
-- Áreas de Formación oficiales y Planes de Estudio 1.º–6.º año (MPPE)
-- ============================================================================

INSERT INTO public.menciones (code, name, specialty, description, is_active)
VALUES
  (
    'ADUANAS',
    'Aduana',
    'Economía Social',
    'Especialidad Economía Social · Mención Aduana (1.º a 5.º año y Práctica Profesional de 1440 h en 6.º año).',
    true
  ),
  (
    'TURISMO',
    'Turismo',
    'Economía Social',
    'Especialidad Economía Social · Mención Turismo (1.º a 5.º año y Práctica Profesional de 1440 h en 6.º año).',
    true
  ),
  (
    'TELEMATICA',
    'Telemática',
    'Industrial',
    'Especialidad Industrial · Mención Telemática (1.º a 5.º año y Práctica Profesional de 1440 h en 6.º año).',
    true
  )
ON CONFLICT (code) DO UPDATE
  SET name = EXCLUDED.name,
      specialty = EXCLUDED.specialty,
      description = EXCLUDED.description,
      is_active = EXCLUDED.is_active;

INSERT INTO public.roles (code, name, description, hierarchy_level, requires_workspace, is_system, is_active)
VALUES
  ('estudiante', 'Estudiante', 'Alumno regular o pasante de 6.º año (admite acceso provisional inicial por cédula antes de activar Workspace).', 10, false, true, true),
  ('docente', 'Docente', 'Profesor de aula, laboratorio y tutor académico de pasantías.', 20, true, true, true),
  ('coordinador_cultura', 'Coordinación de Cultura', 'Planificación de agenda cívica, cultural, efemérides, actos escolares y difusión en Cartelera.', 35, true, true, true),
  ('coordinador_mencion', 'Coordinación de Mención Técnica', 'Supervisión académica y operativa acotada a una mención técnica específica (Telemática, Aduanas o Turismo).', 40, true, true, true),
  ('coordinador_formacion_general', 'Coord. Formación General', 'Coordinación pedagógica y seguimiento docente en las áreas de Formación General.', 46, true, true, true),
  ('coordinador_formacion_cientifica', 'Coord. Formación Científica y Tecnológica', 'Coordinación pedagógica en Formación Científica, Tecnológica y Productiva, laboratorios y PEST.', 48, true, true, true),
  ('coordinador_pasantias', 'Vinculación y Práctica Profesional (6.º Año)', 'Vinculación con empresas receptoras, matchmaking, cartas QR y seguimiento de 1440 h en 6.º año.', 50, true, true, true),
  ('orientacion', 'Orientación y Bienestar Estudiantil', 'Expediente confidencial cifrado K12, atención de derivaciones, riesgo temprano y bienestar.', 55, true, true, true),
  ('control_estudios', 'Control de Estudios, Registro y Evaluación', 'Periodos, mallas MPPE, inscripciones OCR, horarios, trámites QR/aranceles, notas y auditoría.', 65, true, true, true),
  ('subdirector_tecnico', 'Subdirección Técnica', 'Conducción del área técnico-productiva, menciones, proyectos PEST y Pasantías de 6.º año.', 75, true, true, true),
  ('subdirector_academico', 'Subdirección Académica', 'Supervisión pedagógica transversal de 1.º a 6.º año, evaluación, PEST y auditoría.', 80, true, true, true),
  ('direccion', 'Dirección / Supervisión', 'Autoridad ejecutiva institucional, analítica BI, auditoría inmutable, resguardo K12 y RBAC multi-rol.', 90, true, true, true)
ON CONFLICT (code) DO UPDATE
  SET name = EXCLUDED.name,
      description = EXCLUDED.description,
      hierarchy_level = EXCLUDED.hierarchy_level,
      requires_workspace = EXCLUDED.requires_workspace,
      is_active = EXCLUDED.is_active;

INSERT INTO public.permissions (code, module, description)
VALUES
  ('academic.view_own', 'alumnos', 'Consultar matrícula, calificaciones, asistencia y documentos propios.'),
  ('lms.participate', 'aula_virtual', 'Acceder a guías, entregar tareas, presentar exámenes y usar el Tutor Socrático IA.'),
  ('menciones.use_labs', 'menciones', 'Participar en simuladores y sandboxes prácticos de su mención técnica.'),
  ('grades.write_open_moment', 'docentes', 'Registrar calificaciones dentro de ventanas abiertas de Momento Pedagógico.'),
  ('grades.reopen_closed_moment', 'control_estudios', 'Autorizar reapertura auditada de ventanas de calificación cerradas.'),
  ('attendance.sync_offline', 'asistencia', 'Sincronizar pases de asistencia desde PWA Offline-First y QR.'),
  ('orientation.read_confidential', 'orientacion', 'Acceder al expediente confidencial psicopedagógico bajo RLS estricto.'),
  ('pasantias.manage_companies', 'pasantias', 'Administrar CRM de empresas de Ciudad Guayana, matchmaking y Magic Links.'),
  ('analytics.view_institutional', 'analitica', 'Consultar tableros BI globales, Radar SLA, materias filtro y reportes CDCE.'),
  ('analytics.view_scoped', 'analitica', 'Consultar analítica BI acotada al alcance del rol (mención, componente, riesgo o 6.º año).'),
  ('audit.view_logs', 'administracion', 'Consultar la bitácora inmutable de auditoría académica y salud del sistema.'),
  ('enrollment.manage_structure', 'control_estudios', 'Administrar períodos, secciones, mallas curriculares, horarios e inscripciones.'),
  ('tramites.manage_requests', 'control_estudios', 'Atender solicitudes estudiantiles, validar aranceles y emitir/revocar documentos QR.'),
  ('pedagogy.supervise_area', 'coordinacion', 'Supervisar planes de evaluación, escenarios de laboratorio e inasistencias docentes de su área.'),
  ('pest.manage_coordination', 'proyectos', 'Gestionar feria socioproductiva, jurados, rúbricas e informes de proyectos PEST.'),
  ('bulletin.manage_editorial', 'cartelera', 'Redactar, ilustrar y publicar comunicados y agenda en la Cartelera Escolar.'),
  ('rbac.assign_roles', 'administracion', 'Registrar personal y asignar o revocar roles institucionales en user_roles.')
ON CONFLICT (code) DO UPDATE
  SET module = EXCLUDED.module,
      description = EXCLUDED.description;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON (
    (r.code = 'estudiante' AND p.code IN ('academic.view_own', 'lms.participate', 'menciones.use_labs'))
    OR (r.code = 'docente' AND p.code IN ('lms.participate', 'menciones.use_labs', 'grades.write_open_moment', 'attendance.sync_offline'))
    OR (r.code = 'coordinador_cultura' AND p.code IN ('bulletin.manage_editorial'))
    OR (r.code = 'coordinador_mencion' AND p.code IN ('menciones.use_labs', 'analytics.view_scoped', 'pedagogy.supervise_area', 'pest.manage_coordination', 'bulletin.manage_editorial'))
    OR (r.code = 'coordinador_formacion_general' AND p.code IN ('analytics.view_scoped', 'pedagogy.supervise_area', 'bulletin.manage_editorial'))
    OR (r.code = 'coordinador_formacion_cientifica' AND p.code IN ('menciones.use_labs', 'analytics.view_scoped', 'pedagogy.supervise_area', 'pest.manage_coordination', 'bulletin.manage_editorial'))
    OR (r.code = 'coordinador_pasantias' AND p.code IN ('pasantias.manage_companies', 'analytics.view_scoped', 'bulletin.manage_editorial'))
    OR (r.code = 'orientacion' AND p.code IN ('orientation.read_confidential', 'analytics.view_scoped', 'bulletin.manage_editorial'))
    OR (r.code = 'control_estudios' AND p.code IN ('grades.write_open_moment', 'grades.reopen_closed_moment', 'analytics.view_institutional', 'audit.view_logs', 'enrollment.manage_structure', 'tramites.manage_requests', 'bulletin.manage_editorial'))
    OR (r.code = 'subdirector_tecnico' AND p.code IN ('analytics.view_scoped', 'pedagogy.supervise_area', 'menciones.use_labs', 'pest.manage_coordination', 'pasantias.manage_companies', 'bulletin.manage_editorial'))
    OR (r.code = 'subdirector_academico' AND p.code IN ('analytics.view_institutional', 'audit.view_logs', 'grades.reopen_closed_moment', 'pedagogy.supervise_area', 'pest.manage_coordination', 'bulletin.manage_editorial'))
    OR (r.code = 'direccion')
  )
ON CONFLICT DO NOTHING;

-- Áreas de Formación oficiales MPPE (Transformación Curricular Escuelas Técnicas)
INSERT INTO public.subjects (code, name, grading_scale, passing_threshold, is_technical_core)
VALUES
  -- Formación General (y transversal)
  ('LYL', 'Lengua y Literatura', 'NUMERIC_1_20', 10, false),
  ('MAT', 'Matemática', 'NUMERIC_1_20', 10, false),
  ('IDI', 'Idiomas', 'NUMERIC_1_20', 10, false),
  ('EDF', 'Educación Física', 'NUMERIC_1_20', 10, false),
  ('BAT', 'Biología, Ambiente y Tecnología', 'NUMERIC_1_20', 10, false),
  ('GHSN', 'Geografía, Historia y Soberanía Nacional', 'NUMERIC_1_20', 10, false),

  -- Formación Científica, Tecnológica y Productiva
  ('PEST', 'Proyecto de Economía Socioproductiva y Tecnología', 'NUMERIC_1_20', 10, true),
  ('ADU-FTA', 'Fundamentos y Técnicas de Aduana', 'NUMERIC_1_20', 10, true),
  ('TUR-GSTH', 'Gestión y Administración de Servicios Turísticos y Hoteleros', 'NUMERIC_1_20', 10, true),
  ('TEL-PDSR', 'Programación y Diseño de Software y Redes', 'NUMERIC_1_20', 10, true),

  -- Práctica Vocacional y Profesional
  ('OVS', 'Orientación y Vinculación Sociolaboral', 'NUMERIC_1_20', 10, false),
  ('PPRO', 'Práctica Profesional', 'NUMERIC_1_20', 10, true)
ON CONFLICT (code) DO UPDATE
  SET name = EXCLUDED.name,
      grading_scale = EXCLUDED.grading_scale,
      passing_threshold = EXCLUDED.passing_threshold,
      is_technical_core = EXCLUDED.is_technical_core;

-- Planes de Estudio oficiales completos (1.º a 6.º año) para las 3 menciones
-- Carga semanal: 1.º y 2.º = 40 h/sem · 3.º, 4.º y 5.º = 42 h/sem · 6.º = 1440 h/año escolar
WITH plan(mencion_code, grade_year, subject_code, weekly_hours, annual_hours, curriculum_component, display_order) AS (
  VALUES
    -- ========================================================================
    -- ESPECIALIDAD: ECONOMÍA SOCIAL · MENCIÓN: ADUANA
    -- ========================================================================
    -- 1.º Año (40 h/sem)
    ('ADUANAS', 1, 'LYL',     3,  NULL, 'formacion_general',                1),
    ('ADUANAS', 1, 'MAT',     4,  NULL, 'formacion_general',                2),
    ('ADUANAS', 1, 'IDI',     3,  NULL, 'formacion_general',                3),
    ('ADUANAS', 1, 'EDF',     2,  NULL, 'formacion_general',                4),
    ('ADUANAS', 1, 'BAT',     4,  NULL, 'formacion_general',                5),
    ('ADUANAS', 1, 'GHSN',    4,  NULL, 'formacion_general',                6),
    ('ADUANAS', 1, 'PEST',    8,  NULL, 'formacion_cientifica_tecnologica', 7),
    ('ADUANAS', 1, 'ADU-FTA', 8,  NULL, 'formacion_cientifica_tecnologica', 8),
    ('ADUANAS', 1, 'OVS',     4,  NULL, 'practica_vocacional_profesional',  9),

    -- 2.º Año (40 h/sem)
    ('ADUANAS', 2, 'LYL',     3,  NULL, 'formacion_general',                1),
    ('ADUANAS', 2, 'MAT',     4,  NULL, 'formacion_general',                2),
    ('ADUANAS', 2, 'IDI',     3,  NULL, 'formacion_general',                3),
    ('ADUANAS', 2, 'EDF',     2,  NULL, 'formacion_general',                4),
    ('ADUANAS', 2, 'BAT',     4,  NULL, 'formacion_general',                5),
    ('ADUANAS', 2, 'GHSN',    4,  NULL, 'formacion_general',                6),
    ('ADUANAS', 2, 'PEST',    8,  NULL, 'formacion_cientifica_tecnologica', 7),
    ('ADUANAS', 2, 'ADU-FTA', 8,  NULL, 'formacion_cientifica_tecnologica', 8),
    ('ADUANAS', 2, 'OVS',     4,  NULL, 'practica_vocacional_profesional',  9),

    -- 3.º Año (42 h/sem)
    ('ADUANAS', 3, 'LYL',     4,  NULL, 'formacion_general',                1),
    ('ADUANAS', 3, 'MAT',     4,  NULL, 'formacion_general',                2),
    ('ADUANAS', 3, 'IDI',     4,  NULL, 'formacion_general',                3),
    ('ADUANAS', 3, 'EDF',     2,  NULL, 'formacion_general',                4),
    ('ADUANAS', 3, 'BAT',     8,  NULL, 'formacion_general',                5),
    ('ADUANAS', 3, 'GHSN',    2,  NULL, 'formacion_general',                6),
    ('ADUANAS', 3, 'PEST',    8,  NULL, 'formacion_cientifica_tecnologica', 7),
    ('ADUANAS', 3, 'ADU-FTA', 8,  NULL, 'formacion_cientifica_tecnologica', 8),
    ('ADUANAS', 3, 'OVS',     2,  NULL, 'practica_vocacional_profesional',  9),

    -- 4.º Año (42 h/sem)
    ('ADUANAS', 4, 'LYL',     4,  NULL, 'formacion_general',                1),
    ('ADUANAS', 4, 'MAT',     4,  NULL, 'formacion_general',                2),
    ('ADUANAS', 4, 'IDI',     4,  NULL, 'formacion_general',                3),
    ('ADUANAS', 4, 'BAT',     8,  NULL, 'formacion_general',                5),
    ('ADUANAS', 4, 'GHSN',    2,  NULL, 'formacion_general',                6),
    ('ADUANAS', 4, 'PEST',    8,  NULL, 'formacion_cientifica_tecnologica', 7),
    ('ADUANAS', 4, 'ADU-FTA', 10, NULL, 'formacion_cientifica_tecnologica', 8),
    ('ADUANAS', 4, 'OVS',     2,  NULL, 'practica_vocacional_profesional',  9),

    -- 5.º Año (42 h/sem)
    ('ADUANAS', 5, 'LYL',     4,  NULL, 'formacion_general',                1),
    ('ADUANAS', 5, 'MAT',     4,  NULL, 'formacion_general',                2),
    ('ADUANAS', 5, 'IDI',     4,  NULL, 'formacion_general',                3),
    ('ADUANAS', 5, 'BAT',     8,  NULL, 'formacion_general',                5),
    ('ADUANAS', 5, 'GHSN',    2,  NULL, 'formacion_general',                6),
    ('ADUANAS', 5, 'PEST',    8,  NULL, 'formacion_cientifica_tecnologica', 7),
    ('ADUANAS', 5, 'ADU-FTA', 10, NULL, 'formacion_cientifica_tecnologica', 8),
    ('ADUANAS', 5, 'OVS',     2,  NULL, 'practica_vocacional_profesional',  9),

    -- 6.º Año (1440 h año escolar)
    ('ADUANAS', 6, 'PPRO',    0,  1440, 'practica_vocacional_profesional',  10),

    -- ========================================================================
    -- ESPECIALIDAD: ECONOMÍA SOCIAL · MENCIÓN: TURISMO
    -- ========================================================================
    -- 1.º Año (40 h/sem)
    ('TURISMO', 1, 'LYL',      3, NULL, 'formacion_general',                1),
    ('TURISMO', 1, 'MAT',      4, NULL, 'formacion_general',                2),
    ('TURISMO', 1, 'EDF',      2, NULL, 'formacion_general',                3),
    ('TURISMO', 1, 'BAT',      4, NULL, 'formacion_general',                4),
    ('TURISMO', 1, 'GHSN',     4, NULL, 'formacion_general',                5),
    ('TURISMO', 1, 'PEST',     8, NULL, 'formacion_cientifica_tecnologica', 6),
    ('TURISMO', 1, 'TUR-GSTH', 8, NULL, 'formacion_cientifica_tecnologica', 7),
    ('TURISMO', 1, 'IDI',      3, NULL, 'formacion_cientifica_tecnologica', 8),
    ('TURISMO', 1, 'OVS',      4, NULL, 'practica_vocacional_profesional',  9),

    -- 2.º Año (40 h/sem)
    ('TURISMO', 2, 'LYL',      3, NULL, 'formacion_general',                1),
    ('TURISMO', 2, 'MAT',      4, NULL, 'formacion_general',                2),
    ('TURISMO', 2, 'EDF',      2, NULL, 'formacion_general',                3),
    ('TURISMO', 2, 'BAT',      4, NULL, 'formacion_general',                4),
    ('TURISMO', 2, 'GHSN',     4, NULL, 'formacion_general',                5),
    ('TURISMO', 2, 'PEST',     8, NULL, 'formacion_cientifica_tecnologica', 6),
    ('TURISMO', 2, 'TUR-GSTH', 8, NULL, 'formacion_cientifica_tecnologica', 7),
    ('TURISMO', 2, 'IDI',      3, NULL, 'formacion_cientifica_tecnologica', 8),
    ('TURISMO', 2, 'OVS',      4, NULL, 'practica_vocacional_profesional',  9),

    -- 3.º Año (42 h/sem)
    ('TURISMO', 3, 'LYL',      4, NULL, 'formacion_general',                1),
    ('TURISMO', 3, 'MAT',      4, NULL, 'formacion_general',                2),
    ('TURISMO', 3, 'EDF',      2, NULL, 'formacion_general',                3),
    ('TURISMO', 3, 'BAT',      8, NULL, 'formacion_general',                4),
    ('TURISMO', 3, 'GHSN',     2, NULL, 'formacion_general',                5),
    ('TURISMO', 3, 'PEST',     8, NULL, 'formacion_cientifica_tecnologica', 6),
    ('TURISMO', 3, 'TUR-GSTH', 8, NULL, 'formacion_cientifica_tecnologica', 7),
    ('TURISMO', 3, 'IDI',      4, NULL, 'formacion_cientifica_tecnologica', 8),
    ('TURISMO', 3, 'OVS',      2, NULL, 'practica_vocacional_profesional',  9),

    -- 4.º Año (42 h/sem)
    ('TURISMO', 4, 'LYL',      4, NULL, 'formacion_general',                1),
    ('TURISMO', 4, 'MAT',      4, NULL, 'formacion_general',                2),
    ('TURISMO', 4, 'BAT',      8, NULL, 'formacion_general',                4),
    ('TURISMO', 4, 'GHSN',     2, NULL, 'formacion_general',                5),
    ('TURISMO', 4, 'PEST',     8, NULL, 'formacion_cientifica_tecnologica', 6),
    ('TURISMO', 4, 'TUR-GSTH', 8, NULL, 'formacion_cientifica_tecnologica', 7),
    ('TURISMO', 4, 'IDI',      6, NULL, 'formacion_cientifica_tecnologica', 8),
    ('TURISMO', 4, 'OVS',      2, NULL, 'practica_vocacional_profesional',  9),

    -- 5.º Año (42 h/sem)
    ('TURISMO', 5, 'LYL',      4, NULL, 'formacion_general',                1),
    ('TURISMO', 5, 'MAT',      4, NULL, 'formacion_general',                2),
    ('TURISMO', 5, 'BAT',      8, NULL, 'formacion_general',                4),
    ('TURISMO', 5, 'GHSN',     2, NULL, 'formacion_general',                5),
    ('TURISMO', 5, 'PEST',     8, NULL, 'formacion_cientifica_tecnologica', 6),
    ('TURISMO', 5, 'TUR-GSTH', 8, NULL, 'formacion_cientifica_tecnologica', 7),
    ('TURISMO', 5, 'IDI',      6, NULL, 'formacion_cientifica_tecnologica', 8),
    ('TURISMO', 5, 'OVS',      2, NULL, 'practica_vocacional_profesional',  9),

    -- 6.º Año (1440 h año escolar)
    ('TURISMO', 6, 'PPRO',     0, 1440, 'practica_vocacional_profesional',  10),

    -- ========================================================================
    -- ESPECIALIDAD: INDUSTRIAL · MENCIÓN: TELEMÁTICA
    -- ========================================================================
    -- 1.º Año (40 h/sem)
    ('TELEMATICA', 1, 'LYL',      3,  NULL, 'formacion_general',                1),
    ('TELEMATICA', 1, 'MAT',      4,  NULL, 'formacion_general',                2),
    ('TELEMATICA', 1, 'IDI',      3,  NULL, 'formacion_general',                3),
    ('TELEMATICA', 1, 'EDF',      2,  NULL, 'formacion_general',                4),
    ('TELEMATICA', 1, 'BAT',      4,  NULL, 'formacion_general',                5),
    ('TELEMATICA', 1, 'GHSN',     4,  NULL, 'formacion_general',                6),
    ('TELEMATICA', 1, 'PEST',     8,  NULL, 'formacion_cientifica_tecnologica', 7),
    ('TELEMATICA', 1, 'TEL-PDSR', 8,  NULL, 'formacion_cientifica_tecnologica', 8),
    ('TELEMATICA', 1, 'OVS',      4,  NULL, 'practica_vocacional_profesional',  9),

    -- 2.º Año (40 h/sem)
    ('TELEMATICA', 2, 'LYL',      3,  NULL, 'formacion_general',                1),
    ('TELEMATICA', 2, 'MAT',      4,  NULL, 'formacion_general',                2),
    ('TELEMATICA', 2, 'IDI',      3,  NULL, 'formacion_general',                3),
    ('TELEMATICA', 2, 'EDF',      2,  NULL, 'formacion_general',                4),
    ('TELEMATICA', 2, 'BAT',      4,  NULL, 'formacion_general',                5),
    ('TELEMATICA', 2, 'GHSN',     4,  NULL, 'formacion_general',                6),
    ('TELEMATICA', 2, 'PEST',     8,  NULL, 'formacion_cientifica_tecnologica', 7),
    ('TELEMATICA', 2, 'TEL-PDSR', 8,  NULL, 'formacion_cientifica_tecnologica', 8),
    ('TELEMATICA', 2, 'OVS',      4,  NULL, 'practica_vocacional_profesional',  9),

    -- 3.º Año (42 h/sem)
    ('TELEMATICA', 3, 'LYL',      4,  NULL, 'formacion_general',                1),
    ('TELEMATICA', 3, 'MAT',      4,  NULL, 'formacion_general',                2),
    ('TELEMATICA', 3, 'IDI',      4,  NULL, 'formacion_general',                3),
    ('TELEMATICA', 3, 'EDF',      2,  NULL, 'formacion_general',                4),
    ('TELEMATICA', 3, 'BAT',      8,  NULL, 'formacion_general',                5),
    ('TELEMATICA', 3, 'GHSN',     2,  NULL, 'formacion_general',                6),
    ('TELEMATICA', 3, 'PEST',     8,  NULL, 'formacion_cientifica_tecnologica', 7),
    ('TELEMATICA', 3, 'TEL-PDSR', 8,  NULL, 'formacion_cientifica_tecnologica', 8),
    ('TELEMATICA', 3, 'OVS',      2,  NULL, 'practica_vocacional_profesional',  9),

    -- 4.º Año (42 h/sem)
    ('TELEMATICA', 4, 'LYL',      4,  NULL, 'formacion_general',                1),
    ('TELEMATICA', 4, 'MAT',      4,  NULL, 'formacion_general',                2),
    ('TELEMATICA', 4, 'IDI',      4,  NULL, 'formacion_general',                3),
    ('TELEMATICA', 4, 'BAT',      8,  NULL, 'formacion_general',                5),
    ('TELEMATICA', 4, 'GHSN',     2,  NULL, 'formacion_general',                6),
    ('TELEMATICA', 4, 'PEST',     8,  NULL, 'formacion_cientifica_tecnologica', 7),
    ('TELEMATICA', 4, 'TEL-PDSR', 10, NULL, 'formacion_cientifica_tecnologica', 8),
    ('TELEMATICA', 4, 'OVS',      2,  NULL, 'practica_vocacional_profesional',  9),

    -- 5.º Año (42 h/sem)
    ('TELEMATICA', 5, 'LYL',      4,  NULL, 'formacion_general',                1),
    ('TELEMATICA', 5, 'MAT',      4,  NULL, 'formacion_general',                2),
    ('TELEMATICA', 5, 'IDI',      4,  NULL, 'formacion_general',                3),
    ('TELEMATICA', 5, 'BAT',      8,  NULL, 'formacion_general',                5),
    ('TELEMATICA', 5, 'GHSN',     2,  NULL, 'formacion_general',                6),
    ('TELEMATICA', 5, 'PEST',     8,  NULL, 'formacion_cientifica_tecnologica', 7),
    ('TELEMATICA', 5, 'TEL-PDSR', 10, NULL, 'formacion_cientifica_tecnologica', 8),
    ('TELEMATICA', 5, 'OVS',      2,  NULL, 'practica_vocacional_profesional',  9),

    -- 6.º Año (1440 h año escolar)
    ('TELEMATICA', 6, 'PPRO',     0,  1440, 'practica_vocacional_profesional',  10)
)
INSERT INTO public.curriculum_subjects (
  mencion_id,
  subject_id,
  grade_year,
  weekly_hours,
  annual_hours,
  curriculum_component,
  display_order,
  is_active
)
SELECT
  m.id,
  s.id,
  p.grade_year,
  p.weekly_hours,
  p.annual_hours,
  p.curriculum_component,
  p.display_order,
  true
  FROM plan p
  JOIN public.menciones m ON m.code = p.mencion_code
  JOIN public.subjects s ON s.code = p.subject_code
ON CONFLICT (mencion_id, subject_id, grade_year) DO UPDATE
  SET weekly_hours = EXCLUDED.weekly_hours,
      annual_hours = EXCLUDED.annual_hours,
      curriculum_component = EXCLUDED.curriculum_component,
      display_order = EXCLUDED.display_order,
      is_active = true;

-- Bucket institucional de fotografías de perfil / carnet (.webp <= 512 KB)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'student-avatars',
  'student-avatars',
  true,
  524288,
  ARRAY['image/webp']
)
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Aranceles institucionales iniciales por tipo de trámite (editables desde Control de Estudios / Dirección)
INSERT INTO public.tramite_fee_configs (request_type, amount_bs, is_active, notes)
VALUES
  ('constancia_estudio', 500.00, true, 'Arancel administrativo para emisión de constancia de estudio.'),
  ('constancia_inscripcion', 500.00, true, 'Arancel administrativo para emisión de constancia de inscripción.'),
  ('solvencia', 500.00, true, 'Arancel administrativo para emisión de solvencia institucional.'),
  ('revision_notas', 0.00, true, 'Trámite académico exento de arancel.'),
  ('activacion_workspace', 0.00, true, 'Activación de cuenta institucional sin costo.')
ON CONFLICT (request_type) DO NOTHING;

-- Configuración inicial de canales de pago institucionales (sin PII real; editable en panel)
INSERT INTO public.institution_payment_settings (
  id,
  pago_movil_bank,
  pago_movil_phone,
  pago_movil_rif_or_ci,
  account_holder_name,
  transfer_account_number,
  cashier_instructions,
  allow_exoneration_request
)
VALUES (
  1,
  NULL,
  NULL,
  NULL,
  'E.T.C. "Andrés Bello" — Administración / Control de Estudios',
  NULL,
  'También puedes cancelar presencialmente en la taquilla de Control de Estudios (lunes a viernes en horario escolar) indicando el código de tu solicitud.',
  true
)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- Catálogo dinámico de Módulo 1.13: Guías, Normas Oficiales, Capítulos,
-- Formatos Descargables y Brand Guidelines (E.T.C. "Andrés Bello" · 1440 h)
-- Basado en el documento institucional "14 Normas para Elaborar el Informe y Exposición"
-- ============================================================================

INSERT INTO public.internship_guide_resources (
  slug,
  resource_kind,
  title,
  subtitle,
  summary,
  body_markdown,
  mencion_code,
  file_url,
  pdf_template_key,
  metadata_json,
  display_order,
  is_official_institution,
  is_active
)
VALUES
  -- Manuales oficiales
  (
    'normas-oficiales-informe-etc',
    'manual',
    '14 Normas Oficiales para Elaborar el Informe y Exposición',
    'Documento institucional original · Coordinación de Pasantía E.T.C. "Andrés Bello"',
    'Normativa oficial del plantel sobre márgenes, tipografía, interlineado, tercera persona, esquema de capítulos, carátula, portada, cronograma y anexos.',
    'Documento base oficial de la Coordinación de Pasantías de la Escuela Técnica Comercial "Andrés Bello" (Municipio Escolar Caroní, Puerto Ordaz). Define las reglas de presentación, encuadernación, citas bibliográficas y estructura obligatoria de los tres capítulos del informe final.',
    NULL,
    '/guias/14%20NORMAS%20PARA%20ELABORAR%20EL%20INFORME%20Y%20EXPOSICI%C3%93N%20(13).pdf',
    'manual_pasante',
    '{"min_pages": 30, "delivery_business_days": 5, "target_hours": 1440}'::jsonb,
    1,
    true,
    true
  ),
  (
    'guia-integral-pasante-siga',
    'manual',
    'Manual Integral del Pasante — Práctica Profesional (1440 h)',
    'Compendio adaptado a las 3 menciones vigentes (Telemática, Aduana y Turismo)',
    'Reúne requisitos de ingreso, conducta en entrevista empresarial, registro semanal de horas, estructura del informe y criterios de defensa final.',
    'Incluye la normativa institucional vigente de la E.T.C. "Andrés Bello", las fases de inducción y ejecución de 1440 horas, las pautas de redacción técnica en tercera persona y los criterios de evaluación empresarial y académica.',
    NULL,
    NULL,
    'manual_pasante',
    '{"target_hours": 1440, "mentions": ["Telemática", "Aduana", "Turismo"]}'::jsonb,
    2,
    true,
    true
  ),

  -- Formatos oficiales descargables en PDF (pre-llenados en navegador)
  (
    'formato-caratula-portada',
    'format_template',
    'Formato Oficial de Carátula y Portada (Figuras 1 y 2)',
    'Membrete con ambos logotipos (E.T.C. y MPPE) conforme a las 14 Normas',
    'Genera tu Carátula (sin cédula) y Portada (con cédula) respetando la prohibición de imágenes de la empresa y el formato oficial del plantel.',
    NULL,
    NULL,
    NULL,
    'caratula_portada',
    '{"binding_colors": {"TELEMATICA": "Cartulina Azul con anillos negros", "ADUANAS": "Cartulina Roja / Vinotinto con anillos negros", "TURISMO": "Cartulina Verde / Institucional según Coordinación con anillos negros"}}'::jsonb,
    10,
    true,
    true
  ),
  (
    'formato-planilla-postulacion',
    'format_template',
    'Planilla de Registro y Postulación de Pasantía',
    'Datos del pasante, mención, empresa receptora y tutores asignados',
    'Formato institucional pre-llenado con tu ficha estudiantil para consignar ante Coordinación de Pasantías al iniciar el proceso de ubicación.',
    NULL,
    NULL,
    NULL,
    'planilla_postulacion',
    '{"requires_signature": ["Pasante", "Coordinación de Pasantías"]}'::jsonb,
    11,
    true,
    true
  ),
  (
    'formato-control-horas',
    'format_template',
    'Control de Asistencia y Cronograma Semanal (Figura 4)',
    'Hoja oficial de registro semanal de actividades y horas hacia las 1440 h',
    'Planilla lista para imprimir y firmar semana a semana por el tutor empresarial, consolidando las actividades ya registradas en tu bitácora digital.',
    NULL,
    NULL,
    NULL,
    'control_horas',
    '{"target_hours": 1440, "max_weekly_hours": 45}'::jsonb,
    12,
    true,
    true
  ),
  (
    'formato-carta-postulacion',
    'format_template',
    'Modelo de Carta de Postulación y Aceptación Empresarial',
    'Borrador de referencia para presentar en entrevista ante la empresa receptora',
    'Plantilla institucional de referencia dirigida a Recursos Humanos de empresas de Ciudad Guayana (la carta sellada definitiva se tramita en Coordinación).',
    NULL,
    NULL,
    NULL,
    'carta_postulacion',
    '{"note": "Documento modelo de referencia; requiere firma y sello de Coordinación de Pasantías para validez formal."}'::jsonb,
    13,
    true,
    true
  ),
  (
    'formato-rubrica-evaluacion',
    'format_template',
    'Rúbrica de Evaluación Empresarial y Académica',
    'Instrumento de valoración de desempeño técnico, puntualidad, informe y defensa',
    'Detalla los criterios que evalúan tu tutor empresarial y tu tutor académico (escala 1–20 MPPE) para la calificación definitiva de Práctica Profesional.',
    NULL,
    NULL,
    NULL,
    'rubrica_evaluacion',
    '{"scale": "1-20 MPPE"}'::jsonb,
    14,
    true,
    true
  ),

  -- Normas de presentación (reglas oficiales de la E.T.C. "Andrés Bello")
  (
    'regla-margenes-tipografia',
    'normative_rule',
    'Márgenes, Papel y Tipografía Oficial',
    'Papel bond tamaño carta base 20 · Times New Roman 12 o Arial 11',
    'Margen izquierdo 4 cm; superior, inferior y derecho 3 cm. Interlineado 1,5 entre líneas, espacio sencillo entre párrafos y doble entre título y párrafo.',
    NULL,
    NULL,
    NULL,
    NULL,
    '{"rules": ["Papel bond tamaño carta, base 20, transcrito en computadora.", "Márgenes obligatorios: Izquierdo 4 cm · Superior 3 cm · Inferior 3 cm · Derecho 3 cm.", "Tipografía: Times New Roman 12 pt o Arial 11 pt (títulos en MAYÚSCULA centrados en negrita).", "Interlineado 1,5 entre líneas; espacio sencillo entre párrafos; doble espacio entre título/subtítulo y párrafo.", "Párrafos justificados con sangría de 5 espacios al inicio de cada párrafo."]}'::jsonb,
    20,
    true,
    true
  ),
  (
    'regla-redaccion-numeracion',
    'normative_rule',
    'Redacción en Tercera Persona, Pasado y Paginación',
    'Extensión mínima 30 páginas (sin tablas ni gráficos) · Entrega en 5 días hábiles',
    'Redactar estrictamente en tercera persona y verbos en tiempo pasado. Numerar en la parte inferior centrada a partir de la Introducción.',
    NULL,
    NULL,
    NULL,
    NULL,
    '{"rules": ["Redactar siempre en tercera persona impersonal (evitar yo, tú, él, nosotros).", "Escribir todos los verbos de actividades ejecutadas en tiempo pasado.", "Numeración en la parte inferior centrada a partir de la Introducción (Carátula, Portada e Índice NO se numeran).", "Cada capítulo inicia en una hoja nueva: CAPÍTULO I centrado en mayúscula y a doble espacio su título.", "No dejar títulos ni subtítulos solos al final de una página.", "Extensión no menor a 30 páginas (sin incluir tablas ni gráficos) y entrega al Tutor Académico dentro de los 5 días hábiles posteriores a culminar la pasantía."]}'::jsonb,
    21,
    true,
    true
  ),
  (
    'regla-figuras-anexos-citas',
    'normative_rule',
    'Figuras, Anexos, Bibliografía y Encuadernación',
    'Identificación de evidencias, citas formato Arias y anillado negro por mención',
    'Figuras numeradas dentro del texto (Figura 1), anexos con letras en mayúscula al pie (Anexo A), bibliografía a 1 espacio con sangría francesa y anillado negro.',
    NULL,
    NULL,
    NULL,
    NULL,
    '{"rules": ["Tablas, cuadros, gráficos y figuras dentro del contenido van numerados e identificados sin salirse de los márgenes (ej. Figura 1. Estructura Organizativa).", "Anexos al final identificados con letras mayúsculas en negrita al pie de la imagen (ej. Anexo A. Pantalla del sistema).", "Bibliografía a 1 espacio entre líneas con sangría de 5 espacios en la segunda línea (Autor, año, título, ciudad, editorial; o fuente electrónica con URL y fecha de consulta).", "Encuadernado o anillado negro con cartulina según mención (Azul: Telemática · Rojo/Vinotinto: Aduana · Verde/Institucional: Turismo, validando con Coordinación)."]}'::jsonb,
    22,
    true,
    true
  ),

  -- Capítulos oficiales del Informe Final (Guía paso a paso)
  (
    'capitulo-preliminares-introduccion',
    'report_chapter',
    'Preliminares: Carátula, Portada, Índice e Introducción',
    'Inicio del informe · La numeración comienza en la Introducción (Pág. 1)',
    'Membrete con escudo del plantel y logo MPPE (sin fotos de la empresa ni pasantes), índice en tabla sin bordes e introducción con alcance, limitaciones y duración.',
    'La Carátula (cartulina del color de la mención) y la Portada llevan ambos logotipos oficiales y el título estándar: "Descripción de las Pasantías realizadas en el Departamento de ___ de la Empresa ___". La Introducción resume en párrafos el desarrollo de la práctica, facilidades y limitaciones encontradas, experiencia laboral y estructura del documento.',
    NULL,
    NULL,
    'caratula_portada',
    '{"subsections": ["Carátula (sin cédula, sin imágenes de la empresa)", "Portada (con nombre completo y C.I.)", "Índice general elaborado con tabla sin bordes", "Introducción (recuento, limitaciones/facilidades, experiencia y duración)"]}'::jsonb,
    30,
    true,
    true
  ),
  (
    'capitulo-1-estructura-organizativa',
    'report_chapter',
    'CAPÍTULO I · Estructura Organizativa y Políticas Tecnológicas',
    'Contexto de la empresa receptora y del departamento asignado',
    'Reseña histórica, misión, visión, objetivos, organigrama resaltando tu unidad (Figura 5) y políticas tecnológicas (equipos, redes y software utilizado).',
    'Describe integralmente la empresa u organismo receptor en Ciudad Guayana y el departamento específico donde se cumplió la pasantía. En Políticas Tecnológicas detalla equipos electrónicos/mecánicos, infraestructura de red, hardware y software operativo o de aplicación empleado en el área.',
    NULL,
    NULL,
    NULL,
    '{"subsections": ["Funcionamiento de la Empresa y de la Unidad/Departamento", "Reseña Histórica, Misión, Visión y Objetivos de la Empresa", "Estructura Organizativa (Organigrama resaltando el área de pasantía)", "Políticas Tecnológicas (hardware, redes, equipos y software operativo/aplicación)"]}'::jsonb,
    31,
    true,
    true
  ),
  (
    'capitulo-2-planificacion-actividades',
    'report_chapter',
    'CAPÍTULO II · Planificación de Actividades y Tareas del Pasante',
    'Clasificación técnica, cronograma semanal (Figura 4) y operaciones ejecutadas',
    'Detalla los tipos de tareas según tu mención, el cronograma semanal digitalizado, la relación con las asignaturas cursadas y la descripción paso a paso en tercera persona.',
    'Relaciona explícitamente cada actividad asignada con las áreas de formación cursadas en la E.T.C. "Andrés Bello" (ej. Telemática: soporte TI, redes, bases de datos; Aduana: clasificación arancelaria, valoración CIF/FOB, documentación; Turismo: atención, protocolo, operación hotelera/rutas). Describe las operaciones por actividad o por semana en tercera persona y pasado.',
    NULL,
    NULL,
    'control_horas',
    '{"subsections": ["Tipos de actividades y tareas efectuadas por el pasante", "Relación de actividades con las asignaturas del pensum y Cronograma Semanal", "Descripción detallada de las operaciones realizadas (por actividad o por semana)"]}'::jsonb,
    32,
    true,
    true
  ),
  (
    'capitulo-3-ejecucion-tecnica',
    'report_chapter',
    'CAPÍTULO III · Ejecución Laboral de los Aspectos Técnicos',
    'Aplicación de conocimientos, toma de decisiones y competencias desarrolladas',
    'Explica cómo aplicaste los conocimientos de tu mención, qué decisiones técnicas pudiste tomar bajo políticas de la empresa y qué habilidades adquiriste o mejoraste.',
    'Estructura tu análisis en tres ejes concretos: (1) aplicación práctica de las materias técnicas de tu mención, (2) alcance y límites en la toma de decisiones según los protocolos internos de la empresa, y (3) diferenciación clara entre habilidades adquiridas, ejecutadas y destrezas mejoradas.',
    NULL,
    NULL,
    NULL,
    '{"subsections": ["Aplicación de conocimientos técnicos de la mención", "Proceso de toma de decisiones técnicas en el área de pasantías", "Habilidades adquiridas, habilidades ejecutadas y destrezas mejoradas"]}'::jsonb,
    33,
    true,
    true
  ),
  (
    'capitulo-cierre-anexos',
    'report_chapter',
    'Cierre: Conclusiones, Recomendaciones, Bibliografía y Anexos',
    'Síntesis final cualitativa/cuantitativa, sugerencias de mejora y evidencias',
    'Consolida logros cualitativos y cuantitativos, recomendaciones concretas para la empresa y el plantel, citas bibliográficas/electrónicas y anexos rotulados (Anexo A, B...).',
    'Las Conclusiones deben responder a los procesos técnicos y estratégicos vividos durante las 1440 h. Las Recomendaciones proponen mejoras viables ante limitantes reales. Los Anexos recogen evidencias (planillas, capturas de sistemas, registros y fotografías de trabajo identificadas con Anexo A, B, C en negrita al pie).',
    NULL,
    NULL,
    NULL,
    '{"subsections": ["Conclusiones (factores cualitativos, cuantitativos y valor formativo)", "Recomendaciones a la empresa receptora y al plantel", "Citas bibliográficas y fuentes electrónicas", "Anexos identificados (Anexo A, Anexo B, Anexo C...)"]}'::jsonb,
    34,
    true,
    true
  ),

  -- Fases del Checklist interactivo de recaudos y preparación
  (
    'fase-1-pre-pasantia',
    'checklist_phase',
    'Fase 1 · Preparación e Inducción (5.º Año / Inicio 6.º)',
    'Requisitos previos antes de la postulación empresarial',
    'Verifica solvencia académica, prepara tu portafolio técnico y asiste al taller de inducción de Coordinación de Pasantías.',
    NULL,
    NULL,
    NULL,
    NULL,
    '{"items": [{"id": "f1-pensum", "label": "Tener aprobadas las asignaturas de 1.º a 5.º año sin arrastres pendientes"}, {"id": "f1-induccion", "label": "Asistir al taller de inducción de la Coordinación de Pasantías"}, {"id": "f1-cv", "label": "Actualizar Hoja de Vida / Portafolio Técnico verificado en S.I.G.A."}, {"id": "f1-empresas", "label": "Revisar el Directorio de Empresas Aliadas de Ciudad Guayana según mención"}]}'::jsonb,
    40,
    true,
    true
  ),
  (
    'fase-2-postulacion-entrevista',
    'checklist_phase',
    'Fase 2 · Postulación, Entrevista y Aceptación',
    'Vinculación formal con la empresa receptora y tutores',
    'Gestiona tu carta de postulación, prepárate para la entrevista laboral y consigna la aceptación empresarial.',
    NULL,
    NULL,
    NULL,
    NULL,
    '{"items": [{"id": "f2-planilla", "label": "Llenar y consignar Planilla de Registro y Postulación ante Coordinación"}, {"id": "f2-entrevista", "label": "Asistir a entrevista empresarial con puntualidad, presentación formal y CV"}, {"id": "f2-carta", "label": "Entregar Carta de Aceptación firmada y sellada por la empresa receptora"}, {"id": "f2-tutores", "label": "Confirmar asignación de Tutor Académico y Tutor Empresarial en S.I.G.A."}]}'::jsonb,
    41,
    true,
    true
  ),
  (
    'fase-3-ejecucion-1440h',
    'checklist_phase',
    'Fase 3 · Ejecución de Práctica Profesional (1440 h)',
    'Cumplimiento semanal, bitácora validada y recolección de evidencias',
    'Registra tus actividades cada semana, obtén validación del tutor académico y resguarda evidencias para anexos.',
    NULL,
    NULL,
    NULL,
    NULL,
    '{"items": [{"id": "f3-bitacora", "label": "Cargar semanalmente la bitácora en S.I.G.A. (1 a 45 h/semana)"}, {"id": "f3-control", "label": "Mantener firmado el Control de Asistencia y Horas por el tutor empresarial"}, {"id": "f3-evidencias", "label": "Recopilar organigrama, políticas tecnológicas y capturas/anexos autorizados"}, {"id": "f3-meta", "label": "Alcanzar las 1440 horas aprobadas reglamentarias de Práctica Profesional"}]}'::jsonb,
    42,
    true,
    true
  ),
  (
    'fase-4-informe-defensa',
    'checklist_phase',
    'Fase 4 · Informe Final, Revisión IA y Defensa',
    'Entrega en 5 días hábiles tras culminar y presentación ante jurado',
    'Redacta siguiendo las 14 Normas oficiales, pásalo por el Revisor Normativo IA y prepara tu exposición final.',
    NULL,
    NULL,
    NULL,
    NULL,
    '{"items": [{"id": "f4-borrador", "label": "Subir borrador PDF (>= 30 páginas, márgenes 4-3-3-3 cm, tercera persona y pasado)"}, {"id": "f4-ia", "label": "Ejecutar el Revisor Normativo IA y corregir observaciones detectadas"}, {"id": "f4-entrega", "label": "Entregar informe definitivo al Tutor Académico dentro de los 5 días hábiles"}, {"id": "f4-defensa", "label": "Preparar presentación institucional (usando el Brand Kit oficial) para la defensa"}]}'::jsonb,
    43,
    true,
    true
  )
ON CONFLICT (slug) DO UPDATE
  SET resource_kind = EXCLUDED.resource_kind,
      title = EXCLUDED.title,
      subtitle = EXCLUDED.subtitle,
      summary = EXCLUDED.summary,
      body_markdown = EXCLUDED.body_markdown,
      mencion_code = EXCLUDED.mencion_code,
      file_url = EXCLUDED.file_url,
      pdf_template_key = EXCLUDED.pdf_template_key,
      metadata_json = EXCLUDED.metadata_json,
      display_order = EXCLUDED.display_order,
      is_official_institution = EXCLUDED.is_official_institution,
      is_active = EXCLUDED.is_active;

-- Galería de logotipos oficiales y Brand Guidelines (E.T.C. "Andrés Bello" + MPPE)
INSERT INTO public.internship_brand_assets (
  slug,
  entity_name,
  asset_category,
  variant_label,
  file_url,
  file_format,
  recommended_placement,
  usage_dos,
  usage_donts,
  palette_json,
  typography_notes,
  display_order,
  is_active
)
VALUES
  (
    'escudo-etc-andres-bello-png',
    'E.T.C. "Andrés Bello" (Código DEA OD01340701)',
    'institucion',
    'Escudo Oficial Alta Resolución (PNG · Ideal para Word/PowerPoint)',
    '/images/institucion/icon-512.png',
    'PNG',
    'Esquina superior izquierda del membrete en Carátula, Portada y diapositiva de título (tamaño sugerido: 1,8 × 1,8 cm a 2,2 × 2,2 cm).',
    '["Mantener siempre la proporción 1:1 (redimensionar únicamente desde las esquinas).", "Colocar sobre fondo blanco puro en carátulas, portadas y planillas impresas.", "Alinear horizontalmente a la misma altura que el logotipo del MPPE en el membrete oficial."]'::jsonb,
    '["No estirar, inclinar ni recortar el borde circular del escudo.", "No aplicar filtros de color, sombras pesadas ni marcas de agua encima del texto.", "No combinar en la Carátula o Portada con logotipos comerciales de la empresa receptora ni fotos de pasantes."]'::jsonb,
    '[{"name": "Azul Institucional Andrés Bello", "hex": "#1C47C4", "usage": "Títulos de diapositivas, acentos y cartulina Telemática"}, {"name": "Verde Laurel", "hex": "#2E8B3D", "usage": "Detalles institucionales y mención Turismo"}, {"name": "Dorado Escudo", "hex": "#C9A24B", "usage": "Líneas divisoras y énfasis formal"}, {"name": "Azul Marino Acta", "hex": "#0B1D59", "usage": "Encabezados sobrios y membretes"}]'::jsonb,
    'En informes impresos: Times New Roman 12 pt o Arial 11 pt. En diapositivas de defensa: títulos limpios sans-serif (Inter / Arial) >= 24 pt y cuerpo >= 16 pt.',
    1,
    true
  ),
  (
    'escudo-etc-andres-bello-webp',
    'E.T.C. "Andrés Bello" (Código DEA OD01340701)',
    'institucion',
    'Escudo Oficial Web Optimizado (WebP)',
    '/images/institucion/logotipo.webp',
    'WEBP',
    'Presentaciones web, portafolio digital y materiales ligeros en línea.',
    '["Usar en documentos digitales, presentaciones web y portafolios en línea.", "Respetar un margen libre mínimo equivalente al 15 % del diámetro del escudo."]'::jsonb,
    '["No usar para impresión de gran formato si se dispone de la versión PNG de 512 px.", "No alterar la leyenda Fundado 1998 ni las estrellas del escudo."]'::jsonb,
    '[{"name": "Azul Institucional", "hex": "#1C47C4", "usage": "Acento principal"}, {"name": "Verde Laurel", "hex": "#2E8B3D", "usage": "Acento secundario"}]'::jsonb,
    'Respetar la legibilidad del texto circular sobre fondos claros.',
    2,
    true
  ),
  (
    'mppe-logo-horizontal',
    'Ministerio del Poder Popular para la Educación (MPPE)',
    'ministerio',
    'Logotipo Oficial Horizontal MPPE (Inclusión y Calidad · PNG)',
    '/images/institucion/logos/mppe-horizontal.png',
    'PNG',
    'Esquina superior derecha del encabezado en Carátula, Portada, cartas y planillas oficiales (altura proporcional al escudo escolar).',
    '["Colocar siempre a la derecha del membrete: República Bolivariana de Venezuela / Ministerio del Poder Popular para la Educación.", "Usar sobre fondo blanco limpio respetando la lectura del lema institucional."]'::jsonb,
    '["No deformar la relación de aspecto horizontal.", "No colocar sobre fondos oscuros o fotografías que impidan leer la tipografía gris del ministerio.", "No sustituir por versiones borrosas o con marcas de agua."]'::jsonb,
    '[{"name": "Verde MPPE", "hex": "#008E46", "usage": "Anillo institucional"}, {"name": "Azul MPPE", "hex": "#1B3F94", "usage": "Anillo institucional"}, {"name": "Gris Tipográfico", "hex": "#4D4D4F", "usage": "Texto Ministerio del Poder Popular para la Educación"}]'::jsonb,
    'Acompañar siempre con el membrete centrado en 4 líneas: REPÚBLICA BOLIVARIANA DE VENEZUELA · MINISTERIO DEL PODER POPULAR PARA LA EDUCACIÓN · ESCUELA TÉCNICA COMERCIAL "ANDRÉS BELLO" · PUERTO ORDAZ - ESTADO BOLÍVAR.',
    3,
    true
  ),
  (
    'mppe-emblema-circular',
    'Ministerio del Poder Popular para la Educación (MPPE)',
    'ministerio',
    'Emblema Circular MPPE (Versión Compacta para Portada · PNG)',
    '/images/institucion/logos/mppe-emblema.png',
    'PNG',
    'Esquina superior derecha de Carátula y Portada (Figuras 1 y 2 de las 14 Normas oficiales) cuando el membrete centrado ocupa todo el ancho.',
    '["Ideal para el formato exacto de las Figuras 1 y 2 del documento oficial de 14 Normas (escudo E.T.C. a la izquierda y emblema MPPE a la derecha).", "Mantener mismo alto visual que el escudo de la institución (1,8 a 2,0 cm)."]'::jsonb,
    '["No recortar las cuatro franjas superiores del anillo.", "No usar con rotación ni transparencia."]'::jsonb,
    '[{"name": "Anillo Multicolor MPPE", "hex": "#00997A", "usage": "Emblema oficial de portada"}]'::jsonb,
    'Recomendado para la Carátula (cartulina) y la Portada del Informe Final de Pasantías.',
    4,
    true
  )
ON CONFLICT (slug) DO UPDATE
  SET entity_name = EXCLUDED.entity_name,
      asset_category = EXCLUDED.asset_category,
      variant_label = EXCLUDED.variant_label,
      file_url = EXCLUDED.file_url,
      file_format = EXCLUDED.file_format,
      recommended_placement = EXCLUDED.recommended_placement,
      usage_dos = EXCLUDED.usage_dos,
      usage_donts = EXCLUDED.usage_donts,
      palette_json = EXCLUDED.palette_json,
      typography_notes = EXCLUDED.typography_notes,
      display_order = EXCLUDED.display_order,
      is_active = EXCLUDED.is_active;
