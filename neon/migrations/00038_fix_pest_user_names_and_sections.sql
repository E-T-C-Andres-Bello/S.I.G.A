-- ============================================================================
-- S.I.G.A. — Migración 00038: Corrección de nombres de usuario y secciones PEST
-- E.T.C. "Andrés Bello" (DEA OD01340701) | 100 % DDL puro (cero INSERTs).
-- Corrige:
--   - public.users usa first_name + last_name (no full_name)
--   - public.sections usa deleted_at IS NULL (no is_active)
--   - Helpers SECURITY DEFINER para resolver nombres visibles sin relajar pol_users_select
-- ============================================================================

-- 1. Helper para obtener el nombre visible de un usuario verificado
CREATE OR REPLACE FUNCTION public.siga_pest_nombre_usuario(p_user_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN p_user_id IS NULL OR NOT (SELECT siga_internal.is_verified_workspace()) THEN NULL
    ELSE (
      SELECT trim(concat_ws(' ', u.first_name, u.last_name))
        FROM public.users u
       WHERE u.id = p_user_id
         AND u.deleted_at IS NULL
       LIMIT 1
    )
  END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_pest_nombre_usuario(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_nombre_usuario(UUID) TO authenticated, service_role;

-- 2. Resolver docente tutor PEST asignado a una sección sin exponer public.users bajo RLS
CREATE OR REPLACE FUNCTION public.siga_pest_obtener_tutor_seccion(
  p_section_id UUID,
  p_school_year_id UUID
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN p_section_id IS NULL
      OR p_school_year_id IS NULL
      OR NOT (SELECT siga_internal.is_verified_workspace())
    THEN NULL
    ELSE (
      SELECT jsonb_build_object(
               'userId', u.id,
               'fullName', trim(concat_ws(' ', u.first_name, u.last_name)),
               'email', u.institutional_email
             )
        FROM public.teacher_assignments ta
        JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
        JOIN public.subjects subj ON subj.id = cs.subject_id
        JOIN public.users u ON u.id = ta.teacher_user_id
       WHERE ta.section_id = p_section_id
         AND ta.school_year_id = p_school_year_id
         AND ta.is_active = true
         AND subj.code = 'PEST'
         AND u.deleted_at IS NULL
       LIMIT 1
    )
  END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_pest_obtener_tutor_seccion(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_obtener_tutor_seccion(UUID, UUID) TO authenticated, service_role;

-- 3. Listar docentes elegibles como tutores PEST para Coordinación / Dirección
CREATE OR REPLACE FUNCTION public.siga_pest_listar_docentes_tutores()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_result JSONB;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Se requiere una cuenta institucional verificada.' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['coordinador_mencion', 'direccion', 'control_estudios']) THEN
    RAISE EXCEPTION 'No tienes permisos para consultar la nómina docente.' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'userId', t.id,
        'fullName', t.full_name,
        'institutionalEmail', t.institutional_email
      )
      ORDER BY t.first_name ASC, t.last_name ASC
    ),
    '[]'::jsonb
  )
    INTO v_result
    FROM (
      SELECT DISTINCT
             u.id,
             u.first_name,
             u.last_name,
             trim(concat_ws(' ', u.first_name, u.last_name)) AS full_name,
             u.institutional_email
        FROM public.users u
        JOIN public.user_roles ur ON ur.user_id = u.id AND ur.is_active = true
        JOIN public.roles r ON r.id = ur.role_id AND r.code IN ('docente', 'coordinador_mencion')
       WHERE u.deleted_at IS NULL
         AND u.is_active = true
         AND u.access_tier = 'verified_workspace'
       ORDER BY u.first_name ASC, u.last_name ASC
       LIMIT 120
    ) t;

  RETURN v_result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_pest_listar_docentes_tutores() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_listar_docentes_tutores() TO authenticated, service_role;

-- 4. Redefinir siga_pest_listar_companeros_seccion usando first_name + last_name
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
        'fullName', trim(concat_ws(' ', u.first_name, u.last_name)),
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
      ORDER BY u.first_name ASC, u.last_name ASC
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

-- 5. Redefinir siga_pest_crear_proyecto usando sec.deleted_at IS NULL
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
     AND sec.deleted_at IS NULL
     AND sy.is_current = true
   LIMIT 1;

  IF v_section IS NULL THEN
    RAISE EXCEPTION 'La sección seleccionada no pertenece al año escolar vigente.' USING ERRCODE = '22023';
  END IF;

  IF v_section.grade_year < 1 OR v_section.grade_year > 5 THEN
    RAISE EXCEPTION 'El área PEST aplica únicamente de 1.º a 5.º año.' USING ERRCODE = '22023';
  END IF;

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
