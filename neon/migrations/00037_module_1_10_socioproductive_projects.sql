-- ============================================================================
-- S.I.G.A. — Migración 00037: Módulo 1.10 · Proyectos Socioproductivos (Área PEST)
-- E.T.C. "Andrés Bello" (DEA OD01340701) | 8 h/semana · 1.º a 5.º año
-- Migración 100 % DDL puro (cero INSERTs).
-- Incluye:
--   1) Tablas: socioproductive_projects, socioproductive_project_members,
--      socioproductive_project_tasks, socioproductive_project_logs
--   2) Índices compuestos, triggers updated_at y RLS estricto multi-rol
--   3) Helpers en siga_internal y RPCs SECURITY DEFINER con idempotencia,
--      pg_advisory_xact_lock y notificaciones in-app automáticas
-- ============================================================================

-- 1. TABLA PRINCIPAL DE PROYECTOS SOCIOPRODUCTIVOS (AREA PEST)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.socioproductive_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_year_id UUID NOT NULL REFERENCES public.school_years(id) ON DELETE RESTRICT,
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE RESTRICT,
  mencion_id UUID NOT NULL REFERENCES public.menciones(id) ON DELETE RESTRICT,
  curriculum_subject_id UUID REFERENCES public.curriculum_subjects(id) ON DELETE SET NULL,
  tutor_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 4 AND 180),
  productive_line TEXT NOT NULL CHECK (char_length(trim(productive_line)) BETWEEN 3 AND 120),
  community_beneficiary TEXT NOT NULL DEFAULT '' CHECK (char_length(community_beneficiary) <= 240),
  problem_statement TEXT NOT NULL DEFAULT '' CHECK (char_length(problem_statement) <= 1500),
  general_objective TEXT NOT NULL DEFAULT '' CHECK (char_length(general_objective) <= 600),
  specific_objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
  foda_matrix JSONB NOT NULL DEFAULT '{"fortalezas":[],"oportunidades":[],"debilidades":[],"amenazas":[]}'::jsonb,
  systematization_summary TEXT NOT NULL DEFAULT '' CHECK (char_length(systematization_summary) <= 2000),
  current_phase TEXT NOT NULL DEFAULT 'diagnostico' CHECK (
    current_phase IN ('diagnostico', 'planificacion', 'ejecucion', 'evaluacion_feria')
  ),
  approval_status TEXT NOT NULL DEFAULT 'proposed' CHECK (
    approval_status IN ('proposed', 'active', 'changes_requested', 'completed', 'archived')
  ),
  feria_status TEXT NOT NULL DEFAULT 'none' CHECK (
    feria_status IN ('none', 'nominated', 'selected', 'awarded')
  ),
  feria_stand_label TEXT CHECK (
    feria_stand_label IS NULL OR char_length(trim(feria_stand_label)) <= 80
  ),
  feria_notes TEXT CHECK (
    feria_notes IS NULL OR char_length(feria_notes) <= 600
  ),
  rubric_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
  rubric_total NUMERIC(4,2) CHECK (
    rubric_total IS NULL OR (rubric_total >= 0 AND rubric_total <= 20)
  ),
  evaluated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  evaluated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_pest_projects_year_mencion_status
  ON public.socioproductive_projects (school_year_id, mencion_id, approval_status)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_pest_projects_section_year
  ON public.socioproductive_projects (section_id, school_year_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_pest_projects_tutor_year
  ON public.socioproductive_projects (tutor_user_id, school_year_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_pest_projects_feria
  ON public.socioproductive_projects (feria_status, mencion_id)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_socioproductive_projects_updated_at ON public.socioproductive_projects;
CREATE TRIGGER trg_socioproductive_projects_updated_at
  BEFORE UPDATE ON public.socioproductive_projects
  FOR EACH ROW
  WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION siga_internal.set_updated_at();

-- 2. INTEGRANTES DEL EQUIPO POR PROYECTO
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.socioproductive_project_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.socioproductive_projects(id) ON DELETE CASCADE,
  enrollment_id UUID NOT NULL REFERENCES public.enrollments(id) ON DELETE RESTRICT,
  student_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  member_role TEXT NOT NULL DEFAULT 'integrante' CHECK (
    member_role IN ('lider', 'coordinador_logistica', 'sistematizador', 'integrante')
  ),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, student_user_id)
);

CREATE INDEX IF NOT EXISTS idx_pest_members_student
  ON public.socioproductive_project_members (student_user_id);

CREATE INDEX IF NOT EXISTS idx_pest_members_project
  ON public.socioproductive_project_members (project_id);

-- 3. PLAN DE ACCIÓN E HITOS POR FASE METODOLÓGICA
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.socioproductive_project_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.socioproductive_projects(id) ON DELETE CASCADE,
  phase TEXT NOT NULL CHECK (
    phase IN ('diagnostico', 'planificacion', 'ejecucion', 'evaluacion_feria')
  ),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 160),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 600),
  assignee_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  due_date DATE,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
  verification_source TEXT NOT NULL DEFAULT '' CHECK (char_length(verification_source) <= 200),
  completed_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_pest_tasks_project_phase
  ON public.socioproductive_project_tasks (project_id, phase, status)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_socioproductive_project_tasks_updated_at ON public.socioproductive_project_tasks;
CREATE TRIGGER trg_socioproductive_project_tasks_updated_at
  BEFORE UPDATE ON public.socioproductive_project_tasks
  FOR EACH ROW
  WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION siga_internal.set_updated_at();

-- 4. BITÁCORA SEMANAL, INSUMOS, EVIDENCIAS .WEBP Y RETROALIMENTACIÓN OFICIAL
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.socioproductive_project_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.socioproductive_projects(id) ON DELETE CASCADE,
  entry_kind TEXT NOT NULL CHECK (
    entry_kind IN ('weekly_log', 'tutor_feedback', 'coord_review')
  ),
  phase TEXT NOT NULL CHECK (
    phase IN ('diagnostico', 'planificacion', 'ejecucion', 'evaluacion_feria')
  ),
  week_number SMALLINT CHECK (week_number IS NULL OR week_number BETWEEN 1 AND 40),
  activity_date DATE NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Caracas')::date),
  title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 3 AND 160),
  summary TEXT NOT NULL CHECK (char_length(trim(summary)) BETWEEN 5 AND 2000),
  materials_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence_storage_key TEXT CHECK (
    evidence_storage_key IS NULL
    OR evidence_storage_key ~ '^pest-evidence/[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'
  ),
  feedback_verdict TEXT CHECK (
    feedback_verdict IS NULL OR feedback_verdict IN ('approved', 'needs_revision', 'note')
  ),
  author_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  client_mutation_id UUID UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_pest_logs_project_kind
  ON public.socioproductive_project_logs (project_id, entry_kind, created_at DESC)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_socioproductive_project_logs_updated_at ON public.socioproductive_project_logs;
CREATE TRIGGER trg_socioproductive_project_logs_updated_at
  BEFORE UPDATE ON public.socioproductive_project_logs
  FOR EACH ROW
  WHEN (OLD.* IS DISTINCT FROM NEW.*)
  EXECUTE FUNCTION siga_internal.set_updated_at();

-- 5. PERMISOS BASE Y ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------
GRANT SELECT ON public.socioproductive_projects TO authenticated;
GRANT ALL ON public.socioproductive_projects TO service_role;

GRANT SELECT ON public.socioproductive_project_members TO authenticated;
GRANT ALL ON public.socioproductive_project_members TO service_role;

GRANT SELECT ON public.socioproductive_project_tasks TO authenticated;
GRANT ALL ON public.socioproductive_project_tasks TO service_role;

GRANT SELECT ON public.socioproductive_project_logs TO authenticated;
GRANT ALL ON public.socioproductive_project_logs TO service_role;

CREATE OR REPLACE FUNCTION siga_internal.is_pest_member(p_project_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT p_project_id IS NOT NULL AND EXISTS (
    SELECT 1
      FROM public.socioproductive_project_members pm
      JOIN public.socioproductive_projects sp ON sp.id = pm.project_id
     WHERE pm.project_id = p_project_id
       AND sp.deleted_at IS NULL
       AND pm.student_user_id = (SELECT siga_internal.current_user_id())
  );
$$;

CREATE OR REPLACE FUNCTION siga_internal.is_pest_tutor(p_project_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT p_project_id IS NOT NULL AND EXISTS (
    SELECT 1
      FROM public.socioproductive_projects sp
     WHERE sp.id = p_project_id
       AND sp.deleted_at IS NULL
       AND (
         sp.tutor_user_id = (SELECT siga_internal.current_user_id())
         OR (
           (SELECT siga_internal.has_any_role(ARRAY['docente', 'coordinador_mencion']))
           AND EXISTS (
             SELECT 1
               FROM public.teacher_assignments ta
               JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
               JOIN public.subjects subj ON subj.id = cs.subject_id
              WHERE ta.section_id = sp.section_id
                AND ta.school_year_id = sp.school_year_id
                AND ta.teacher_user_id = (SELECT siga_internal.current_user_id())
                AND ta.is_active = true
                AND subj.code = 'PEST'
           )
         )
       )
  );
$$;

CREATE OR REPLACE FUNCTION siga_internal.can_view_pest_project(p_project_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT p_project_id IS NOT NULL
    AND (SELECT siga_internal.is_verified_workspace())
    AND EXISTS (
      SELECT 1
        FROM public.socioproductive_projects sp
       WHERE sp.id = p_project_id
         AND sp.deleted_at IS NULL
         AND (
           (SELECT siga_internal.is_pest_member(sp.id))
           OR (SELECT siga_internal.is_pest_tutor(sp.id))
           OR (SELECT siga_internal.is_coord_of_mencion(sp.mencion_id))
           OR (SELECT siga_internal.has_any_role(ARRAY['direccion', 'control_estudios']))
         )
    );
$$;

ALTER TABLE public.socioproductive_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.socioproductive_project_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.socioproductive_project_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.socioproductive_project_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_pest_projects_select ON public.socioproductive_projects;
CREATE POLICY pol_pest_projects_select
  ON public.socioproductive_projects
  FOR SELECT TO authenticated
  USING (
    deleted_at IS NULL
    AND (SELECT siga_internal.can_view_pest_project(id))
  );

DROP POLICY IF EXISTS pol_pest_members_select ON public.socioproductive_project_members;
CREATE POLICY pol_pest_members_select
  ON public.socioproductive_project_members
  FOR SELECT TO authenticated
  USING ((SELECT siga_internal.can_view_pest_project(project_id)));

DROP POLICY IF EXISTS pol_pest_tasks_select ON public.socioproductive_project_tasks;
CREATE POLICY pol_pest_tasks_select
  ON public.socioproductive_project_tasks
  FOR SELECT TO authenticated
  USING (
    deleted_at IS NULL
    AND (SELECT siga_internal.can_view_pest_project(project_id))
  );

DROP POLICY IF EXISTS pol_pest_logs_select ON public.socioproductive_project_logs;
CREATE POLICY pol_pest_logs_select
  ON public.socioproductive_project_logs
  FOR SELECT TO authenticated
  USING (
    deleted_at IS NULL
    AND (SELECT siga_internal.can_view_pest_project(project_id))
  );

-- 6. RPCs SECURITY DEFINER
-- ----------------------------------------------------------------------------

-- 6.1 Listar compañeros elegibles de la misma sección (sin exponer PII global)
CREATE OR REPLACE FUNCTION public.siga_pest_listar_companeros_seccion()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_enrollment RECORD;
  v_result JSONB;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Debes iniciar sesión con tu cuenta institucional verificada.' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['estudiante']) THEN
    RAISE EXCEPTION 'Esta consulta solo está disponible para estudiantes.' USING ERRCODE = '42501';
  END IF;

  SELECT e.section_id, e.school_year_id, e.grade_year
    INTO v_enrollment
    FROM public.enrollments e
    JOIN public.school_years sy ON sy.id = e.school_year_id
   WHERE e.student_user_id = v_actor_id
     AND e.deleted_at IS NULL
     AND e.enrollment_status = 'active'
     AND sy.is_current = true
   ORDER BY e.created_at DESC
   LIMIT 1;

  IF v_enrollment IS NULL OR v_enrollment.grade_year < 1 OR v_enrollment.grade_year > 5 THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'userId', u.id,
        'enrollmentId', e.id,
        'fullName', u.full_name,
        'hasActiveProject', EXISTS (
          SELECT 1
            FROM public.socioproductive_project_members pm
            JOIN public.socioproductive_projects sp ON sp.id = pm.project_id
           WHERE pm.student_user_id = u.id
             AND sp.school_year_id = v_enrollment.school_year_id
             AND sp.deleted_at IS NULL
             AND sp.approval_status <> 'archived'
        )
      )
      ORDER BY u.full_name ASC
    ),
    '[]'::jsonb
  )
    INTO v_result
    FROM public.enrollments e
    JOIN public.users u ON u.id = e.student_user_id
   WHERE e.section_id = v_enrollment.section_id
     AND e.school_year_id = v_enrollment.school_year_id
     AND e.deleted_at IS NULL
     AND e.enrollment_status = 'active'
     AND u.deleted_at IS NULL
     AND u.is_active = true
     AND u.access_tier <> 'suspended';

  RETURN v_result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_pest_listar_companeros_seccion() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_listar_companeros_seccion() TO authenticated, service_role;

-- 6.2 Crear proyecto socioproductivo (propuesta estudiantil o equipo creado por tutor/coord)
CREATE OR REPLACE FUNCTION public.siga_pest_crear_proyecto(
  p_section_id UUID,
  p_title TEXT,
  p_productive_line TEXT,
  p_community_beneficiary TEXT,
  p_problem_statement TEXT,
  p_general_objective TEXT,
  p_member_user_ids UUID[],
  p_leader_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_is_student BOOLEAN := false;
  v_is_staff BOOLEAN := false;
  v_section RECORD;
  v_student_enr RECORD;
  v_clean_members UUID[];
  v_member_id UUID;
  v_member_enr RECORD;
  v_tutor_id UUID;
  v_curriculum_subject_id UUID;
  v_approval_status TEXT;
  v_project_id UUID;
  v_leader_id UUID;
  v_role TEXT;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Se requiere una cuenta institucional verificada.' USING ERRCODE = '42501';
  END IF;

  v_is_student := siga_internal.has_any_role(ARRAY['estudiante']);
  v_is_staff := siga_internal.has_any_role(ARRAY['docente', 'coordinador_mencion', 'direccion']);

  IF NOT v_is_student AND NOT v_is_staff THEN
    RAISE EXCEPTION 'No cuentas con permisos para registrar un proyecto socioproductivo.' USING ERRCODE = '42501';
  END IF;

  IF p_section_id IS NULL THEN
    RAISE EXCEPTION 'Debes seleccionar una sección válida.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('pest_create_' || p_section_id::text));

  SELECT sec.id, sec.school_year_id, sec.mencion_id, sec.grade_year, sec.section_letter
    INTO v_section
    FROM public.sections sec
    JOIN public.school_years sy ON sy.id = sec.school_year_id
   WHERE sec.id = p_section_id
     AND sec.is_active = true
     AND sy.is_current = true
   LIMIT 1;

  IF v_section IS NULL THEN
    RAISE EXCEPTION 'La sección seleccionada no pertenece al año escolar vigente.' USING ERRCODE = '22023';
  END IF;

  IF v_section.grade_year < 1 OR v_section.grade_year > 5 THEN
    RAISE EXCEPTION 'El área PEST aplica únicamente de 1.º a 5.º año.' USING ERRCODE = '22023';
  END IF;

  -- Validar autorización de rol según sección/mención
  IF NOT v_is_staff THEN
    SELECT e.id, e.section_id
      INTO v_student_enr
      FROM public.enrollments e
     WHERE e.student_user_id = v_actor_id
       AND e.school_year_id = v_section.school_year_id
       AND e.deleted_at IS NULL
       AND e.enrollment_status = 'active'
     LIMIT 1;

    IF v_student_enr IS NULL OR v_student_enr.section_id <> p_section_id THEN
      RAISE EXCEPTION 'Solo puedes proponer un proyecto dentro de tu sección inscrita.' USING ERRCODE = '42501';
    END IF;
  ELSE
    IF NOT siga_internal.has_any_role(ARRAY['direccion'])
       AND NOT siga_internal.is_coord_of_mencion(v_section.mencion_id)
       AND NOT EXISTS (
         SELECT 1
           FROM public.teacher_assignments ta
           JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
           JOIN public.subjects subj ON subj.id = cs.subject_id
          WHERE ta.section_id = v_section.id
            AND ta.school_year_id = v_section.school_year_id
            AND ta.teacher_user_id = v_actor_id
            AND ta.is_active = true
            AND subj.code = 'PEST'
       ) THEN
      RAISE EXCEPTION 'Solo el docente asignado a PEST, la Coordinación de Mención o Dirección pueden crear equipos en esta sección.' USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Normalizar integrantes únicos
  SELECT ARRAY(
    SELECT DISTINCT uid
      FROM unnest(COALESCE(p_member_user_ids, ARRAY[]::UUID[])) AS uid
     WHERE uid IS NOT NULL
  ) INTO v_clean_members;

  IF v_is_student AND NOT v_is_staff AND NOT (v_actor_id = ANY(v_clean_members)) THEN
    v_clean_members := array_append(v_clean_members, v_actor_id);
  END IF;

  IF array_length(v_clean_members, 1) IS NULL OR array_length(v_clean_members, 1) < 1 OR array_length(v_clean_members, 1) > 6 THEN
    RAISE EXCEPTION 'El equipo debe contar entre 1 y 6 integrantes de la misma sección.' USING ERRCODE = '22023';
  END IF;

  v_leader_id := COALESCE(p_leader_user_id, v_clean_members[1]);
  IF NOT (v_leader_id = ANY(v_clean_members)) THEN
    v_leader_id := v_clean_members[1];
  END IF;

  -- Validar cada integrante y su unicidad anual en PEST
  FOREACH v_member_id IN ARRAY v_clean_members LOOP
    SELECT e.id AS enrollment_id
      INTO v_member_enr
      FROM public.enrollments e
      JOIN public.users u ON u.id = e.student_user_id
     WHERE e.student_user_id = v_member_id
       AND e.section_id = v_section.id
       AND e.school_year_id = v_section.school_year_id
       AND e.deleted_at IS NULL
       AND e.enrollment_status = 'active'
       AND u.deleted_at IS NULL
       AND u.is_active = true
     LIMIT 1;

    IF v_member_enr IS NULL THEN
      RAISE EXCEPTION 'Todos los integrantes seleccionados deben pertenecer activamente a esta sección.' USING ERRCODE = '22023';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM public.socioproductive_project_members pm
        JOIN public.socioproductive_projects sp ON sp.id = pm.project_id
       WHERE pm.student_user_id = v_member_id
         AND sp.school_year_id = v_section.school_year_id
         AND sp.deleted_at IS NULL
         AND sp.approval_status <> 'archived'
    ) THEN
      RAISE EXCEPTION 'Uno de los estudiantes seleccionados ya participa en un proyecto socioproductivo activo este año escolar.' USING ERRCODE = '23505';
    END IF;
  END LOOP;

  -- Resolver asignatura PEST y docente tutor asignado a la sección
  SELECT cs.id
    INTO v_curriculum_subject_id
    FROM public.curriculum_subjects cs
    JOIN public.subjects subj ON subj.id = cs.subject_id
   WHERE cs.mencion_id = v_section.mencion_id
     AND cs.grade_year = v_section.grade_year
     AND subj.code = 'PEST'
     AND cs.is_active = true
   LIMIT 1;

  SELECT ta.teacher_user_id
    INTO v_tutor_id
    FROM public.teacher_assignments ta
    JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
    JOIN public.subjects subj ON subj.id = cs.subject_id
   WHERE ta.section_id = v_section.id
     AND ta.school_year_id = v_section.school_year_id
     AND ta.is_active = true
     AND subj.code = 'PEST'
   LIMIT 1;

  IF v_tutor_id IS NULL AND v_is_staff AND siga_internal.has_any_role(ARRAY['docente']) THEN
    v_tutor_id := v_actor_id;
  END IF;

  v_approval_status := CASE WHEN v_is_staff THEN 'active' ELSE 'proposed' END;

  INSERT INTO public.socioproductive_projects (
    school_year_id,
    section_id,
    mencion_id,
    curriculum_subject_id,
    tutor_user_id,
    created_by,
    title,
    productive_line,
    community_beneficiary,
    problem_statement,
    general_objective,
    approval_status
  )
  VALUES (
    v_section.school_year_id,
    v_section.id,
    v_section.mencion_id,
    v_curriculum_subject_id,
    v_tutor_id,
    v_actor_id,
    trim(p_title),
    trim(p_productive_line),
    COALESCE(trim(p_community_beneficiary), ''),
    COALESCE(trim(p_problem_statement), ''),
    COALESCE(trim(p_general_objective), ''),
    v_approval_status
  )
  RETURNING id INTO v_project_id;

  FOREACH v_member_id IN ARRAY v_clean_members LOOP
    SELECT e.id AS enrollment_id
      INTO v_member_enr
      FROM public.enrollments e
     WHERE e.student_user_id = v_member_id
       AND e.section_id = v_section.id
       AND e.school_year_id = v_section.school_year_id
       AND e.deleted_at IS NULL
       AND e.enrollment_status = 'active'
     LIMIT 1;

    v_role := CASE WHEN v_member_id = v_leader_id THEN 'lider' ELSE 'integrante' END;

    INSERT INTO public.socioproductive_project_members (
      project_id,
      enrollment_id,
      student_user_id,
      member_role
    )
    VALUES (
      v_project_id,
      v_member_enr.enrollment_id,
      v_member_id,
      v_role
    );
  END LOOP;

  -- Notificaciones automáticas
  IF v_is_staff THEN
    INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
    SELECT m_uid,
           'lms_task',
           'Equipo asignado en Proyecto Socioproductivo',
           'Tu docente tutor registró el proyecto "' || trim(p_title) || '" en el área PEST.',
           '/estudiante/proyectos'
      FROM unnest(v_clean_members) AS m_uid
     WHERE m_uid <> v_actor_id;
  ELSIF v_tutor_id IS NOT NULL AND v_tutor_id <> v_actor_id THEN
    INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
    VALUES (
      v_tutor_id,
      'lms_task',
      'Nueva propuesta de proyecto PEST por revisar',
      'Un equipo de ' || v_section.grade_year || '.º Año "' || v_section.section_letter || '" propuso el proyecto "' || trim(p_title) || '".',
      '/docente/proyectos'
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'projectId', v_project_id,
    'approvalStatus', v_approval_status
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_pest_crear_proyecto(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID[], UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_crear_proyecto(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, UUID[], UUID) TO authenticated, service_role;

-- 6.3 Actualizar ficha metodológica, FODA, objetivos, sistematización y roles del equipo
CREATE OR REPLACE FUNCTION public.siga_pest_actualizar_ficha(
  p_project_id UUID,
  p_title TEXT,
  p_productive_line TEXT,
  p_community_beneficiary TEXT,
  p_problem_statement TEXT,
  p_general_objective TEXT,
  p_specific_objectives JSONB,
  p_foda_matrix JSONB,
  p_systematization_summary TEXT,
  p_member_roles JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_project RECORD;
  v_can_edit BOOLEAN := false;
  v_role_entry RECORD;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Se requiere una cuenta institucional verificada.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_project
    FROM public.socioproductive_projects sp
   WHERE sp.id = p_project_id
     AND sp.deleted_at IS NULL
   LIMIT 1;

  IF v_project IS NULL THEN
    RAISE EXCEPTION 'No se encontró el proyecto solicitado.' USING ERRCODE = 'P0002';
  END IF;

  v_can_edit := siga_internal.is_pest_tutor(p_project_id)
    OR siga_internal.is_coord_of_mencion(v_project.mencion_id)
    OR siga_internal.has_any_role(ARRAY['direccion'])
    OR (
      siga_internal.is_pest_member(p_project_id)
      AND v_project.approval_status IN ('proposed', 'active', 'changes_requested')
    );

  IF NOT v_can_edit THEN
    RAISE EXCEPTION 'No tienes permiso para editar la ficha de este proyecto.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.socioproductive_projects
     SET title = trim(p_title),
         productive_line = trim(p_productive_line),
         community_beneficiary = COALESCE(trim(p_community_beneficiary), ''),
         problem_statement = COALESCE(trim(p_problem_statement), ''),
         general_objective = COALESCE(trim(p_general_objective), ''),
         specific_objectives = COALESCE(p_specific_objectives, '[]'::jsonb),
         foda_matrix = COALESCE(p_foda_matrix, '{"fortalezas":[],"oportunidades":[],"debilidades":[],"amenazas":[]}'::jsonb),
         systematization_summary = COALESCE(trim(p_systematization_summary), '')
   WHERE id = p_project_id;

  IF p_member_roles IS NOT NULL AND jsonb_typeof(p_member_roles) = 'array' THEN
    FOR v_role_entry IN
      SELECT value->>'userId' AS user_id_txt,
             value->>'memberRole' AS member_role
        FROM jsonb_array_elements(p_member_roles)
    LOOP
      IF v_role_entry.user_id_txt ~ '^[0-9a-fA-F-]{36}$'
         AND v_role_entry.member_role IN ('lider', 'coordinador_logistica', 'sistematizador', 'integrante') THEN
        UPDATE public.socioproductive_project_members
           SET member_role = v_role_entry.member_role
         WHERE project_id = p_project_id
           AND student_user_id = v_role_entry.user_id_txt::uuid;
      END IF;
    END LOOP;
  END IF;

  RETURN jsonb_build_object('ok', true, 'projectId', p_project_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_pest_actualizar_ficha(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, JSONB, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_actualizar_ficha(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, JSONB, TEXT, JSONB) TO authenticated, service_role;

-- 6.4 Gestionar integrantes del equipo (Docente Tutor, Coordinación o Dirección)
CREATE OR REPLACE FUNCTION public.siga_pest_gestionar_integrantes(
  p_project_id UUID,
  p_member_user_ids UUID[],
  p_leader_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_project RECORD;
  v_clean_members UUID[];
  v_member_id UUID;
  v_member_enr RECORD;
  v_leader_id UUID;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Se requiere una cuenta institucional verificada.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_project
    FROM public.socioproductive_projects sp
   WHERE sp.id = p_project_id
     AND sp.deleted_at IS NULL
   LIMIT 1;

  IF v_project IS NULL THEN
    RAISE EXCEPTION 'No se encontró el proyecto solicitado.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT (
    siga_internal.is_pest_tutor(p_project_id)
    OR siga_internal.is_coord_of_mencion(v_project.mencion_id)
    OR siga_internal.has_any_role(ARRAY['direccion'])
  ) THEN
    RAISE EXCEPTION 'Solo el tutor asignado, Coordinación de Mención o Dirección pueden modificar integrantes.' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('pest_members_' || p_project_id::text));

  SELECT ARRAY(
    SELECT DISTINCT uid
      FROM unnest(COALESCE(p_member_user_ids, ARRAY[]::UUID[])) AS uid
     WHERE uid IS NOT NULL
  ) INTO v_clean_members;

  IF array_length(v_clean_members, 1) IS NULL OR array_length(v_clean_members, 1) < 1 OR array_length(v_clean_members, 1) > 6 THEN
    RAISE EXCEPTION 'El equipo debe tener entre 1 y 6 integrantes.' USING ERRCODE = '22023';
  END IF;

  v_leader_id := COALESCE(p_leader_user_id, v_clean_members[1]);
  IF NOT (v_leader_id = ANY(v_clean_members)) THEN
    v_leader_id := v_clean_members[1];
  END IF;

  FOREACH v_member_id IN ARRAY v_clean_members LOOP
    SELECT e.id AS enrollment_id
      INTO v_member_enr
      FROM public.enrollments e
     WHERE e.student_user_id = v_member_id
       AND e.section_id = v_project.section_id
       AND e.school_year_id = v_project.school_year_id
       AND e.deleted_at IS NULL
       AND e.enrollment_status = 'active'
     LIMIT 1;

    IF v_member_enr IS NULL THEN
      RAISE EXCEPTION 'Todos los integrantes deben pertenecer activamente a la sección del proyecto.' USING ERRCODE = '22023';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM public.socioproductive_project_members pm
        JOIN public.socioproductive_projects sp ON sp.id = pm.project_id
       WHERE pm.student_user_id = v_member_id
         AND sp.id <> p_project_id
         AND sp.school_year_id = v_project.school_year_id
         AND sp.deleted_at IS NULL
         AND sp.approval_status <> 'archived'
    ) THEN
      RAISE EXCEPTION 'Uno de los estudiantes ya está asignado a otro proyecto PEST activo.' USING ERRCODE = '23505';
    END IF;
  END LOOP;

  DELETE FROM public.socioproductive_project_members
   WHERE project_id = p_project_id
     AND NOT (student_user_id = ANY(v_clean_members));

  FOREACH v_member_id IN ARRAY v_clean_members LOOP
    SELECT e.id AS enrollment_id
      INTO v_member_enr
      FROM public.enrollments e
     WHERE e.student_user_id = v_member_id
       AND e.section_id = v_project.section_id
       AND e.school_year_id = v_project.school_year_id
       AND e.deleted_at IS NULL
       AND e.enrollment_status = 'active'
     LIMIT 1;

    INSERT INTO public.socioproductive_project_members (
      project_id,
      enrollment_id,
      student_user_id,
      member_role
    )
    VALUES (
      p_project_id,
      v_member_enr.enrollment_id,
      v_member_id,
      CASE WHEN v_member_id = v_leader_id THEN 'lider' ELSE 'integrante' END
    )
    ON CONFLICT (project_id, student_user_id) DO UPDATE
      SET member_role = CASE
        WHEN EXCLUDED.student_user_id = v_leader_id THEN 'lider'
        WHEN public.socioproductive_project_members.member_role = 'lider' THEN 'integrante'
        ELSE public.socioproductive_project_members.member_role
      END;
  END LOOP;

  -- Limpiar responsable de tareas si un integrante salió del equipo
  UPDATE public.socioproductive_project_tasks
     SET assignee_user_id = NULL
   WHERE project_id = p_project_id
     AND assignee_user_id IS NOT NULL
     AND NOT (assignee_user_id = ANY(v_clean_members));

  RETURN jsonb_build_object('ok', true, 'projectId', p_project_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_pest_gestionar_integrantes(UUID, UUID[], UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_gestionar_integrantes(UUID, UUID[], UUID) TO authenticated, service_role;

-- 6.5 Crear o actualizar tarea / hito del Plan de Acción
CREATE OR REPLACE FUNCTION public.siga_pest_guardar_tarea(
  p_project_id UUID,
  p_task_id UUID,
  p_phase TEXT,
  p_title TEXT,
  p_description TEXT,
  p_assignee_user_id UUID,
  p_due_date DATE,
  p_priority TEXT,
  p_status TEXT,
  p_verification_source TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_project RECORD;
  v_can_edit BOOLEAN := false;
  v_task_id UUID;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Se requiere una cuenta institucional verificada.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_project
    FROM public.socioproductive_projects sp
   WHERE sp.id = p_project_id
     AND sp.deleted_at IS NULL
   LIMIT 1;

  IF v_project IS NULL THEN
    RAISE EXCEPTION 'No se encontró el proyecto solicitado.' USING ERRCODE = 'P0002';
  END IF;

  v_can_edit := siga_internal.is_pest_tutor(p_project_id)
    OR siga_internal.is_coord_of_mencion(v_project.mencion_id)
    OR siga_internal.has_any_role(ARRAY['direccion'])
    OR (
      siga_internal.is_pest_member(p_project_id)
      AND v_project.approval_status IN ('proposed', 'active', 'changes_requested')
    );

  IF NOT v_can_edit THEN
    RAISE EXCEPTION 'No tienes permisos para actualizar el plan de acción de este proyecto.' USING ERRCODE = '42501';
  END IF;

  IF p_assignee_user_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
      FROM public.socioproductive_project_members pm
     WHERE pm.project_id = p_project_id
       AND pm.student_user_id = p_assignee_user_id
  ) THEN
    RAISE EXCEPTION 'El responsable seleccionado no pertenece al equipo del proyecto.' USING ERRCODE = '22023';
  END IF;

  IF p_task_id IS NOT NULL THEN
    UPDATE public.socioproductive_project_tasks
       SET phase = p_phase,
           title = trim(p_title),
           description = COALESCE(trim(p_description), ''),
           assignee_user_id = p_assignee_user_id,
           due_date = p_due_date,
           priority = COALESCE(p_priority, 'medium'),
           status = COALESCE(p_status, 'todo'),
           verification_source = COALESCE(trim(p_verification_source), ''),
           completed_at = CASE
             WHEN COALESCE(p_status, 'todo') = 'done' THEN COALESCE(completed_at, now())
             ELSE NULL
           END
     WHERE id = p_task_id
       AND project_id = p_project_id
       AND deleted_at IS NULL
     RETURNING id INTO v_task_id;

    IF v_task_id IS NULL THEN
      RAISE EXCEPTION 'No se encontró la tarea indicada.' USING ERRCODE = 'P0002';
    END IF;
  ELSE
    INSERT INTO public.socioproductive_project_tasks (
      project_id,
      phase,
      title,
      description,
      assignee_user_id,
      due_date,
      priority,
      status,
      verification_source,
      completed_at,
      created_by
    )
    VALUES (
      p_project_id,
      p_phase,
      trim(p_title),
      COALESCE(trim(p_description), ''),
      p_assignee_user_id,
      p_due_date,
      COALESCE(p_priority, 'medium'),
      COALESCE(p_status, 'todo'),
      COALESCE(trim(p_verification_source), ''),
      CASE WHEN COALESCE(p_status, 'todo') = 'done' THEN now() ELSE NULL END,
      v_actor_id
    )
    RETURNING id INTO v_task_id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'taskId', v_task_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_pest_guardar_tarea(UUID, UUID, TEXT, TEXT, TEXT, UUID, DATE, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_guardar_tarea(UUID, UUID, TEXT, TEXT, TEXT, UUID, DATE, TEXT, TEXT, TEXT) TO authenticated, service_role;

-- 6.6 Eliminar tarea del Plan de Acción (soft-delete)
CREATE OR REPLACE FUNCTION public.siga_pest_eliminar_tarea(
  p_project_id UUID,
  p_task_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_project RECORD;
  v_can_edit BOOLEAN := false;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Se requiere una cuenta institucional verificada.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_project
    FROM public.socioproductive_projects sp
   WHERE sp.id = p_project_id
     AND sp.deleted_at IS NULL
   LIMIT 1;

  IF v_project IS NULL THEN
    RAISE EXCEPTION 'No se encontró el proyecto solicitado.' USING ERRCODE = 'P0002';
  END IF;

  v_can_edit := siga_internal.is_pest_tutor(p_project_id)
    OR siga_internal.is_coord_of_mencion(v_project.mencion_id)
    OR siga_internal.has_any_role(ARRAY['direccion'])
    OR (
      siga_internal.is_pest_member(p_project_id)
      AND v_project.approval_status IN ('proposed', 'active', 'changes_requested')
    );

  IF NOT v_can_edit THEN
    RAISE EXCEPTION 'No tienes permisos para eliminar tareas de este proyecto.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.socioproductive_project_tasks
     SET deleted_at = now()
   WHERE id = p_task_id
     AND project_id = p_project_id
     AND deleted_at IS NULL;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_pest_eliminar_tarea(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_eliminar_tarea(UUID, UUID) TO authenticated, service_role;

-- 6.7 Registrar entrada idempotente en bitácora semanal (con insumos y evidencia .webp)
CREATE OR REPLACE FUNCTION public.siga_pest_registrar_bitacora(
  p_project_id UUID,
  p_phase TEXT,
  p_week_number SMALLINT,
  p_activity_date DATE,
  p_title TEXT,
  p_summary TEXT,
  p_materials_json JSONB,
  p_evidence_storage_key TEXT,
  p_client_mutation_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_project RECORD;
  v_existing_id UUID;
  v_log_id UUID;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Se requiere una cuenta institucional verificada.' USING ERRCODE = '42501';
  END IF;

  IF p_client_mutation_id IS NOT NULL THEN
    SELECT id
      INTO v_existing_id
      FROM public.socioproductive_project_logs
     WHERE client_mutation_id = p_client_mutation_id
     LIMIT 1;

    IF v_existing_id IS NOT NULL THEN
      RETURN jsonb_build_object('ok', true, 'logId', v_existing_id, 'deduplicated', true);
    END IF;
  END IF;

  SELECT *
    INTO v_project
    FROM public.socioproductive_projects sp
   WHERE sp.id = p_project_id
     AND sp.deleted_at IS NULL
   LIMIT 1;

  IF v_project IS NULL THEN
    RAISE EXCEPTION 'No se encontró el proyecto solicitado.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT (
    siga_internal.is_pest_tutor(p_project_id)
    OR siga_internal.is_coord_of_mencion(v_project.mencion_id)
    OR siga_internal.has_any_role(ARRAY['direccion'])
    OR (
      siga_internal.is_pest_member(p_project_id)
      AND v_project.approval_status IN ('proposed', 'active', 'changes_requested')
    )
  ) THEN
    RAISE EXCEPTION 'No tienes permisos para registrar bitácoras en este proyecto.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.socioproductive_project_logs (
    project_id,
    entry_kind,
    phase,
    week_number,
    activity_date,
    title,
    summary,
    materials_json,
    evidence_storage_key,
    author_user_id,
    client_mutation_id
  )
  VALUES (
    p_project_id,
    'weekly_log',
    p_phase,
    p_week_number,
    COALESCE(p_activity_date, (now() AT TIME ZONE 'America/Caracas')::date),
    trim(p_title),
    trim(p_summary),
    COALESCE(p_materials_json, '[]'::jsonb),
    NULLIF(trim(COALESCE(p_evidence_storage_key, '')), ''),
    v_actor_id,
    p_client_mutation_id
  )
  RETURNING id INTO v_log_id;

  RETURN jsonb_build_object('ok', true, 'logId', v_log_id, 'deduplicated', false);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_pest_registrar_bitacora(UUID, TEXT, SMALLINT, DATE, TEXT, TEXT, JSONB, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_registrar_bitacora(UUID, TEXT, SMALLINT, DATE, TEXT, TEXT, JSONB, TEXT, UUID) TO authenticated, service_role;

-- 6.8 Emitir retroalimentación oficial del tutor/coordinación y actualizar fase/estado
CREATE OR REPLACE FUNCTION public.siga_pest_emitir_retroalimentacion(
  p_project_id UUID,
  p_phase TEXT,
  p_title TEXT,
  p_summary TEXT,
  p_verdict TEXT,
  p_next_phase TEXT DEFAULT NULL,
  p_next_approval_status TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_project RECORD;
  v_is_tutor BOOLEAN := false;
  v_is_coord BOOLEAN := false;
  v_entry_kind TEXT;
  v_log_id UUID;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Se requiere una cuenta institucional verificada.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_project
    FROM public.socioproductive_projects sp
   WHERE sp.id = p_project_id
     AND sp.deleted_at IS NULL
   LIMIT 1;

  IF v_project IS NULL THEN
    RAISE EXCEPTION 'No se encontró el proyecto solicitado.' USING ERRCODE = 'P0002';
  END IF;

  v_is_tutor := siga_internal.is_pest_tutor(p_project_id);
  v_is_coord := siga_internal.is_coord_of_mencion(v_project.mencion_id)
    OR siga_internal.has_any_role(ARRAY['direccion']);

  IF NOT v_is_tutor AND NOT v_is_coord THEN
    RAISE EXCEPTION 'Solo el docente tutor, Coordinación de Mención o Dirección pueden emitir retroalimentación oficial.' USING ERRCODE = '42501';
  END IF;

  v_entry_kind := CASE WHEN v_is_tutor THEN 'tutor_feedback' ELSE 'coord_review' END;

  INSERT INTO public.socioproductive_project_logs (
    project_id,
    entry_kind,
    phase,
    title,
    summary,
    feedback_verdict,
    author_user_id
  )
  VALUES (
    p_project_id,
    v_entry_kind,
    p_phase,
    trim(p_title),
    trim(p_summary),
    p_verdict,
    v_actor_id
  )
  RETURNING id INTO v_log_id;

  IF p_next_phase IS NOT NULL OR p_next_approval_status IS NOT NULL THEN
    UPDATE public.socioproductive_projects
       SET current_phase = COALESCE(p_next_phase, current_phase),
           approval_status = COALESCE(p_next_approval_status, approval_status)
     WHERE id = p_project_id;
  END IF;

  INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
  SELECT pm.student_user_id,
         'lms_task',
         CASE
           WHEN p_verdict = 'approved' THEN 'Avance aprobado en tu proyecto PEST'
           WHEN p_verdict = 'needs_revision' THEN 'Ajustes sugeridos en tu proyecto PEST'
           ELSE 'Nueva observación en tu proyecto PEST'
         END,
         trim(p_title) || ': ' || left(trim(p_summary), 160),
         '/estudiante/proyectos'
    FROM public.socioproductive_project_members pm
   WHERE pm.project_id = p_project_id;

  RETURN jsonb_build_object('ok', true, 'logId', v_log_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_pest_emitir_retroalimentacion(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_emitir_retroalimentacion(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated, service_role;

-- 6.9 Evaluar Rúbrica MPPE (4 dimensiones · 0..20 pts) y postulación a Feria
CREATE OR REPLACE FUNCTION public.siga_pest_evaluar_rubrica(
  p_project_id UUID,
  p_rubric_scores JSONB,
  p_nominate_feria BOOLEAN DEFAULT false,
  p_observations TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_project RECORD;
  v_s1 NUMERIC;
  v_s2 NUMERIC;
  v_s3 NUMERIC;
  v_s4 NUMERIC;
  v_total NUMERIC(4,2);
  v_next_feria TEXT;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Se requiere una cuenta institucional verificada.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_project
    FROM public.socioproductive_projects sp
   WHERE sp.id = p_project_id
     AND sp.deleted_at IS NULL
   LIMIT 1;

  IF v_project IS NULL THEN
    RAISE EXCEPTION 'No se encontró el proyecto solicitado.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT (
    siga_internal.is_pest_tutor(p_project_id)
    OR siga_internal.is_coord_of_mencion(v_project.mencion_id)
    OR siga_internal.has_any_role(ARRAY['direccion'])
  ) THEN
    RAISE EXCEPTION 'No cuentas con permisos para evaluar la rúbrica de este proyecto.' USING ERRCODE = '42501';
  END IF;

  v_s1 := COALESCE((p_rubric_scores->>'diagnostico_pertinencia')::numeric, -1);
  v_s2 := COALESCE((p_rubric_scores->>'viabilidad_tecnica')::numeric, -1);
  v_s3 := COALESCE((p_rubric_scores->>'proceso_sistematizacion')::numeric, -1);
  v_s4 := COALESCE((p_rubric_scores->>'socializacion_feria')::numeric, -1);

  IF v_s1 < 0 OR v_s1 > 5 OR v_s2 < 0 OR v_s2 > 5 OR v_s3 < 0 OR v_s3 > 5 OR v_s4 < 0 OR v_s4 > 5 THEN
    RAISE EXCEPTION 'Cada dimensión de la rúbrica debe estar entre 0 y 5 puntos.' USING ERRCODE = '22023';
  END IF;

  v_total := ROUND((v_s1 + v_s2 + v_s3 + v_s4)::numeric, 2);
  v_next_feria := CASE
    WHEN p_nominate_feria AND v_project.feria_status = 'none' THEN 'nominated'
    ELSE v_project.feria_status
  END;

  UPDATE public.socioproductive_projects
     SET rubric_scores = jsonb_build_object(
           'diagnostico_pertinencia', ROUND(v_s1, 2),
           'viabilidad_tecnica', ROUND(v_s2, 2),
           'proceso_sistematizacion', ROUND(v_s3, 2),
           'socializacion_feria', ROUND(v_s4, 2)
         ),
         rubric_total = v_total,
         evaluated_by = v_actor_id,
         evaluated_at = now(),
         feria_status = v_next_feria,
         approval_status = CASE
           WHEN approval_status = 'proposed' THEN 'active'
           ELSE approval_status
         END
   WHERE id = p_project_id;

  IF NULLIF(trim(COALESCE(p_observations, '')), '') IS NOT NULL THEN
    INSERT INTO public.socioproductive_project_logs (
      project_id,
      entry_kind,
      phase,
      title,
      summary,
      feedback_verdict,
      author_user_id
    )
    VALUES (
      p_project_id,
      CASE WHEN siga_internal.is_pest_tutor(p_project_id) THEN 'tutor_feedback' ELSE 'coord_review' END,
      'evaluacion_feria',
      'Evaluación integral de Rúbrica PEST (' || v_total::text || ' / 20 pts)',
      trim(p_observations),
      'approved',
      v_actor_id
    );
  END IF;

  INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
  SELECT pm.student_user_id,
         'academic_grade',
         'Rúbrica PEST evaluada (' || v_total::text || ' / 20 pts)',
         'Se registró la evaluación formativa de "' || v_project.title || '"' ||
         CASE WHEN p_nominate_feria THEN ' y fue postulado a la Feria Socioproductiva.' ELSE '.' END,
         '/estudiante/proyectos'
    FROM public.socioproductive_project_members pm
   WHERE pm.project_id = p_project_id;

  RETURN jsonb_build_object(
    'ok', true,
    'rubricTotal', v_total,
    'feriaStatus', v_next_feria
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_pest_evaluar_rubrica(UUID, JSONB, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_evaluar_rubrica(UUID, JSONB, BOOLEAN, TEXT) TO authenticated, service_role;

-- 6.10 Gestión de Coordinación de Mención / Dirección (Feria, Stand y Reasignación de Tutor)
CREATE OR REPLACE FUNCTION public.siga_pest_gestionar_coordinacion(
  p_project_id UUID,
  p_feria_status TEXT,
  p_feria_stand_label TEXT,
  p_feria_notes TEXT,
  p_new_tutor_user_id UUID DEFAULT NULL,
  p_archive BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_project RECORD;
  v_final_tutor UUID;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Se requiere una cuenta institucional verificada.' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_project
    FROM public.socioproductive_projects sp
   WHERE sp.id = p_project_id
     AND sp.deleted_at IS NULL
   LIMIT 1;

  IF v_project IS NULL THEN
    RAISE EXCEPTION 'No se encontró el proyecto solicitado.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT (
    siga_internal.is_coord_of_mencion(v_project.mencion_id)
    OR siga_internal.has_any_role(ARRAY['direccion'])
  ) THEN
    RAISE EXCEPTION 'Solo Coordinación de Mención o Dirección pueden gestionar la Feria y reasignar tutores.' USING ERRCODE = '42501';
  END IF;

  v_final_tutor := COALESCE(p_new_tutor_user_id, v_project.tutor_user_id);

  IF p_new_tutor_user_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
      FROM public.users u
      JOIN public.user_roles ur ON ur.user_id = u.id AND ur.is_active = true
      JOIN public.roles r ON r.id = ur.role_id AND r.code IN ('docente', 'coordinador_mencion')
     WHERE u.id = p_new_tutor_user_id
       AND u.deleted_at IS NULL
       AND u.is_active = true
       AND u.access_tier = 'verified_workspace'
  ) THEN
    RAISE EXCEPTION 'El docente seleccionado como tutor no cuenta con perfil institucional activo.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.socioproductive_projects
     SET feria_status = COALESCE(p_feria_status, feria_status),
         feria_stand_label = NULLIF(trim(COALESCE(p_feria_stand_label, '')), ''),
         feria_notes = NULLIF(trim(COALESCE(p_feria_notes, '')), ''),
         tutor_user_id = v_final_tutor,
         approval_status = CASE WHEN p_archive THEN 'archived' ELSE approval_status END
   WHERE id = p_project_id;

  IF p_feria_status IS DISTINCT FROM v_project.feria_status THEN
    INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
    SELECT pm.student_user_id,
           'lms_task',
           CASE
             WHEN p_feria_status = 'selected' THEN '¡Proyecto seleccionado para la Feria Socioproductiva!'
             WHEN p_feria_status = 'awarded' THEN '¡Proyecto distinguido en la Feria Socioproductiva!'
             WHEN p_feria_status = 'nominated' THEN 'Proyecto postulado a la Feria Socioproductiva'
             ELSE 'Actualización de Coordinación en tu proyecto PEST'
           END,
           v_project.title || COALESCE(' · Stand: ' || NULLIF(trim(COALESCE(p_feria_stand_label, '')), ''), ''),
           '/estudiante/proyectos'
      FROM public.socioproductive_project_members pm
     WHERE pm.project_id = p_project_id;
  END IF;

  IF p_new_tutor_user_id IS NOT NULL AND p_new_tutor_user_id IS DISTINCT FROM v_project.tutor_user_id THEN
    INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
    VALUES (
      p_new_tutor_user_id,
      'lms_task',
      'Tutoría de proyecto PEST asignada',
      'Coordinación te asignó la tutoría del proyecto "' || v_project.title || '".',
      '/docente/proyectos'
    );
  END IF;

  RETURN jsonb_build_object('ok', true, 'projectId', p_project_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_pest_gestionar_coordinacion(UUID, TEXT, TEXT, TEXT, UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_gestionar_coordinacion(UUID, TEXT, TEXT, TEXT, UUID, BOOLEAN) TO authenticated, service_role;
