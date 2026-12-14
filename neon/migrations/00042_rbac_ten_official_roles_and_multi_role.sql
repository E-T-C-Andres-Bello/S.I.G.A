-- ============================================================================
-- S.I.G.A. · Migración 00042 — División RBAC/RLS por los 10 Roles Oficiales
-- (y soporte Multi-Rol + Cierre de Brecha K12 en Orientación)
-- Migración 100% DDL pura (catálogos en neon/seed/catalogos_base.sql)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. HELPERS INTERNOS PARA COMPONENTES PEDAGÓGICOS Y CARTELERA (10 ROLES)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION siga_internal.current_pedagogical_component()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF siga_internal.has_any_role(ARRAY['direccion', 'subdirector_academico', 'control_estudios']) THEN
    RETURN NULL;
  END IF;

  IF siga_internal.has_any_role(ARRAY['coordinador_formacion_cientifica'])
     AND NOT siga_internal.has_any_role(ARRAY['coordinador_formacion_general']) THEN
    RETURN 'formacion_cientifica_tecnologica';
  END IF;

  IF siga_internal.has_any_role(ARRAY['coordinador_formacion_general'])
     AND NOT siga_internal.has_any_role(ARRAY['coordinador_formacion_cientifica']) THEN
    RETURN 'formacion_general';
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION siga_internal.current_pedagogical_component() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION siga_internal.current_pedagogical_component() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION siga_internal.resolve_bulletin_department_label()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_coord_mencion_id UUID;
  v_mencion_name TEXT;
BEGIN
  IF siga_internal.has_any_role(ARRAY['direccion']) THEN
    RETURN 'Dirección';
  END IF;

  IF siga_internal.has_any_role(ARRAY['subdirector_academico']) THEN
    RETURN 'Subdirección Académica';
  END IF;

  IF siga_internal.has_any_role(ARRAY['subdirector_tecnico']) THEN
    RETURN 'Subdirección Técnica';
  END IF;

  IF siga_internal.has_any_role(ARRAY['control_estudios']) THEN
    RETURN 'Control de Estudios y Evaluación';
  END IF;

  IF siga_internal.has_any_role(ARRAY['orientacion']) THEN
    RETURN 'Orientación y Bienestar';
  END IF;

  IF siga_internal.has_any_role(ARRAY['coordinador_pasantias']) THEN
    RETURN 'Coord. Pasantías 6.º Año';
  END IF;

  IF siga_internal.has_any_role(ARRAY['coordinador_formacion_cientifica']) THEN
    RETURN 'Coord. Formación Científica y Tecnológica';
  END IF;

  IF siga_internal.has_any_role(ARRAY['coordinador_formacion_general']) THEN
    RETURN 'Coord. Formación General';
  END IF;

  v_coord_mencion_id := siga_internal.current_coord_mencion_id();
  IF v_coord_mencion_id IS NOT NULL THEN
    SELECT m.name INTO v_mencion_name
      FROM public.menciones m
     WHERE m.id = v_coord_mencion_id
     LIMIT 1;
    RETURN 'Coord. ' || COALESCE(v_mencion_name, 'Mención');
  END IF;

  IF siga_internal.has_any_role(ARRAY['coordinador_cultura']) THEN
    RETURN 'Coordinación de Cultura';
  END IF;

  RETURN 'E.T.C. "Andrés Bello"';
END;
$$;

REVOKE ALL ON FUNCTION siga_internal.resolve_bulletin_department_label() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION siga_internal.resolve_bulletin_department_label() TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. CONTEXTO DE SESIÓN MULTI-ROL (active_roles + valid_from/valid_until)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.siga_get_dashboard_session_context()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_auth_uid UUID := auth.uid();
  v_auth_email TEXT := lower(trim(COALESCE(auth.jwt() ->> 'email', '')));
  v_user RECORD;
  v_primary_role TEXT;
  v_any_requires_workspace BOOLEAN := false;
  v_active_roles JSONB := '[]'::jsonb;
  v_unread_count INTEGER := 0;
  v_current_grade_year SMALLINT := NULL;
BEGIN
  IF v_auth_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'not_enrolled');
  END IF;

  SELECT u.id,
         u.first_name,
         u.last_name,
         u.cedula,
         u.institutional_email,
         u.recovery_email,
         u.phone,
         u.access_tier,
         u.avatar_webp_url,
         u.is_active
    INTO v_user
    FROM public.users u
   WHERE u.auth_user_id = v_auth_uid
     AND u.deleted_at IS NULL
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'not_enrolled');
  END IF;

  IF NOT v_user.is_active OR v_user.access_tier = 'suspended' THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'account_suspended');
  END IF;

  IF v_user.access_tier <> 'provisional_cedula'
     AND v_auth_email !~* '^[^@\s]+@etcandresbello\.org$' THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'domain_not_allowed');
  END IF;

  WITH valid_roles AS (
    SELECT r.code,
           r.name,
           r.hierarchy_level,
           r.requires_workspace,
           ur.mencion_id,
           m.name AS mencion_name,
           ur.created_at
      FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      LEFT JOIN public.menciones m ON m.id = ur.mencion_id
     WHERE ur.user_id = v_user.id
       AND ur.is_active = true
       AND r.is_active = true
       AND ur.valid_from <= CURRENT_DATE
       AND (ur.valid_until IS NULL OR ur.valid_until >= CURRENT_DATE)
       AND r.code = ANY(ARRAY[
         'direccion',
         'subdirector_academico',
         'subdirector_tecnico',
         'control_estudios',
         'orientacion',
         'coordinador_pasantias',
         'coordinador_formacion_cientifica',
         'coordinador_formacion_general',
         'coordinador_mencion',
         'coordinador_cultura',
         'docente',
         'estudiante'
       ])
  ),
  dedup_roles AS (
    SELECT DISTINCT ON (code)
           code, name, hierarchy_level, requires_workspace, mencion_id, mencion_name
      FROM valid_roles
     ORDER BY code, created_at DESC
  )
  SELECT (array_agg(code ORDER BY hierarchy_level DESC))[1],
         COALESCE(bool_or(requires_workspace), false),
         COALESCE(
           jsonb_agg(
             jsonb_build_object(
               'code', code,
               'name', name,
               'hierarchyLevel', hierarchy_level,
               'mencionId', mencion_id,
               'mencionName', mencion_name
             )
             ORDER BY hierarchy_level DESC, name ASC
           ),
           '[]'::jsonb
         )
    INTO v_primary_role,
         v_any_requires_workspace,
         v_active_roles
    FROM dedup_roles;

  IF v_primary_role IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'role_missing');
  END IF;

  IF v_user.access_tier = 'provisional_cedula' AND v_any_requires_workspace THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'domain_not_allowed');
  END IF;

  SELECT count(*)::integer
    INTO v_unread_count
    FROM public.notifications n
   WHERE n.recipient_user_id = v_user.id
     AND n.is_read = false;

  IF EXISTS (
    SELECT 1
      FROM jsonb_array_elements(v_active_roles) el
     WHERE el ->> 'code' = 'estudiante'
  ) THEN
    SELECT e.grade_year
      INTO v_current_grade_year
      FROM public.enrollments e
      JOIN public.school_years sy ON sy.id = e.school_year_id
     WHERE e.student_user_id = v_user.id
       AND e.deleted_at IS NULL
     ORDER BY sy.is_current DESC, sy.start_date DESC NULLS LAST, e.grade_year DESC
     LIMIT 1;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'internal_user_id', v_user.id,
    'first_name', v_user.first_name,
    'last_name', v_user.last_name,
    'cedula', v_user.cedula,
    'institutional_email', v_user.institutional_email,
    'recovery_email', v_user.recovery_email,
    'phone', v_user.phone,
    'access_tier', v_user.access_tier,
    'avatar_webp_url', v_user.avatar_webp_url,
    'primary_role', v_primary_role,
    'active_roles', v_active_roles,
    'unread_notifications_count', COALESCE(v_unread_count, 0),
    'current_grade_year', v_current_grade_year
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_get_dashboard_session_context() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_get_dashboard_session_context() TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. ANALÍTICA BI SEGMENTADA PARA LOS 9 ROLES ANALÍTICOS (ANTI-IDOR EN SQL)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.siga_get_analytics_bi_overview(
  p_school_year_id UUID DEFAULT NULL,
  p_momento_number SMALLINT DEFAULT NULL,
  p_mencion_id UUID DEFAULT NULL,
  p_curriculum_component TEXT DEFAULT NULL,
  p_grade_year SMALLINT DEFAULT NULL,
  p_risk_only BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_is_full_admin BOOLEAN := false;
  v_is_sub_tec BOOLEAN := false;
  v_is_coord_cientifica BOOLEAN := false;
  v_is_coord_general BOOLEAN := false;
  v_is_coord_pasantias BOOLEAN := false;
  v_is_orientacion BOOLEAN := false;
  v_coord_mencion_id UUID := NULL;
  v_effective_mencion_id UUID := NULL;
  v_effective_component TEXT := NULL;
  v_effective_grade SMALLINT := NULL;
  v_tech_only BOOLEAN := false;
  v_risk_only BOOLEAN := COALESCE(p_risk_only, false);
  v_school_year public.school_years%ROWTYPE;
  v_momento public.momentos%ROWTYPE;
  v_summary JSONB;
  v_teacher_sla JSONB := '[]'::jsonb;
  v_secretariat_sla JSONB;
  v_section_saturation JSONB := '[]'::jsonb;
  v_filter_subjects JSONB := '[]'::jsonb;
  v_risk_alerts JSONB := '[]'::jsonb;
  v_cdce_matrix JSONB := '[]'::jsonb;
  v_school_years JSONB;
  v_menciones JSONB;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: requiere sesión institucional verificada'
      USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY[
    'direccion',
    'subdirector_academico',
    'subdirector_tecnico',
    'control_estudios',
    'orientacion',
    'coordinador_pasantias',
    'coordinador_formacion_cientifica',
    'coordinador_formacion_general',
    'coordinador_mencion'
  ]) THEN
    RAISE EXCEPTION 'Acceso denegado: rol sin privilegios de analítica institucional'
      USING ERRCODE = '42501';
  END IF;

  v_is_full_admin := siga_internal.has_any_role(ARRAY['direccion', 'subdirector_academico', 'control_estudios']);
  v_is_sub_tec := siga_internal.has_any_role(ARRAY['subdirector_tecnico']);
  v_is_coord_cientifica := siga_internal.has_any_role(ARRAY['coordinador_formacion_cientifica']);
  v_is_coord_general := siga_internal.has_any_role(ARRAY['coordinador_formacion_general']);
  v_is_coord_pasantias := siga_internal.has_any_role(ARRAY['coordinador_pasantias']);
  v_is_orientacion := siga_internal.has_any_role(ARRAY['orientacion']);

  IF p_curriculum_component IS NOT NULL AND trim(p_curriculum_component) <> '' THEN
    IF trim(p_curriculum_component) NOT IN ('formacion_general', 'formacion_cientifica_tecnologica', 'practica_vocacional_profesional') THEN
      RAISE EXCEPTION 'Componente curricular inválido' USING ERRCODE = '22023';
    END IF;
    v_effective_component := trim(p_curriculum_component);
  END IF;

  IF p_grade_year IS NOT NULL THEN
    IF p_grade_year < 1 OR p_grade_year > 6 THEN
      RAISE EXCEPTION 'Año escolar cursante inválido (1-6)' USING ERRCODE = '22023';
    END IF;
    v_effective_grade := p_grade_year;
  END IF;

  -- Reglas estrictas de acotamiento por alcance del rol cuando no posee jefatura global
  IF NOT v_is_full_admin THEN
    IF v_is_sub_tec THEN
      v_tech_only := true;
      IF v_effective_component = 'formacion_general' THEN
        v_effective_component := 'formacion_cientifica_tecnologica';
      END IF;
    ELSIF v_is_coord_cientifica AND NOT v_is_coord_general THEN
      v_effective_component := 'formacion_cientifica_tecnologica';
    ELSIF v_is_coord_general AND NOT v_is_coord_cientifica THEN
      v_effective_component := 'formacion_general';
    ELSIF siga_internal.has_any_role(ARRAY['coordinador_mencion']) THEN
      SELECT ur.mencion_id
        INTO v_coord_mencion_id
        FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
       WHERE ur.user_id = v_actor_id
         AND ur.is_active = true
         AND r.code = 'coordinador_mencion'
         AND ur.valid_from <= CURRENT_DATE
         AND (ur.valid_until IS NULL OR ur.valid_until >= CURRENT_DATE)
       ORDER BY ur.created_at DESC
       LIMIT 1;

      IF v_coord_mencion_id IS NULL THEN
        RAISE EXCEPTION 'Acceso denegado: coordinación sin mención asignada'
          USING ERRCODE = '42501';
      END IF;
    ELSIF v_is_coord_pasantias AND NOT v_is_orientacion THEN
      v_effective_grade := 6;
    ELSIF v_is_orientacion AND NOT v_is_coord_pasantias THEN
      v_risk_only := true;
    END IF;
  END IF;

  -- Anti-IDOR: un coordinador de mención acotado nunca puede consultar otra mención
  v_effective_mencion_id := COALESCE(v_coord_mencion_id, p_mencion_id);

  IF p_school_year_id IS NOT NULL THEN
    SELECT * INTO v_school_year FROM public.school_years WHERE id = p_school_year_id LIMIT 1;
  END IF;

  IF v_school_year.id IS NULL THEN
    SELECT * INTO v_school_year
      FROM public.school_years
     ORDER BY is_current DESC, (status = 'active') DESC, start_date DESC
     LIMIT 1;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object('id', sy.id, 'code', sy.code, 'name', sy.name, 'status', sy.status, 'isCurrent', sy.is_current)
      ORDER BY sy.is_current DESC, sy.start_date DESC
    ),
    '[]'::jsonb
  ) INTO v_school_years FROM public.school_years sy;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object('id', m.id, 'code', m.code, 'name', m.name)
      ORDER BY m.name ASC
    ),
    '[]'::jsonb
  ) INTO v_menciones
    FROM public.menciones m
   WHERE m.is_active = true
     AND (v_coord_mencion_id IS NULL OR m.id = v_coord_mencion_id);

  v_secretariat_sla := jsonb_build_object(
    'totalRequests', 0, 'pendingCount', 0, 'inReviewCount', 0, 'approvedCount', 0,
    'deliveredCount', 0, 'rejectedCount', 0, 'avgResolutionHours', NULL,
    'oldestPendingHours', NULL, 'officialDocumentsIssued', 0
  );

  IF v_school_year.id IS NULL THEN
    RETURN jsonb_build_object(
      'source', 'neon_oltp',
      'scopedMencionId', v_coord_mencion_id,
      'activeFilters', jsonb_build_object(
        'mencionId', v_effective_mencion_id,
        'curriculumComponent', v_effective_component,
        'gradeYear', v_effective_grade,
        'riskOnly', v_risk_only
      ),
      'schoolYears', v_school_years,
      'menciones', v_menciones,
      'activeSchoolYear', NULL,
      'activeMomento', NULL,
      'summary', jsonb_build_object(
        'activeStudents', 0, 'totalSections', 0, 'totalAssignments', 0,
        'attendanceRatePct', NULL, 'passingRatePct', NULL, 'pendingRequests', 0
      ),
      'teacherSla', '[]'::jsonb,
      'secretariatSla', v_secretariat_sla,
      'sectionSaturation', '[]'::jsonb,
      'filterSubjects', '[]'::jsonb,
      'riskAlerts', '[]'::jsonb,
      'cdceMatrix', '[]'::jsonb,
      'generatedAt', now()
    );
  END IF;

  IF p_momento_number IS NOT NULL THEN
    SELECT * INTO v_momento
      FROM public.momentos
     WHERE school_year_id = v_school_year.id AND moment_number = p_momento_number
     LIMIT 1;
  END IF;

  IF v_momento.id IS NULL THEN
    SELECT * INTO v_momento
      FROM public.momentos
     WHERE school_year_id = v_school_year.id
     ORDER BY (status = 'open') DESC, moment_number DESC
     LIMIT 1;
  END IF;

  WITH scoped_enrollments AS (
    SELECT e.id, e.student_user_id, e.section_id, e.mencion_id, e.grade_year, e.enrollment_status
      FROM public.enrollments e
     WHERE e.school_year_id = v_school_year.id
       AND e.deleted_at IS NULL
       AND (v_effective_mencion_id IS NULL OR e.mencion_id = v_effective_mencion_id)
       AND (v_effective_grade IS NULL OR e.grade_year = v_effective_grade)
  ),
  scoped_sections AS (
    SELECT s.id
      FROM public.sections s
     WHERE s.school_year_id = v_school_year.id
       AND s.deleted_at IS NULL
       AND (v_effective_mencion_id IS NULL OR s.mencion_id = v_effective_mencion_id)
       AND (v_effective_grade IS NULL OR s.grade_year = v_effective_grade)
  ),
  scoped_assignments AS (
    SELECT ta.id
      FROM public.teacher_assignments ta
      JOIN public.sections s ON s.id = ta.section_id
      JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
     WHERE ta.school_year_id = v_school_year.id
       AND ta.is_active = true
       AND s.deleted_at IS NULL
       AND (v_effective_mencion_id IS NULL OR s.mencion_id = v_effective_mencion_id)
       AND (v_effective_grade IS NULL OR s.grade_year = v_effective_grade)
       AND (v_effective_component IS NULL OR cs.curriculum_component = v_effective_component)
       AND (NOT v_tech_only OR cs.curriculum_component IN ('formacion_cientifica_tecnologica', 'practica_vocacional_profesional'))
  ),
  att_stats AS (
    SELECT
      COUNT(*) AS total_marks,
      COUNT(*) FILTER (WHERE ar.status IN ('present', 'late', 'justified')) AS attended_marks
    FROM public.attendance_records ar
    JOIN scoped_enrollments se ON se.id = ar.enrollment_id
  ),
  grade_stats AS (
    SELECT
      COUNT(*) AS total_grades,
      COUNT(*) FILTER (
        WHERE (mfg.final_numeric IS NOT NULL AND mfg.final_numeric >= sub.passing_threshold)
           OR (mfg.final_literal IS NOT NULL AND mfg.final_literal IN ('A', 'B', 'C'))
      ) AS passed_grades
    FROM public.moment_final_grades mfg
    JOIN scoped_enrollments se ON se.id = mfg.enrollment_id
    JOIN public.curriculum_subjects cs ON cs.id = mfg.curriculum_subject_id
    JOIN public.subjects sub ON sub.id = cs.subject_id
    WHERE (v_momento.id IS NULL OR mfg.momento_id = v_momento.id)
      AND (v_effective_component IS NULL OR cs.curriculum_component = v_effective_component)
      AND (NOT v_tech_only OR cs.curriculum_component IN ('formacion_cientifica_tecnologica', 'practica_vocacional_profesional'))
  ),
  req_pending AS (
    SELECT COUNT(*) AS cnt
      FROM public.student_requests sr
      LEFT JOIN public.enrollments e ON e.id = sr.enrollment_id AND e.deleted_at IS NULL
     WHERE sr.status IN ('pending', 'in_review')
       AND (
         (
           e.id IS NOT NULL
           AND e.school_year_id = v_school_year.id
           AND (v_effective_mencion_id IS NULL OR e.mencion_id = v_effective_mencion_id)
           AND (v_effective_grade IS NULL OR e.grade_year = v_effective_grade)
         )
         OR (sr.enrollment_id IS NULL AND v_effective_mencion_id IS NULL AND v_effective_grade IS NULL AND sr.created_at >= v_school_year.start_date::timestamptz)
       )
  )
  SELECT jsonb_build_object(
    'activeStudents', (SELECT COUNT(*) FROM scoped_enrollments WHERE enrollment_status = 'active'),
    'totalSections', (SELECT COUNT(*) FROM scoped_sections),
    'totalAssignments', (SELECT COUNT(*) FROM scoped_assignments),
    'attendanceRatePct', (
      SELECT CASE WHEN total_marks > 0 THEN ROUND((attended_marks::numeric / total_marks) * 100, 1) ELSE NULL END FROM att_stats
    ),
    'passingRatePct', (
      SELECT CASE WHEN total_grades > 0 THEN ROUND((passed_grades::numeric / total_grades) * 100, 1) ELSE NULL END FROM grade_stats
    ),
    'pendingRequests', (SELECT cnt FROM req_pending)
  ) INTO v_summary;

  IF NOT v_risk_only THEN
    WITH section_counts AS (
      SELECT e.section_id, COUNT(*) AS enrolled_count
        FROM public.enrollments e
       WHERE e.school_year_id = v_school_year.id
         AND e.deleted_at IS NULL
         AND e.enrollment_status = 'active'
       GROUP BY e.section_id
    ),
    graded_by_section_subject AS (
      SELECT e2.section_id, mfg.curriculum_subject_id, COUNT(*) AS graded_count
        FROM public.moment_final_grades mfg
        JOIN public.enrollments e2 ON e2.id = mfg.enrollment_id
       WHERE e2.school_year_id = v_school_year.id
         AND e2.deleted_at IS NULL
         AND e2.enrollment_status = 'active'
         AND (v_momento.id IS NULL OR mfg.momento_id = v_momento.id)
         AND (mfg.final_numeric IS NOT NULL OR mfg.final_literal IS NOT NULL)
       GROUP BY e2.section_id, mfg.curriculum_subject_id
    ),
    assignment_rows AS (
      SELECT
        ta.id AS assignment_id,
        u.first_name || ' ' || u.last_name AS teacher_name,
        sub.name AS subject_name,
        sub.code AS subject_code,
        m.id AS mencion_id,
        m.name AS mencion_name,
        s.grade_year,
        s.section_letter,
        COALESCE(sc.enrolled_count, 0) AS enrolled_count,
        COALESCE(ep.status, 'missing') AS plan_status,
        COALESCE(gb.graded_count, 0) AS graded_count
      FROM public.teacher_assignments ta
      JOIN public.users u ON u.id = ta.teacher_user_id
      JOIN public.sections s ON s.id = ta.section_id
      JOIN public.menciones m ON m.id = s.mencion_id
      JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
      JOIN public.subjects sub ON sub.id = cs.subject_id
      LEFT JOIN section_counts sc ON sc.section_id = ta.section_id
      LEFT JOIN graded_by_section_subject gb
        ON gb.section_id = ta.section_id
       AND gb.curriculum_subject_id = ta.curriculum_subject_id
      LEFT JOIN public.evaluation_plans ep
        ON ep.teacher_assignment_id = ta.id
       AND (v_momento.id IS NULL OR ep.momento_id = v_momento.id)
      WHERE ta.school_year_id = v_school_year.id
        AND ta.is_active = true
        AND s.deleted_at IS NULL
        AND (v_effective_mencion_id IS NULL OR s.mencion_id = v_effective_mencion_id)
        AND (v_effective_grade IS NULL OR s.grade_year = v_effective_grade)
        AND (v_effective_component IS NULL OR cs.curriculum_component = v_effective_component)
        AND (NOT v_tech_only OR cs.curriculum_component IN ('formacion_cientifica_tecnologica', 'practica_vocacional_profesional'))
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'assignmentId', ar.assignment_id,
          'teacherName', ar.teacher_name,
          'subjectName', ar.subject_name,
          'subjectCode', ar.subject_code,
          'mencionId', ar.mencion_id,
          'mencionName', ar.mencion_name,
          'gradeYear', ar.grade_year,
          'sectionLetter', ar.section_letter,
          'enrolledCount', ar.enrolled_count,
          'gradedCount', ar.graded_count,
          'planStatus', ar.plan_status,
          'completionPct', CASE WHEN ar.enrolled_count > 0 THEN LEAST(100, ROUND((ar.graded_count::numeric / ar.enrolled_count) * 100, 1)) ELSE 0 END,
          'slaStatus', CASE
            WHEN ar.enrolled_count = 0 THEN 'on_track'
            WHEN (ar.graded_count::numeric / ar.enrolled_count) >= 0.8 AND ar.plan_status IN ('published', 'locked') THEN 'on_track'
            WHEN (ar.graded_count::numeric / ar.enrolled_count) >= 0.4 THEN 'warning'
            ELSE 'critical'
          END
        )
        ORDER BY (CASE WHEN ar.enrolled_count > 0 THEN (ar.graded_count::numeric / ar.enrolled_count) ELSE 1 END) ASC, ar.grade_year ASC, ar.section_letter ASC
      ),
      '[]'::jsonb
    ) INTO v_teacher_sla FROM assignment_rows ar;

    WITH scoped_reqs AS (
      SELECT sr.id, sr.status, sr.sla_entered_at, sr.resolved_at
        FROM public.student_requests sr
        LEFT JOIN public.enrollments e ON e.id = sr.enrollment_id AND e.deleted_at IS NULL
       WHERE (
         (
           e.id IS NOT NULL
           AND e.school_year_id = v_school_year.id
           AND (v_effective_mencion_id IS NULL OR e.mencion_id = v_effective_mencion_id)
           AND (v_effective_grade IS NULL OR e.grade_year = v_effective_grade)
         )
         OR (sr.enrollment_id IS NULL AND v_effective_mencion_id IS NULL AND v_effective_grade IS NULL AND sr.created_at >= v_school_year.start_date::timestamptz)
       )
    ),
    scoped_docs AS (
      SELECT COUNT(*) AS cnt
        FROM public.official_documents od
       WHERE od.status = 'valid'
         AND od.issued_at >= v_school_year.start_date::timestamptz
    )
    SELECT jsonb_build_object(
      'totalRequests', COUNT(*),
      'pendingCount', COUNT(*) FILTER (WHERE status = 'pending'),
      'inReviewCount', COUNT(*) FILTER (WHERE status = 'in_review'),
      'approvedCount', COUNT(*) FILTER (WHERE status = 'approved'),
      'deliveredCount', COUNT(*) FILTER (WHERE status = 'delivered'),
      'rejectedCount', COUNT(*) FILTER (WHERE status = 'rejected'),
      'avgResolutionHours', ROUND(AVG(EXTRACT(EPOCH FROM (resolved_at - sla_entered_at)) / 3600.0) FILTER (WHERE resolved_at IS NOT NULL)::numeric, 1),
      'oldestPendingHours', ROUND(MAX(EXTRACT(EPOCH FROM (now() - sla_entered_at)) / 3600.0) FILTER (WHERE status IN ('pending', 'in_review'))::numeric, 1),
      'officialDocumentsIssued', (SELECT cnt FROM scoped_docs)
    ) INTO v_secretariat_sla FROM scoped_reqs;

    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'sectionId', sec.id, 'mencionId', m.id, 'mencionName', m.name,
          'gradeYear', sec.grade_year, 'sectionLetter', sec.section_letter,
          'capacity', sec.capacity, 'enrolledCount', sec.active_cnt, 'preEnrolledCount', sec.pre_cnt,
          'occupancyPct', ROUND((sec.active_cnt::numeric / GREATEST(sec.capacity, 1)) * 100, 1),
          'saturationStatus', CASE
            WHEN (sec.active_cnt::numeric / GREATEST(sec.capacity, 1)) >= 0.95 THEN 'saturated'
            WHEN (sec.active_cnt::numeric / GREATEST(sec.capacity, 1)) >= 0.80 THEN 'high'
            ELSE 'normal'
          END
        )
        ORDER BY (sec.active_cnt::numeric / GREATEST(sec.capacity, 1)) DESC, sec.grade_year ASC, sec.section_letter ASC
      ),
      '[]'::jsonb
    ) INTO v_section_saturation
    FROM (
      SELECT s.id, s.mencion_id, s.grade_year, s.section_letter, s.capacity,
             COUNT(e.id) FILTER (WHERE e.enrollment_status = 'active') AS active_cnt,
             COUNT(e.id) FILTER (WHERE e.enrollment_status = 'pre_enrolled') AS pre_cnt
        FROM public.sections s
        LEFT JOIN public.enrollments e ON e.section_id = s.id AND e.deleted_at IS NULL
       WHERE s.school_year_id = v_school_year.id
         AND s.deleted_at IS NULL
         AND (v_effective_mencion_id IS NULL OR s.mencion_id = v_effective_mencion_id)
         AND (v_effective_grade IS NULL OR s.grade_year = v_effective_grade)
       GROUP BY s.id, s.mencion_id, s.grade_year, s.section_letter, s.capacity
    ) sec
    JOIN public.menciones m ON m.id = sec.mencion_id;

    WITH subject_agg AS (
      SELECT cs.id AS curriculum_subject_id, sub.code AS subject_code, sub.name AS subject_name,
             sub.grading_scale, sub.passing_threshold, m.id AS mencion_id, m.name AS mencion_name, cs.grade_year,
             COUNT(mfg.id) AS total_graded,
             COUNT(mfg.id) FILTER (
               WHERE (mfg.final_numeric IS NOT NULL AND mfg.final_numeric < sub.passing_threshold)
                  OR (mfg.final_literal IS NOT NULL AND mfg.final_literal IN ('D', 'E'))
             ) AS failed_count,
             ROUND(AVG(mfg.final_numeric)::numeric, 2) AS avg_numeric
        FROM public.curriculum_subjects cs
        JOIN public.subjects sub ON sub.id = cs.subject_id
        JOIN public.menciones m ON m.id = cs.mencion_id
        JOIN public.enrollments e
          ON e.mencion_id = cs.mencion_id AND e.grade_year = cs.grade_year
         AND e.school_year_id = v_school_year.id AND e.deleted_at IS NULL AND e.enrollment_status = 'active'
        JOIN public.moment_final_grades mfg
          ON mfg.enrollment_id = e.id AND mfg.curriculum_subject_id = cs.id
         AND (v_momento.id IS NULL OR mfg.momento_id = v_momento.id)
       WHERE cs.is_active = true
         AND (v_effective_mencion_id IS NULL OR cs.mencion_id = v_effective_mencion_id)
         AND (v_effective_grade IS NULL OR cs.grade_year = v_effective_grade)
         AND (v_effective_component IS NULL OR cs.curriculum_component = v_effective_component)
         AND (NOT v_tech_only OR cs.curriculum_component IN ('formacion_cientifica_tecnologica', 'practica_vocacional_profesional'))
       GROUP BY cs.id, sub.code, sub.name, sub.grading_scale, sub.passing_threshold, m.id, m.name, cs.grade_year
    ),
    pending_agg AS (
      SELECT psa.curriculum_subject_id, COUNT(DISTINCT psa.student_user_id) FILTER (WHERE psa.passed = false) AS pending_students
        FROM public.pending_subject_attempts psa
       WHERE psa.school_year_id = v_school_year.id
       GROUP BY psa.curriculum_subject_id
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'curriculumSubjectId', sa.curriculum_subject_id, 'subjectCode', sa.subject_code, 'subjectName', sa.subject_name,
          'mencionId', sa.mencion_id, 'mencionName', sa.mencion_name, 'gradeYear', sa.grade_year,
          'totalGraded', sa.total_graded, 'failedCount', sa.failed_count,
          'failureRatePct', CASE WHEN sa.total_graded > 0 THEN ROUND((sa.failed_count::numeric / sa.total_graded) * 100, 1) ELSE 0 END,
          'avgNumeric', sa.avg_numeric, 'pendingStudents', COALESCE(pa.pending_students, 0)
        )
        ORDER BY (CASE WHEN sa.total_graded > 0 THEN (sa.failed_count::numeric / sa.total_graded) ELSE 0 END) DESC, sa.failed_count DESC
      ),
      '[]'::jsonb
    ) INTO v_filter_subjects
      FROM subject_agg sa
      LEFT JOIN pending_agg pa ON pa.curriculum_subject_id = sa.curriculum_subject_id;
  END IF;

  -- Alertas de riesgo temprano
  WITH active_enr AS (
    SELECT e.id AS enrollment_id, e.student_user_id, e.mencion_id, e.section_id
      FROM public.enrollments e
     WHERE e.school_year_id = v_school_year.id
       AND e.deleted_at IS NULL
       AND e.enrollment_status = 'active'
       AND (v_effective_mencion_id IS NULL OR e.mencion_id = v_effective_mencion_id)
       AND (v_effective_grade IS NULL OR e.grade_year = v_effective_grade)
  ),
  att_by_enr AS (
    SELECT ar.enrollment_id,
           COUNT(*) AS total_sessions,
           COUNT(*) FILTER (WHERE ar.status = 'absent') AS absent_sessions
      FROM public.attendance_records ar
      JOIN active_enr ae ON ae.enrollment_id = ar.enrollment_id
     GROUP BY ar.enrollment_id
  ),
  grd_by_enr AS (
    SELECT mfg.enrollment_id,
           COUNT(*) FILTER (
             WHERE (mfg.final_numeric IS NOT NULL AND mfg.final_numeric < sub.passing_threshold)
                OR (mfg.final_literal IS NOT NULL AND mfg.final_literal IN ('D', 'E'))
           ) AS failed_subjects,
           ROUND(AVG(mfg.final_numeric)::numeric, 1) AS avg_grade
      FROM public.moment_final_grades mfg
      JOIN active_enr ae ON ae.enrollment_id = mfg.enrollment_id
      JOIN public.curriculum_subjects cs ON cs.id = mfg.curriculum_subject_id
      JOIN public.subjects sub ON sub.id = cs.subject_id
     WHERE (v_momento.id IS NULL OR mfg.momento_id = v_momento.id)
       AND (v_effective_component IS NULL OR cs.curriculum_component = v_effective_component)
       AND (NOT v_tech_only OR cs.curriculum_component IN ('formacion_cientifica_tecnologica', 'practica_vocacional_profesional'))
     GROUP BY mfg.enrollment_id
  ),
  pend_by_student AS (
    SELECT psa.student_user_id, COUNT(DISTINCT psa.curriculum_subject_id) AS pending_count
      FROM public.pending_subject_attempts psa
     WHERE psa.school_year_id = v_school_year.id
       AND psa.passed = false
     GROUP BY psa.student_user_id
  ),
  student_metrics AS (
    SELECT ae.enrollment_id, u.id AS student_user_id,
           u.first_name || ' ' || u.last_name AS full_name,
           RIGHT(u.cedula, 4) AS cedula_last4,
           m.id AS mencion_id, m.name AS mencion_name,
           s.grade_year, s.section_letter,
           CASE WHEN COALESCE(att.total_sessions, 0) > 0
                THEN ROUND((att.absent_sessions::numeric / att.total_sessions) * 100, 1)
                ELSE 0 END AS absence_rate_pct,
           COALESCE(grd.failed_subjects, 0) AS failed_subjects,
           grd.avg_grade,
           COALESCE(pend.pending_count, 0) AS pending_count
      FROM active_enr ae
      JOIN public.users u ON u.id = ae.student_user_id AND u.deleted_at IS NULL
      JOIN public.sections s ON s.id = ae.section_id
      JOIN public.menciones m ON m.id = ae.mencion_id
      LEFT JOIN att_by_enr att ON att.enrollment_id = ae.enrollment_id
      LEFT JOIN grd_by_enr grd ON grd.enrollment_id = ae.enrollment_id
      LEFT JOIN pend_by_student pend ON pend.student_user_id = ae.student_user_id
  ),
  scored_students AS (
    SELECT sm.*,
           LEAST(100, ROUND(
             (CASE WHEN sm.absence_rate_pct >= 10 THEN LEAST(50, sm.absence_rate_pct * 1.4) ELSE 0 END) +
             (sm.failed_subjects * 16) +
             (sm.pending_count * 10) +
             (CASE WHEN sm.avg_grade IS NOT NULL AND sm.avg_grade < 10 THEN 15 ELSE 0 END)
           ))::int AS risk_score
      FROM student_metrics sm
     WHERE sm.absence_rate_pct >= 15
        OR sm.failed_subjects >= 2
        OR sm.pending_count >= 1
        OR (sm.avg_grade IS NOT NULL AND sm.avg_grade < 10)
     ORDER BY risk_score DESC, sm.absence_rate_pct DESC, sm.failed_subjects DESC
     LIMIT 50
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'studentUserId', ss.student_user_id, 'fullName', ss.full_name, 'cedulaLast4', ss.cedula_last4,
        'mencionId', ss.mencion_id, 'mencionName', ss.mencion_name, 'gradeYear', ss.grade_year,
        'sectionLetter', ss.section_letter, 'absenceRatePct', ss.absence_rate_pct,
        'failedSubjects', ss.failed_subjects, 'pendingCount', ss.pending_count,
        'avgGrade', ss.avg_grade, 'riskScore', ss.risk_score,
        'riskLevel', CASE WHEN ss.risk_score >= 60 OR ss.absence_rate_pct >= 25 OR ss.failed_subjects >= 3 THEN 'high' ELSE 'medium' END
      )
      ORDER BY ss.risk_score DESC, ss.absence_rate_pct DESC, ss.failed_subjects DESC
    ),
    '[]'::jsonb
  ) INTO v_risk_alerts FROM scored_students ss;

  IF NOT v_risk_only THEN
    WITH sec_base AS (
      SELECT s.id AS section_id, s.mencion_id, s.grade_year
        FROM public.sections s
       WHERE s.school_year_id = v_school_year.id
         AND s.deleted_at IS NULL
         AND (v_effective_mencion_id IS NULL OR s.mencion_id = v_effective_mencion_id)
         AND (v_effective_grade IS NULL OR s.grade_year = v_effective_grade)
    ),
    enr_base AS (
      SELECT e.id AS enrollment_id, sb.mencion_id, sb.grade_year, e.enrollment_status
        FROM sec_base sb
        JOIN public.enrollments e ON e.section_id = sb.section_id AND e.deleted_at IS NULL
    ),
    sec_counts AS (
      SELECT mencion_id, grade_year, COUNT(*) AS total_sections
        FROM sec_base
       GROUP BY mencion_id, grade_year
    ),
    enr_counts AS (
      SELECT mencion_id, grade_year,
             COUNT(*) FILTER (WHERE enrollment_status = 'active') AS active_students,
             COUNT(*) FILTER (WHERE enrollment_status = 'pre_enrolled') AS pre_enrolled_students,
             COUNT(*) FILTER (WHERE enrollment_status = 'withdrawn') AS withdrawn_students,
             COUNT(*) FILTER (WHERE enrollment_status IN ('promoted', 'graduated')) AS promoted_students
        FROM enr_base
       GROUP BY mencion_id, grade_year
    ),
    grade_agg AS (
      SELECT eb.mencion_id, eb.grade_year, ROUND(AVG(mfg.final_numeric)::numeric, 2) AS avg_grade
        FROM enr_base eb
        JOIN public.moment_final_grades mfg ON mfg.enrollment_id = eb.enrollment_id
        JOIN public.curriculum_subjects cs ON cs.id = mfg.curriculum_subject_id
       WHERE (v_momento.id IS NULL OR mfg.momento_id = v_momento.id)
         AND (v_effective_component IS NULL OR cs.curriculum_component = v_effective_component)
         AND (NOT v_tech_only OR cs.curriculum_component IN ('formacion_cientifica_tecnologica', 'practica_vocacional_profesional'))
       GROUP BY eb.mencion_id, eb.grade_year
    ),
    att_agg AS (
      SELECT eb.mencion_id, eb.grade_year,
             CASE WHEN COUNT(ar.id) > 0
                  THEN ROUND((COUNT(ar.id) FILTER (WHERE ar.status IN ('present', 'late', 'justified'))::numeric / COUNT(ar.id)) * 100, 1)
                  ELSE NULL END AS attendance_pct
        FROM enr_base eb
        JOIN public.attendance_records ar ON ar.enrollment_id = eb.enrollment_id
       GROUP BY eb.mencion_id, eb.grade_year
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'mencionId', m.id, 'mencionCode', m.code, 'mencionName', m.name,
          'gradeYear', sc.grade_year, 'totalSections', sc.total_sections,
          'activeStudents', COALESCE(ec.active_students, 0),
          'preEnrolledStudents', COALESCE(ec.pre_enrolled_students, 0),
          'withdrawnStudents', COALESCE(ec.withdrawn_students, 0),
          'promotedStudents', COALESCE(ec.promoted_students, 0),
          'avgGrade', ga.avg_grade,
          'attendancePct', aa.attendance_pct
        )
        ORDER BY m.name ASC, sc.grade_year ASC
      ),
      '[]'::jsonb
    ) INTO v_cdce_matrix
      FROM sec_counts sc
      JOIN public.menciones m ON m.id = sc.mencion_id
      LEFT JOIN enr_counts ec ON ec.mencion_id = sc.mencion_id AND ec.grade_year = sc.grade_year
      LEFT JOIN grade_agg ga ON ga.mencion_id = sc.mencion_id AND ga.grade_year = sc.grade_year
      LEFT JOIN att_agg aa ON aa.mencion_id = sc.mencion_id AND aa.grade_year = sc.grade_year;
  END IF;

  RETURN jsonb_build_object(
    'source', 'neon_oltp',
    'scopedMencionId', v_coord_mencion_id,
    'activeFilters', jsonb_build_object(
      'mencionId', v_effective_mencion_id,
      'curriculumComponent', v_effective_component,
      'gradeYear', v_effective_grade,
      'riskOnly', v_risk_only
    ),
    'schoolYears', v_school_years,
    'menciones', v_menciones,
    'activeSchoolYear', jsonb_build_object(
      'id', v_school_year.id, 'code', v_school_year.code, 'name', v_school_year.name,
      'status', v_school_year.status, 'isCurrent', v_school_year.is_current
    ),
    'activeMomento', CASE
      WHEN v_momento.id IS NOT NULL THEN jsonb_build_object(
        'id', v_momento.id, 'momentNumber', v_momento.moment_number, 'name', v_momento.name,
        'status', v_momento.status, 'startDate', v_momento.start_date, 'endDate', v_momento.end_date,
        'gradeEntryCloseAt', v_momento.grade_entry_close_at
      )
      ELSE NULL
    END,
    'summary', v_summary,
    'teacherSla', v_teacher_sla,
    'secretariatSla', v_secretariat_sla,
    'sectionSaturation', v_section_saturation,
    'filterSubjects', v_filter_subjects,
    'riskAlerts', v_risk_alerts,
    'cdceMatrix', v_cdce_matrix,
    'generatedAt', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_get_analytics_bi_overview(UUID, SMALLINT, UUID, TEXT, SMALLINT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_get_analytics_bi_overview(UUID, SMALLINT, UUID, TEXT, SMALLINT, BOOLEAN) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4. CONTROL DE ESTUDIOS, AUDITORÍA, SUPERVISIÓN Y AULA VIRTUAL (RLS + RPCs)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS pol_grade_audit_logs_select ON public.grade_audit_logs;
CREATE POLICY pol_grade_audit_logs_select ON public.grade_audit_logs FOR SELECT TO authenticated
  USING (
    (SELECT siga_internal.has_any_role(ARRAY['direccion', 'subdirector_academico', 'control_estudios']))
    OR EXISTS (
      SELECT 1 FROM public.enrollments e
       WHERE e.id = grade_audit_logs.enrollment_id
         AND (SELECT siga_internal.is_coord_of_mencion(e.mencion_id))
    )
  );

DROP POLICY IF EXISTS pol_teacher_assignments_select ON public.teacher_assignments;
CREATE POLICY pol_teacher_assignments_select ON public.teacher_assignments FOR SELECT TO authenticated
  USING (
    teacher_user_id = (SELECT siga_internal.current_user_id())
    OR (SELECT siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'control_estudios',
      'coordinador_formacion_cientifica',
      'coordinador_formacion_general',
      'coordinador_pasantias'
    ]))
    OR EXISTS (
      SELECT 1 FROM public.sections s
       WHERE s.id = teacher_assignments.section_id
         AND (SELECT siga_internal.is_coord_of_mencion(s.mencion_id))
    )
    OR (
      (SELECT siga_internal.is_verified_workspace()) AND EXISTS (
        SELECT 1 FROM public.enrollments e
         WHERE e.student_user_id = (SELECT siga_internal.current_user_id())
           AND e.section_id = teacher_assignments.section_id
           AND e.school_year_id = teacher_assignments.school_year_id
           AND e.deleted_at IS NULL
      )
    )
  );

DROP POLICY IF EXISTS pol_section_schedules_select ON public.section_schedules;
CREATE POLICY pol_section_schedules_select ON public.section_schedules FOR SELECT TO authenticated
  USING (
    is_active = true AND (
      (SELECT siga_internal.has_any_role(ARRAY[
        'direccion',
        'subdirector_academico',
        'subdirector_tecnico',
        'control_estudios',
        'orientacion',
        'coordinador_formacion_cientifica',
        'coordinador_formacion_general'
      ]))
      OR (SELECT siga_internal.teaches_assignment(teacher_assignment_id))
      OR EXISTS (
        SELECT 1 FROM public.sections s
         WHERE s.id = section_schedules.section_id
           AND (SELECT siga_internal.is_coord_of_mencion(s.mencion_id))
      )
      OR (
        (SELECT siga_internal.is_verified_workspace())
        AND EXISTS (
          SELECT 1 FROM public.enrollments e
           WHERE e.school_year_id = section_schedules.school_year_id
             AND e.section_id = section_schedules.section_id
             AND e.student_user_id = (SELECT siga_internal.current_user_id())
             AND e.deleted_at IS NULL
        )
      )
    )
  );

DROP POLICY IF EXISTS pol_eval_plans_select ON public.evaluation_plans;
CREATE POLICY pol_eval_plans_select ON public.evaluation_plans FOR SELECT TO authenticated
  USING (
    (SELECT siga_internal.teaches_assignment(teacher_assignment_id))
    OR (SELECT siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'control_estudios',
      'coordinador_formacion_cientifica',
      'coordinador_formacion_general'
    ]))
    OR EXISTS (
      SELECT 1 FROM public.teacher_assignments ta
      JOIN public.sections s ON s.id = ta.section_id
       WHERE ta.id = evaluation_plans.teacher_assignment_id
         AND (SELECT siga_internal.is_coord_of_mencion(s.mencion_id))
    )
    OR (
      status IN ('published', 'locked') AND (SELECT siga_internal.is_verified_workspace()) AND EXISTS (
        SELECT 1 FROM public.teacher_assignments ta
        JOIN public.enrollments e ON e.section_id = ta.section_id AND e.school_year_id = ta.school_year_id
         WHERE ta.id = evaluation_plans.teacher_assignment_id
           AND e.student_user_id = (SELECT siga_internal.current_user_id())
           AND e.deleted_at IS NULL
      )
    )
  );

DROP POLICY IF EXISTS pol_moment_final_grades_select ON public.moment_final_grades;
CREATE POLICY pol_moment_final_grades_select ON public.moment_final_grades FOR SELECT TO authenticated
  USING (
    (SELECT siga_internal.owns_enrollment(enrollment_id))
    OR (SELECT siga_internal.teaches_enrollment(enrollment_id))
    OR (SELECT siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'control_estudios',
      'orientacion',
      'coordinador_formacion_cientifica',
      'coordinador_formacion_general'
    ]))
    OR EXISTS (
      SELECT 1 FROM public.enrollments e
       WHERE e.id = moment_final_grades.enrollment_id
         AND (SELECT siga_internal.is_coord_of_mencion(e.mencion_id))
    )
  );

DROP POLICY IF EXISTS pol_class_diary_select ON public.class_diary_entries;
CREATE POLICY pol_class_diary_select ON public.class_diary_entries FOR SELECT TO authenticated
  USING (
    (SELECT siga_internal.teaches_assignment(teacher_assignment_id))
    OR (SELECT siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'control_estudios',
      'coordinador_formacion_cientifica',
      'coordinador_formacion_general'
    ]))
    OR (derive_to_orientation = true AND (SELECT siga_internal.has_any_role(ARRAY['orientacion'])))
    OR EXISTS (
      SELECT 1 FROM public.teacher_assignments ta
      JOIN public.sections s ON s.id = ta.section_id
       WHERE ta.id = class_diary_entries.teacher_assignment_id
         AND (SELECT siga_internal.is_coord_of_mencion(s.mencion_id))
    )
  );

DROP POLICY IF EXISTS pol_teacher_absences_select ON public.teacher_absences;
CREATE POLICY pol_teacher_absences_select ON public.teacher_absences FOR SELECT TO authenticated
  USING (
    teacher_user_id = (SELECT siga_internal.current_user_id())
    OR (SELECT siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'control_estudios',
      'coordinador_formacion_cientifica',
      'coordinador_formacion_general',
      'coordinador_mencion'
    ]))
  );

DROP POLICY IF EXISTS pol_teacher_absences_update ON public.teacher_absences;
CREATE POLICY pol_teacher_absences_update ON public.teacher_absences FOR UPDATE TO authenticated
  USING (
    (SELECT siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'control_estudios',
      'coordinador_formacion_cientifica',
      'coordinador_formacion_general',
      'coordinador_mencion'
    ]))
  )
  WITH CHECK (
    (SELECT siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'control_estudios',
      'coordinador_formacion_cientifica',
      'coordinador_formacion_general',
      'coordinador_mencion'
    ]))
  );

DROP POLICY IF EXISTS pol_mention_lab_scenarios_select ON public.mention_lab_scenarios;
CREATE POLICY pol_mention_lab_scenarios_select ON public.mention_lab_scenarios FOR SELECT TO authenticated
  USING (
    (SELECT siga_internal.is_verified_workspace())
    AND (
      (SELECT siga_internal.has_any_role(ARRAY[
        'direccion',
        'subdirector_academico',
        'subdirector_tecnico',
        'control_estudios',
        'coordinador_formacion_cientifica',
        'docente',
        'coordinador_mencion'
      ]))
      OR EXISTS (
        SELECT 1 FROM public.enrollments e
         WHERE e.student_user_id = (SELECT siga_internal.current_user_id())
           AND e.mencion_id = mention_lab_scenarios.mencion_id
           AND e.deleted_at IS NULL
      )
    )
  );

DROP POLICY IF EXISTS pol_mention_lab_scenarios_insert ON public.mention_lab_scenarios;
CREATE POLICY pol_mention_lab_scenarios_insert ON public.mention_lab_scenarios FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'control_estudios',
      'coordinador_formacion_cientifica',
      'docente'
    ]))
    OR (SELECT siga_internal.is_coord_of_mencion(mencion_id))
  );

DROP POLICY IF EXISTS pol_mention_lab_scenarios_update ON public.mention_lab_scenarios;
CREATE POLICY pol_mention_lab_scenarios_update ON public.mention_lab_scenarios FOR UPDATE TO authenticated
  USING (
    (SELECT siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'control_estudios',
      'coordinador_formacion_cientifica',
      'docente'
    ]))
    OR (SELECT siga_internal.is_coord_of_mencion(mencion_id))
  )
  WITH CHECK (
    (SELECT siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'control_estudios',
      'coordinador_formacion_cientifica',
      'docente'
    ]))
    OR (SELECT siga_internal.is_coord_of_mencion(mencion_id))
  );

DROP POLICY IF EXISTS pol_mention_lab_scenarios_delete ON public.mention_lab_scenarios;
CREATE POLICY pol_mention_lab_scenarios_delete ON public.mention_lab_scenarios FOR DELETE TO authenticated
  USING (
    (SELECT siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'control_estudios',
      'coordinador_formacion_cientifica',
      'docente'
    ]))
    OR (SELECT siga_internal.is_coord_of_mencion(mencion_id))
  );

DROP POLICY IF EXISTS pol_virtual_courses_select ON public.virtual_courses;
CREATE POLICY pol_virtual_courses_select ON public.virtual_courses FOR SELECT TO authenticated
  USING (
    (SELECT siga_internal.teaches_assignment(teacher_assignment_id))
    OR (SELECT siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'control_estudios',
      'coordinador_formacion_cientifica',
      'coordinador_formacion_general'
    ]))
    OR EXISTS (
      SELECT 1 FROM public.teacher_assignments ta
      JOIN public.sections s ON s.id = ta.section_id
       WHERE ta.id = virtual_courses.teacher_assignment_id
         AND (SELECT siga_internal.is_coord_of_mencion(s.mencion_id))
    )
    OR (
      is_published = true AND (SELECT siga_internal.is_verified_workspace()) AND EXISTS (
        SELECT 1 FROM public.teacher_assignments ta
        JOIN public.enrollments e ON e.section_id = ta.section_id AND e.school_year_id = ta.school_year_id
         WHERE ta.id = virtual_courses.teacher_assignment_id
           AND e.student_user_id = (SELECT siga_internal.current_user_id())
           AND e.deleted_at IS NULL
      )
    )
  );

-- Habilitar subdirector_academico en gestión de momentos y notas MPPE
CREATE OR REPLACE FUNCTION public.siga_gestionar_momento_estado(
  p_momento_id UUID,
  p_new_status TEXT,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_prev_status TEXT;
  v_audit_action TEXT;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'subdirector_academico', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Control de Estudios, Subdirección Académica o Dirección' USING ERRCODE = '42501';
  END IF;

  IF p_new_status NOT IN ('scheduled', 'open', 'locked', 'closed') THEN
    RAISE EXCEPTION 'Estado de momento inválido' USING ERRCODE = '22023';
  END IF;

  SELECT status INTO v_prev_status
    FROM public.momentos
   WHERE id = p_momento_id
   FOR UPDATE;

  IF v_prev_status IS NULL THEN
    RAISE EXCEPTION 'Momento pedagógico no encontrado' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.momentos
     SET status = p_new_status,
         grade_entry_open_at = CASE WHEN p_new_status = 'open' AND grade_entry_open_at IS NULL THEN now() ELSE grade_entry_open_at END,
         grade_entry_close_at = CASE WHEN p_new_status IN ('locked', 'closed') THEN now() ELSE grade_entry_close_at END
   WHERE id = p_momento_id;

  v_audit_action := CASE
    WHEN p_new_status = 'open' AND v_prev_status IN ('locked', 'closed') THEN 'reopen_moment'
    WHEN p_new_status IN ('locked', 'closed') THEN 'lock_moment'
    ELSE 'update'
  END;

  INSERT INTO public.grade_audit_logs (
    target_table, target_record_id, actor_user_id, action, previous_value, new_value, reason
  ) VALUES (
    'momentos',
    p_momento_id,
    v_actor_id,
    v_audit_action,
    jsonb_build_object('status', v_prev_status),
    jsonb_build_object('status', p_new_status),
    COALESCE(NULLIF(trim(p_reason), ''), 'Cambio de estado de momento desde supervisión académica')
  );

  RETURN jsonb_build_object('ok', true, 'momentoId', p_momento_id, 'status', p_new_status);
END;
$$;

REVOKE ALL ON FUNCTION public.siga_gestionar_momento_estado(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_gestionar_momento_estado(UUID, TEXT, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_registrar_nota_control_estudios(
  p_enrollment_id UUID,
  p_curriculum_subject_id UUID,
  p_momento_id UUID,
  p_final_numeric SMALLINT DEFAULT NULL,
  p_final_literal TEXT DEFAULT NULL,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_scale TEXT;
  v_existing RECORD;
  v_record_id UUID;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'subdirector_academico', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Control de Estudios, Subdirección Académica o Dirección' USING ERRCODE = '42501';
  END IF;

  SELECT s.grading_scale INTO v_scale
    FROM public.curriculum_subjects cs
    JOIN public.subjects s ON s.id = cs.subject_id
   WHERE cs.id = p_curriculum_subject_id;

  IF v_scale IS NULL THEN
    RAISE EXCEPTION 'Asignatura curricular no encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_scale = 'NUMERIC_1_20' THEN
    IF p_final_numeric IS NULL OR p_final_numeric < 1 OR p_final_numeric > 20 THEN
      RAISE EXCEPTION 'La calificación numérica debe estar entre 1 y 20' USING ERRCODE = '22023';
    END IF;
  ELSE
    IF p_final_literal IS NULL OR p_final_literal NOT IN ('A', 'B', 'C', 'D', 'E') THEN
      RAISE EXCEPTION 'La calificación literal debe ser A, B, C, D o E' USING ERRCODE = '22023';
    END IF;
  END IF;

  SELECT id, final_numeric, final_literal
    INTO v_existing
    FROM public.moment_final_grades
   WHERE enrollment_id = p_enrollment_id
     AND curriculum_subject_id = p_curriculum_subject_id
     AND momento_id = p_momento_id;

  IF v_existing.id IS NULL THEN
    INSERT INTO public.moment_final_grades (
      enrollment_id, curriculum_subject_id, momento_id, final_numeric, final_literal, approved_by
    ) VALUES (
      p_enrollment_id,
      p_curriculum_subject_id,
      p_momento_id,
      CASE WHEN v_scale = 'NUMERIC_1_20' THEN p_final_numeric ELSE NULL END,
      CASE WHEN v_scale = 'LITERAL_A_E' THEN p_final_literal ELSE NULL END,
      v_actor_id
    )
    RETURNING id INTO v_record_id;
  ELSE
    v_record_id := v_existing.id;
    UPDATE public.moment_final_grades
       SET final_numeric = CASE WHEN v_scale = 'NUMERIC_1_20' THEN p_final_numeric ELSE NULL END,
           final_literal = CASE WHEN v_scale = 'LITERAL_A_E' THEN p_final_literal ELSE NULL END,
           approved_by = v_actor_id,
           updated_at = now()
     WHERE id = v_record_id;
  END IF;

  INSERT INTO public.grade_audit_logs (
    target_table, target_record_id, enrollment_id, actor_user_id, action, previous_value, new_value, reason
  ) VALUES (
    'moment_final_grades',
    v_record_id,
    p_enrollment_id,
    v_actor_id,
    CASE WHEN v_existing.id IS NULL THEN 'insert' ELSE 'update' END,
    CASE
      WHEN v_existing.id IS NULL THEN NULL
      ELSE jsonb_build_object('final_numeric', v_existing.final_numeric, 'final_literal', v_existing.final_literal)
    END,
    jsonb_build_object('final_numeric', p_final_numeric, 'final_literal', p_final_literal),
    COALESCE(NULLIF(trim(p_reason), ''), 'Consolidación normativa desde supervisión académica')
  );

  RETURN jsonb_build_object('ok', true, 'gradeId', v_record_id);
END;
$$;

REVOKE ALL ON FUNCTION public.siga_registrar_nota_control_estudios(UUID, UUID, UUID, SMALLINT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_registrar_nota_control_estudios(UUID, UUID, UUID, SMALLINT, TEXT, TEXT) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 5. DERIVACIONES A ORIENTACIÓN (ESCRITURA AMPLIA, LECTURA SOLO K12)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.siga_derivar_estudiante_orientacion(
  p_student_user_id UUID,
  p_risk_level TEXT,
  p_reason TEXT,
  p_source TEXT DEFAULT 'analytics_risk'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_clean_reason TEXT := trim(COALESCE(p_reason, ''));
  v_clean_source TEXT := COALESCE(NULLIF(trim(COALESCE(p_source, '')), ''), 'analytics_risk');
  v_clean_risk TEXT := COALESCE(NULLIF(trim(COALESCE(p_risk_level, '')), ''), 'medium');
  v_sy_id UUID;
  v_enr RECORD;
  v_existing_id UUID;
  v_ref_id UUID;
  v_student_name TEXT;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida'
      USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY[
    'direccion',
    'subdirector_academico',
    'subdirector_tecnico',
    'control_estudios',
    'coordinador_formacion_cientifica',
    'coordinador_formacion_general',
    'coordinador_mencion',
    'orientacion'
  ]) THEN
    RAISE EXCEPTION 'Acceso denegado: rol sin autorización para derivar casos a Orientación'
      USING ERRCODE = '42501';
  END IF;

  IF p_student_user_id IS NULL THEN
    RAISE EXCEPTION 'Estudiante inválido' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_clean_reason) < 8 OR char_length(v_clean_reason) > 600 THEN
    RAISE EXCEPTION 'El motivo de la derivación debe tener entre 8 y 600 caracteres'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_source NOT IN ('analytics_risk', 'coordination', 'administration') THEN
    RAISE EXCEPTION 'Origen de derivación inválido' USING ERRCODE = '22023';
  END IF;

  IF v_clean_risk NOT IN ('low', 'medium', 'high') THEN
    RAISE EXCEPTION 'Nivel de riesgo inválido' USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_sy_id
    FROM public.school_years
   ORDER BY is_current DESC, start_date DESC
   LIMIT 1;

  IF v_sy_id IS NULL THEN
    RAISE EXCEPTION 'No existe un año escolar activo' USING ERRCODE = '22023';
  END IF;

  SELECT e.id, e.mencion_id
    INTO v_enr
    FROM public.enrollments e
   WHERE e.student_user_id = p_student_user_id
     AND e.school_year_id = v_sy_id
     AND e.deleted_at IS NULL
   ORDER BY e.created_at DESC
   LIMIT 1;

  SELECT id INTO v_existing_id
    FROM public.orientation_referrals
   WHERE student_user_id = p_student_user_id
     AND school_year_id = v_sy_id
     AND status = 'pending'
     AND created_at >= now() - interval '7 days'
   LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'referralId', v_existing_id, 'alreadyPending', true);
  END IF;

  SELECT trim(first_name || ' ' || last_name)
    INTO v_student_name
    FROM public.users
   WHERE id = p_student_user_id
     AND deleted_at IS NULL;

  IF v_student_name IS NULL THEN
    RAISE EXCEPTION 'Estudiante no encontrado' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.orientation_referrals (
    school_year_id, student_user_id, enrollment_id, referred_by, source, risk_level, reason, status
  ) VALUES (
    v_sy_id, p_student_user_id, v_enr.id, v_actor_id, v_clean_source, v_clean_risk, v_clean_reason, 'pending'
  )
  RETURNING id INTO v_ref_id;

  INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
  SELECT DISTINCT u.id,
         'early_risk',
         'Nueva derivación a Orientación',
         format('Se derivó a %s por alerta temprana (%s). Revisa la bandeja de derivaciones.', v_student_name, v_clean_risk),
         '/control-estudios/orientacion'
    FROM public.users u
    JOIN public.user_roles ur ON ur.user_id = u.id AND ur.is_active = true
    JOIN public.roles r ON r.id = ur.role_id AND r.code = 'orientacion'
   WHERE u.deleted_at IS NULL
     AND u.is_active = true
     AND u.id <> v_actor_id;

  RETURN jsonb_build_object('ok', true, 'referralId', v_ref_id, 'alreadyPending', false);
END;
$$;

REVOKE ALL ON FUNCTION public.siga_derivar_estudiante_orientacion(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_derivar_estudiante_orientacion(UUID, TEXT, TEXT, TEXT) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 6. PASANTÍAS 6.º AÑO (ESCRITURA SUBDIR. TÉCNICO / LECTURA SUPERVISORES)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS pol_internship_companies_insert ON public.internship_companies;
CREATE POLICY pol_internship_companies_insert ON public.internship_companies FOR INSERT TO authenticated
  WITH CHECK ((SELECT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion'])));

DROP POLICY IF EXISTS pol_internship_companies_update ON public.internship_companies;
CREATE POLICY pol_internship_companies_update ON public.internship_companies FOR UPDATE TO authenticated
  USING ((SELECT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion'])))
  WITH CHECK ((SELECT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion'])));

DROP POLICY IF EXISTS pol_internship_companies_delete ON public.internship_companies;
CREATE POLICY pol_internship_companies_delete ON public.internship_companies FOR DELETE TO authenticated
  USING ((SELECT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion'])));

DROP POLICY IF EXISTS pol_internship_placements_select ON public.internship_placements;
CREATE POLICY pol_internship_placements_select ON public.internship_placements FOR SELECT TO authenticated
  USING (
    (SELECT siga_internal.owns_enrollment(enrollment_id))
    OR academic_tutor_user_id = (SELECT siga_internal.current_user_id())
    OR (SELECT siga_internal.has_any_role(ARRAY[
      'coordinador_pasantias',
      'subdirector_tecnico',
      'subdirector_academico',
      'direccion',
      'control_estudios',
      'coordinador_formacion_cientifica'
    ]))
    OR EXISTS (
      SELECT 1 FROM public.enrollments e
       WHERE e.id = internship_placements.enrollment_id
         AND (SELECT siga_internal.is_coord_of_mencion(e.mencion_id))
    )
  );

DROP POLICY IF EXISTS pol_internship_placements_insert ON public.internship_placements;
CREATE POLICY pol_internship_placements_insert ON public.internship_placements FOR INSERT TO authenticated
  WITH CHECK ((SELECT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion'])));

DROP POLICY IF EXISTS pol_internship_placements_update ON public.internship_placements;
CREATE POLICY pol_internship_placements_update ON public.internship_placements FOR UPDATE TO authenticated
  USING ((SELECT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion'])))
  WITH CHECK ((SELECT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion'])));

DROP POLICY IF EXISTS pol_internship_placements_delete ON public.internship_placements;
CREATE POLICY pol_internship_placements_delete ON public.internship_placements FOR DELETE TO authenticated
  USING ((SELECT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion'])));

DROP POLICY IF EXISTS pol_internship_logs_select ON public.internship_weekly_logs;
CREATE POLICY pol_internship_logs_select ON public.internship_weekly_logs FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.internship_placements ip
      JOIN public.enrollments e ON e.id = ip.enrollment_id
       WHERE ip.id = internship_weekly_logs.placement_id
         AND (
           (SELECT siga_internal.owns_enrollment(ip.enrollment_id))
           OR ip.academic_tutor_user_id = (SELECT siga_internal.current_user_id())
           OR (SELECT siga_internal.has_any_role(ARRAY[
             'coordinador_pasantias',
             'subdirector_tecnico',
             'subdirector_academico',
             'direccion',
             'control_estudios',
             'coordinador_formacion_cientifica'
           ]))
           OR (SELECT siga_internal.is_coord_of_mencion(e.mencion_id))
         )
    )
  );

DROP POLICY IF EXISTS pol_internship_logs_update ON public.internship_weekly_logs;
CREATE POLICY pol_internship_logs_update ON public.internship_weekly_logs FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.internship_placements ip
       WHERE ip.id = internship_weekly_logs.placement_id
         AND (
           ip.academic_tutor_user_id = (SELECT siga_internal.current_user_id())
           OR (SELECT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion']))
         )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.internship_placements ip
       WHERE ip.id = internship_weekly_logs.placement_id
         AND (
           ip.academic_tutor_user_id = (SELECT siga_internal.current_user_id())
           OR (SELECT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion']))
         )
    )
  );

DROP POLICY IF EXISTS pol_internship_reports_all ON public.internship_reports;
CREATE POLICY pol_internship_reports_all ON public.internship_reports FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.internship_placements ip
       WHERE ip.id = internship_reports.placement_id
         AND (
           (SELECT siga_internal.owns_enrollment(ip.enrollment_id))
           OR ip.academic_tutor_user_id = (SELECT siga_internal.current_user_id())
           OR (SELECT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion']))
         )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.internship_placements ip
       WHERE ip.id = internship_reports.placement_id
         AND (
           (SELECT siga_internal.owns_enrollment(ip.enrollment_id))
           OR ip.academic_tutor_user_id = (SELECT siga_internal.current_user_id())
           OR (SELECT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion']))
         )
    )
  );

DROP POLICY IF EXISTS pol_internship_reports_read_supervisors ON public.internship_reports;
CREATE POLICY pol_internship_reports_read_supervisors ON public.internship_reports FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.internship_placements ip
      JOIN public.enrollments e ON e.id = ip.enrollment_id
       WHERE ip.id = internship_reports.placement_id
         AND (
           (SELECT siga_internal.has_any_role(ARRAY['subdirector_academico', 'control_estudios', 'coordinador_formacion_cientifica']))
           OR (SELECT siga_internal.is_coord_of_mencion(e.mencion_id))
         )
    )
  );

DROP POLICY IF EXISTS pol_internship_magic_links_admin ON public.internship_magic_links;
CREATE POLICY pol_internship_magic_links_admin ON public.internship_magic_links FOR ALL TO authenticated
  USING ((SELECT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion'])))
  WITH CHECK ((SELECT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion'])));

DROP POLICY IF EXISTS pol_internship_evaluations_select ON public.internship_evaluations;
CREATE POLICY pol_internship_evaluations_select ON public.internship_evaluations FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.internship_placements ip
      JOIN public.enrollments e ON e.id = ip.enrollment_id
       WHERE ip.id = internship_evaluations.placement_id
         AND (
           (SELECT siga_internal.owns_enrollment(ip.enrollment_id))
           OR ip.academic_tutor_user_id = (SELECT siga_internal.current_user_id())
           OR (SELECT siga_internal.has_any_role(ARRAY[
             'coordinador_pasantias',
             'subdirector_tecnico',
             'subdirector_academico',
             'direccion',
             'control_estudios',
             'coordinador_formacion_cientifica'
           ]))
           OR (SELECT siga_internal.is_coord_of_mencion(e.mencion_id))
         )
    )
  );

DROP POLICY IF EXISTS pol_internship_evaluations_write ON public.internship_evaluations;
CREATE POLICY pol_internship_evaluations_write ON public.internship_evaluations FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.internship_placements ip
       WHERE ip.id = internship_evaluations.placement_id
         AND (
           ip.academic_tutor_user_id = (SELECT siga_internal.current_user_id())
           OR (SELECT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion']))
         )
    )
  );

CREATE OR REPLACE FUNCTION public.siga_aprobar_propuesta_pasantia(
  p_proposal_id UUID,
  p_decision TEXT,
  p_academic_tutor_user_id UUID DEFAULT NULL,
  p_admin_feedback TEXT DEFAULT NULL,
  p_ai_match_score NUMERIC DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_prop RECORD;
  v_company_id UUID;
  v_placement_id UUID;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Coordinación de Pasantías, Subdirección Técnica o Dirección' USING ERRCODE = '42501';
  END IF;

  IF p_decision NOT IN ('approved', 'changes_requested', 'rejected') THEN
    RAISE EXCEPTION 'Decisión inválida' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_prop
    FROM public.internship_company_proposals
   WHERE id = p_proposal_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Propuesta de pasantía no encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF p_decision <> 'approved' THEN
    UPDATE public.internship_company_proposals
       SET status = p_decision,
           admin_feedback = NULLIF(trim(coalesce(p_admin_feedback, '')), ''),
           reviewed_by = v_actor_id,
           reviewed_at = now(),
           updated_at = now()
     WHERE id = p_proposal_id;

    INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
    VALUES (
      v_prop.student_user_id,
      'pasantias',
      CASE WHEN p_decision = 'changes_requested' THEN 'Ajustes solicitados en tu propuesta de pasantía' ELSE 'Propuesta de pasantía no aprobada' END,
      COALESCE(NULLIF(trim(coalesce(p_admin_feedback, '')), ''), 'Revisa los comentarios de Coordinación de Pasantías.'),
      '/pasantias'
    );

    RETURN jsonb_build_object('ok', true, 'status', p_decision);
  END IF;

  IF p_academic_tutor_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes asignar un tutor académico para aprobar la pasantía' USING ERRCODE = '22023';
  END IF;

  v_company_id := v_prop.existing_company_id;
  IF v_company_id IS NULL THEN
    SELECT id INTO v_company_id
      FROM public.internship_companies
     WHERE rif = v_prop.company_rif
     LIMIT 1;
  END IF;

  IF v_company_id IS NULL THEN
    INSERT INTO public.internship_companies (
      rif, business_name, sector, parish_zone, address,
      contact_name, contact_email, contact_phone, available_slots, is_active
    ) VALUES (
      v_prop.company_rif, v_prop.company_business_name, v_prop.company_sector,
      v_prop.company_parish_zone, v_prop.company_address, v_prop.company_contact_name,
      v_prop.company_contact_email, v_prop.company_contact_phone, 1, true
    )
    RETURNING id INTO v_company_id;
  END IF;

  INSERT INTO public.internship_placements (
    enrollment_id, company_id, academic_tutor_user_id,
    company_tutor_name, company_tutor_email, ai_match_score,
    start_date, end_date, status
  ) VALUES (
    v_prop.enrollment_id, v_company_id, p_academic_tutor_user_id,
    v_prop.company_tutor_name, v_prop.company_tutor_email, p_ai_match_score,
    v_prop.proposed_start_date, v_prop.proposed_end_date, 'active'
  )
  ON CONFLICT (enrollment_id)
  DO UPDATE SET
    company_id = EXCLUDED.company_id,
    academic_tutor_user_id = EXCLUDED.academic_tutor_user_id,
    company_tutor_name = EXCLUDED.company_tutor_name,
    company_tutor_email = EXCLUDED.company_tutor_email,
    ai_match_score = COALESCE(EXCLUDED.ai_match_score, public.internship_placements.ai_match_score),
    start_date = EXCLUDED.start_date,
    end_date = EXCLUDED.end_date,
    status = 'active',
    updated_at = now()
  RETURNING id INTO v_placement_id;

  UPDATE public.internship_company_proposals
     SET status = 'approved',
         existing_company_id = v_company_id,
         admin_feedback = NULLIF(trim(coalesce(p_admin_feedback, '')), ''),
         reviewed_by = v_actor_id,
         reviewed_at = now(),
         updated_at = now()
   WHERE id = p_proposal_id;

  INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
  VALUES (
    v_prop.student_user_id,
    'pasantias',
    '¡Pasantía formalizada y aprobada!',
    'Tu ubicación en ' || v_prop.company_business_name || ' fue aprobada. Ya puedes registrar tus bitácoras semanales.',
    '/pasantias'
  );

  RETURN jsonb_build_object('ok', true, 'status', 'approved', 'placementId', v_placement_id);
END;
$$;

REVOKE ALL ON FUNCTION public.siga_aprobar_propuesta_pasantia(UUID, TEXT, UUID, TEXT, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_aprobar_propuesta_pasantia(UUID, TEXT, UUID, TEXT, NUMERIC) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_emitir_documento_pasantia(
  p_placement_id UUID,
  p_document_type TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_info RECORD;
  v_code TEXT;
  v_hash TEXT;
  v_payload JSONB;
  v_doc_id UUID;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Coordinación de Pasantías, Subdirección Técnica o Dirección' USING ERRCODE = '42501';
  END IF;

  IF p_document_type NOT IN ('carta_postulacion_pasantia', 'carta_aceptacion_pasantia') THEN
    RAISE EXCEPTION 'Tipo de carta inválido' USING ERRCODE = '22023';
  END IF;

  SELECT ip.id, ip.start_date, ip.end_date, ip.company_tutor_name,
         ic.business_name, ic.rif,
         e.student_user_id, u.first_name, u.last_name, u.cedula,
         m.name AS mencion_name, sy.name AS school_year_name
    INTO v_info
    FROM public.internship_placements ip
    JOIN public.internship_companies ic ON ic.id = ip.company_id
    JOIN public.enrollments e ON e.id = ip.enrollment_id
    JOIN public.users u ON u.id = e.student_user_id
    JOIN public.menciones m ON m.id = e.mencion_id
    JOIN public.school_years sy ON sy.id = e.school_year_id
   WHERE ip.id = p_placement_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ubicación de pasantía no encontrada' USING ERRCODE = 'P0002';
  END IF;

  v_code := 'SIGA-PAS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  v_payload := jsonb_build_object(
    'placement_id', v_info.id,
    'student_name', v_info.first_name || ' ' || v_info.last_name,
    'cedula', v_info.cedula,
    'mencion', v_info.mencion_name,
    'school_year', v_info.school_year_name,
    'company_name', v_info.business_name,
    'company_rif', v_info.rif,
    'company_tutor', v_info.company_tutor_name,
    'start_date', v_info.start_date,
    'end_date', v_info.end_date
  );

  v_hash := encode(
    extensions.digest(convert_to(v_code || '|' || v_payload::text || '|' || now()::text, 'UTF8'), 'sha256'),
    'hex'
  );

  INSERT INTO public.official_documents (
    verification_code, document_hash, document_type,
    student_user_id, issued_by, payload_snapshot, status
  ) VALUES (
    v_code, v_hash, p_document_type,
    v_info.student_user_id, v_actor_id, v_payload, 'valid'
  )
  RETURNING id INTO v_doc_id;

  RETURN jsonb_build_object(
    'ok', true,
    'documentId', v_doc_id,
    'verificationCode', v_code
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_emitir_documento_pasantia(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_emitir_documento_pasantia(UUID, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_emitir_cartas_pasantia_lote(
  p_placement_ids UUID[],
  p_document_type TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_pid UUID;
  v_info RECORD;
  v_existing RECORD;
  v_code TEXT;
  v_hash TEXT;
  v_payload JSONB;
  v_doc_id UUID;
  v_docs JSONB := '[]'::jsonb;
  v_new_count INTEGER := 0;
  v_reused_count INTEGER := 0;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida'
      USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'subdirector_tecnico', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Coordinación de Pasantías, Subdirección Técnica o Dirección'
      USING ERRCODE = '42501';
  END IF;

  IF p_document_type NOT IN ('carta_postulacion_pasantia', 'carta_aceptacion_pasantia') THEN
    RAISE EXCEPTION 'Tipo de documento inválido' USING ERRCODE = '22023';
  END IF;

  IF p_placement_ids IS NULL OR array_length(p_placement_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'Debes seleccionar al menos un pasante' USING ERRCODE = '22023';
  END IF;

  IF array_length(p_placement_ids, 1) > 60 THEN
    RAISE EXCEPTION 'El máximo por lote es de 60 cartas' USING ERRCODE = '22023';
  END IF;

  FOREACH v_pid IN ARRAY p_placement_ids LOOP
    SELECT ip.id, ip.start_date, ip.end_date, ip.company_tutor_name,
           ic.business_name, ic.rif,
           e.student_user_id, u.first_name, u.last_name, u.cedula,
           m.name AS mencion_name, sy.name AS school_year_name
      INTO v_info
      FROM public.internship_placements ip
      JOIN public.internship_companies ic ON ic.id = ip.company_id
      JOIN public.enrollments e ON e.id = ip.enrollment_id
      JOIN public.users u ON u.id = e.student_user_id
      JOIN public.menciones m ON m.id = e.mencion_id
      JOIN public.school_years sy ON sy.id = e.school_year_id
     WHERE ip.id = v_pid
     LIMIT 1;

    IF NOT FOUND THEN
      CONTINUE;
    END IF;

    SELECT od.id, od.verification_code
      INTO v_existing
      FROM public.official_documents od
     WHERE od.student_user_id = v_info.student_user_id
       AND od.document_type = p_document_type
       AND od.status = 'valid'
       AND (od.payload_snapshot ->> 'placement_id') = v_info.id::text
     ORDER BY od.issued_at DESC
     LIMIT 1;

    IF FOUND THEN
      v_doc_id := v_existing.id;
      v_code := v_existing.verification_code;
      v_reused_count := v_reused_count + 1;
    ELSE
      v_code := 'SIGA-PAS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
      v_payload := jsonb_build_object(
        'placement_id', v_info.id,
        'student_name', v_info.first_name || ' ' || v_info.last_name,
        'cedula', v_info.cedula,
        'mencion', v_info.mencion_name,
        'school_year', v_info.school_year_name,
        'company_name', v_info.business_name,
        'company_rif', v_info.rif,
        'company_tutor', v_info.company_tutor_name,
        'start_date', v_info.start_date,
        'end_date', v_info.end_date
      );

      v_hash := encode(
        extensions.digest(convert_to(v_code || '|' || v_payload::text || '|' || now()::text, 'UTF8'), 'sha256'),
        'hex'
      );

      INSERT INTO public.official_documents (
        verification_code, document_hash, document_type,
        student_user_id, issued_by, payload_snapshot, status
      ) VALUES (
        v_code, v_hash, p_document_type,
        v_info.student_user_id, v_actor_id, v_payload, 'valid'
      )
      RETURNING id INTO v_doc_id;

      INSERT INTO public.notifications (
        recipient_user_id, category, title, body, action_url
      ) VALUES (
        v_info.student_user_id,
        'pasantias',
        CASE WHEN p_document_type = 'carta_postulacion_pasantia'
          THEN 'Carta de postulación de pasantías emitida'
          ELSE 'Carta de aceptación de pasantías emitida'
        END,
        format('Tu documento oficial para %s (%s) ya está disponible con código QR verificable.', v_info.business_name, v_code),
        '/pasantias'
      );

      v_new_count := v_new_count + 1;
    END IF;

    v_docs := v_docs || jsonb_build_array(
      jsonb_build_object(
        'placementId', v_info.id,
        'documentId', v_doc_id,
        'verificationCode', v_code,
        'studentName', v_info.first_name || ' ' || v_info.last_name,
        'companyName', v_info.business_name
      )
    );
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'newCount', v_new_count,
    'reusedCount', v_reused_count,
    'documents', v_docs
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_emitir_cartas_pasantia_lote(UUID[], TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_emitir_cartas_pasantia_lote(UUID[], TEXT) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 7. PROYECTOS PEST (SUBDIRECCIONES, FORMACIÓN CIENTÍFICA Y LECTURA LOGÍSTICA)
-- ----------------------------------------------------------------------------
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
           OR (SELECT siga_internal.has_any_role(ARRAY[
             'direccion',
             'subdirector_academico',
             'subdirector_tecnico',
             'coordinador_formacion_cientifica',
             'control_estudios',
             'coordinador_pasantias',
             'coordinador_cultura'
           ]))
         )
    );
$$;

REVOKE ALL ON FUNCTION siga_internal.can_view_pest_project(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION siga_internal.can_view_pest_project(UUID) TO authenticated, service_role;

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
    OR siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'coordinador_formacion_cientifica'
    ]);

  IF NOT v_is_tutor AND NOT v_is_coord THEN
    RAISE EXCEPTION 'Solo el docente tutor o Coordinación autorizada pueden emitir retroalimentación oficial.' USING ERRCODE = '42501';
  END IF;

  v_entry_kind := CASE WHEN v_is_tutor AND NOT v_is_coord THEN 'tutor_feedback' ELSE 'coord_review' END;

  INSERT INTO public.socioproductive_project_logs (
    project_id, entry_kind, phase, title, summary, feedback_verdict, author_user_id
  )
  VALUES (
    p_project_id, v_entry_kind, p_phase, trim(p_title), trim(p_summary), p_verdict, v_actor_id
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

REVOKE ALL ON FUNCTION public.siga_pest_emitir_retroalimentacion(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_emitir_retroalimentacion(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated, service_role;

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
    OR siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'coordinador_formacion_cientifica'
    ])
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
      project_id, entry_kind, phase, title, summary, feedback_verdict, author_user_id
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

REVOKE ALL ON FUNCTION public.siga_pest_evaluar_rubrica(UUID, JSONB, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_evaluar_rubrica(UUID, JSONB, BOOLEAN, TEXT) TO authenticated, service_role;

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
    OR siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'coordinador_formacion_cientifica'
    ])
  ) THEN
    RAISE EXCEPTION 'No cuentas con permisos de coordinación para gestionar la Feria y tutores PEST.' USING ERRCODE = '42501';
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
      'Nuevo proyecto PEST asignado como tutor',
      'Fuiste designado tutor académico de "' || v_project.title || '".',
      '/docente/proyectos'
    );
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.siga_pest_gestionar_coordinacion(UUID, TEXT, TEXT, TEXT, UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_gestionar_coordinacion(UUID, TEXT, TEXT, TEXT, UUID, BOOLEAN) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_pest_revisar_informe(
  p_report_id UUID,
  p_review_status TEXT,
  p_tutor_feedback TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_row RECORD;
  v_can_review BOOLEAN := false;
  v_feedback_clean TEXT;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Se requiere una cuenta institucional verificada.' USING ERRCODE = '42501';
  END IF;

  IF p_review_status NOT IN ('approved', 'changes_requested') THEN
    RAISE EXCEPTION 'El veredicto de revisión debe ser aprobado o con ajustes.' USING ERRCODE = '22023';
  END IF;

  SELECT r.id,
         r.project_id,
         r.document_kind,
         r.version_number,
         sp.mencion_id,
         sp.title AS project_title
    INTO v_row
    FROM public.socioproductive_project_reports r
    JOIN public.socioproductive_projects sp ON sp.id = r.project_id
   WHERE r.id = p_report_id
     AND r.deleted_at IS NULL
     AND sp.deleted_at IS NULL
   LIMIT 1;

  IF v_row IS NULL THEN
    RAISE EXCEPTION 'No se encontró la versión de informe solicitada.' USING ERRCODE = 'P0002';
  END IF;

  v_can_review := siga_internal.is_pest_tutor(v_row.project_id)
    OR siga_internal.is_coord_of_mencion(v_row.mencion_id)
    OR siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'coordinador_formacion_cientifica'
    ]);

  IF NOT v_can_review THEN
    RAISE EXCEPTION 'Solo el docente tutor o Coordinación autorizada pueden revisar informes PDF.' USING ERRCODE = '42501';
  END IF;

  v_feedback_clean := NULLIF(left(trim(COALESCE(p_tutor_feedback, '')), 1500), '');

  UPDATE public.socioproductive_project_reports
     SET review_status = p_review_status,
         tutor_feedback = v_feedback_clean,
         reviewed_by = v_actor_id,
         reviewed_at = now(),
         updated_at = now()
   WHERE id = p_report_id;

  INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
  SELECT pm.student_user_id,
         'lms_task',
         CASE
           WHEN p_review_status = 'approved' THEN
             CASE
               WHEN v_row.document_kind = 'anteproyecto' THEN 'Anteproyecto PEST aprobado'
               ELSE 'Informe Final PEST aprobado'
             END
           ELSE
             CASE
               WHEN v_row.document_kind = 'anteproyecto' THEN 'Ajustes solicitados en Anteproyecto'
               ELSE 'Ajustes solicitados en Informe Final'
             END
         END,
         COALESCE(
           left(v_feedback_clean, 150),
           'Tu docente tutor registró una revisión en la versión ' || v_row.version_number || ' de "' || left(v_row.project_title, 70) || '".'
         ),
         '/estudiante/proyectos'
    FROM public.socioproductive_project_members pm
   WHERE pm.project_id = v_row.project_id;

  RETURN jsonb_build_object(
    'ok', true,
    'report_id', p_report_id,
    'review_status', p_review_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_pest_revisar_informe(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_pest_revisar_informe(UUID, TEXT, TEXT) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 8. CARTELERA EDITORIAL (HABILITAR LOS 10 ROLES ADMINISTRATIVOS)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION siga_internal.can_manage_school_announcement(
  p_created_by UUID,
  p_target_mencion_id UUID,
  p_target_grade_year SMALLINT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
BEGIN
  IF v_actor_id IS NULL THEN
    RETURN false;
  END IF;

  IF siga_internal.has_any_role(ARRAY['direccion']) THEN
    RETURN true;
  END IF;

  IF p_created_by IS DISTINCT FROM v_actor_id THEN
    RETURN false;
  END IF;

  IF siga_internal.has_any_role(ARRAY[
    'subdirector_academico',
    'subdirector_tecnico',
    'control_estudios',
    'orientacion',
    'coordinador_formacion_cientifica',
    'coordinador_formacion_general',
    'coordinador_cultura'
  ]) THEN
    RETURN true;
  END IF;

  IF p_target_mencion_id IS NOT NULL AND siga_internal.is_coord_of_mencion(p_target_mencion_id) THEN
    RETURN true;
  END IF;

  IF siga_internal.has_any_role(ARRAY['coordinador_pasantias']) AND p_target_grade_year IN (5, 6) THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION siga_internal.can_manage_school_announcement(UUID, UUID, SMALLINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION siga_internal.can_manage_school_announcement(UUID, UUID, SMALLINT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION siga_internal.can_view_school_announcement_with_author(
  p_created_by UUID,
  p_target_mencion_id UUID,
  p_target_grade_year SMALLINT,
  p_is_published BOOLEAN,
  p_expires_at TIMESTAMPTZ,
  p_deleted_at TIMESTAMPTZ
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
BEGIN
  IF v_actor_id IS NULL OR p_deleted_at IS NOT NULL THEN
    RETURN false;
  END IF;

  IF siga_internal.has_any_role(ARRAY['direccion']) THEN
    RETURN true;
  END IF;

  IF p_created_by = v_actor_id
     AND (
       siga_internal.has_any_role(ARRAY[
         'subdirector_academico',
         'subdirector_tecnico',
         'control_estudios',
         'orientacion',
         'coordinador_pasantias',
         'coordinador_formacion_cientifica',
         'coordinador_formacion_general',
         'coordinador_cultura'
       ])
       OR siga_internal.current_coord_mencion_id() IS NOT NULL
     ) THEN
    RETURN true;
  END IF;

  IF p_is_published IS DISTINCT FROM true THEN
    RETURN false;
  END IF;

  IF p_expires_at IS NOT NULL AND p_expires_at <= now() THEN
    RETURN false;
  END IF;

  RETURN siga_internal.can_view_school_announcement(
    p_target_mencion_id,
    p_target_grade_year,
    p_is_published,
    p_expires_at,
    p_deleted_at
  );
END;
$$;

REVOKE ALL ON FUNCTION siga_internal.can_view_school_announcement_with_author(UUID, UUID, SMALLINT, BOOLEAN, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION siga_internal.can_view_school_announcement_with_author(UUID, UUID, SMALLINT, BOOLEAN, TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated, service_role;

DROP POLICY IF EXISTS pol_school_announcements_insert ON public.school_announcements;
CREATE POLICY pol_school_announcements_insert
  ON public.school_announcements
  FOR INSERT
  TO authenticated
  WITH CHECK (
    created_by = (SELECT siga_internal.current_user_id())
    AND (
      (SELECT siga_internal.has_any_role(ARRAY[
        'direccion',
        'subdirector_academico',
        'subdirector_tecnico',
        'control_estudios',
        'orientacion',
        'coordinador_formacion_cientifica',
        'coordinador_formacion_general',
        'coordinador_cultura'
      ]))
      OR (
        target_mencion_id IS NOT NULL
        AND siga_internal.is_coord_of_mencion(target_mencion_id)
      )
      OR (
        (SELECT siga_internal.has_any_role(ARRAY['coordinador_pasantias']))
        AND target_grade_year IN (5, 6)
      )
    )
  );

CREATE OR REPLACE FUNCTION public.siga_get_school_announcements(
  p_include_editorial BOOLEAN DEFAULT false,
  p_limit INTEGER DEFAULT 50
)
RETURNS TABLE (
  id UUID,
  title TEXT,
  short_note TEXT,
  body TEXT,
  category TEXT,
  target_mencion_id UUID,
  target_mencion_code TEXT,
  target_mencion_name TEXT,
  target_grade_year SMALLINT,
  event_date TIMESTAMPTZ,
  location_label TEXT,
  cover_webp_url TEXT,
  theme_palette JSONB,
  is_pinned BOOLEAN,
  is_published BOOLEAN,
  published_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_by UUID,
  author_name TEXT,
  author_department TEXT,
  can_edit BOOLEAN,
  read_count INTEGER,
  has_read BOOLEAN,
  read_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_safe_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
  v_is_editor BOOLEAN := false;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Sesión institucional requerida' USING ERRCODE = '42501';
  END IF;

  v_is_editor := siga_internal.has_any_role(ARRAY[
    'direccion',
    'subdirector_academico',
    'subdirector_tecnico',
    'control_estudios',
    'orientacion',
    'coordinador_pasantias',
    'coordinador_formacion_cientifica',
    'coordinador_formacion_general',
    'coordinador_mencion',
    'coordinador_cultura'
  ]);

  RETURN QUERY
  WITH read_counts AS (
    SELECT ar_all.announcement_id, count(*)::INTEGER AS total_reads
      FROM public.announcement_reads ar_all
     GROUP BY ar_all.announcement_id
  )
  SELECT
    sa.id,
    sa.title,
    sa.short_note,
    sa.body,
    sa.category,
    sa.target_mencion_id,
    m.code AS target_mencion_code,
    m.name AS target_mencion_name,
    sa.target_grade_year,
    sa.event_date,
    sa.location_label,
    sa.cover_webp_url,
    sa.theme_palette,
    sa.is_pinned,
    sa.is_published,
    sa.published_at,
    sa.expires_at,
    sa.created_by,
    trim(concat_ws(' ', u.first_name, u.last_name)) AS author_name,
    sa.author_department,
    siga_internal.can_manage_school_announcement(
      sa.created_by,
      sa.target_mencion_id,
      sa.target_grade_year
    ) AS can_edit,
    COALESCE(rc.total_reads, 0)::INTEGER AS read_count,
    (ar_me.user_id IS NOT NULL) AS has_read,
    ar_me.read_at,
    sa.updated_at
  FROM public.school_announcements sa
  LEFT JOIN public.menciones m ON m.id = sa.target_mencion_id
  LEFT JOIN public.users u ON u.id = sa.created_by
  LEFT JOIN read_counts rc ON rc.announcement_id = sa.id
  LEFT JOIN public.announcement_reads ar_me
    ON ar_me.announcement_id = sa.id
   AND ar_me.user_id = v_actor_id
  WHERE sa.deleted_at IS NULL
    AND siga_internal.can_view_school_announcement_with_author(
      sa.created_by,
      sa.target_mencion_id,
      sa.target_grade_year,
      sa.is_published,
      sa.expires_at,
      sa.deleted_at
    )
    AND (
      (p_include_editorial = true AND v_is_editor = true)
      OR (
        sa.is_published = true
        AND (sa.expires_at IS NULL OR sa.expires_at > now())
      )
    )
  ORDER BY
    sa.is_published DESC,
    sa.is_pinned DESC,
    CASE WHEN sa.category = 'urgente' THEN 0 ELSE 1 END ASC,
    sa.published_at DESC
  LIMIT v_safe_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.siga_get_school_announcements(BOOLEAN, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_get_school_announcements(BOOLEAN, INTEGER) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_upsert_school_announcement(
  p_announcement_id UUID DEFAULT NULL,
  p_title TEXT DEFAULT NULL,
  p_short_note TEXT DEFAULT NULL,
  p_body TEXT DEFAULT NULL,
  p_category TEXT DEFAULT 'evento',
  p_target_mencion_id UUID DEFAULT NULL,
  p_target_grade_year SMALLINT DEFAULT NULL,
  p_event_date TIMESTAMPTZ DEFAULT NULL,
  p_location_label TEXT DEFAULT NULL,
  p_cover_webp_url TEXT DEFAULT NULL,
  p_theme_palette JSONB DEFAULT NULL,
  p_is_pinned BOOLEAN DEFAULT false,
  p_is_published BOOLEAN DEFAULT true,
  p_expires_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_has_global_editorial BOOLEAN := false;
  v_is_pasantias BOOLEAN := false;
  v_coord_mencion_id UUID := NULL;
  v_final_mencion_id UUID := p_target_mencion_id;
  v_final_grade_year SMALLINT := p_target_grade_year;
  v_final_published BOOLEAN := COALESCE(p_is_published, true);
  v_final_pinned BOOLEAN := CASE WHEN COALESCE(p_is_published, true) THEN COALESCE(p_is_pinned, false) ELSE false END;
  v_department_label TEXT;
  v_clean_title TEXT := trim(COALESCE(p_title, ''));
  v_clean_note TEXT := trim(COALESCE(p_short_note, ''));
  v_clean_body TEXT := trim(COALESCE(p_body, ''));
  v_clean_location TEXT := NULLIF(trim(COALESCE(p_location_label, '')), '');
  v_clean_cover TEXT := NULLIF(trim(COALESCE(p_cover_webp_url, '')), '');
  v_existing RECORD;
  v_saved_id UUID;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Sesión institucional requerida' USING ERRCODE = '42501';
  END IF;

  v_has_global_editorial := siga_internal.has_any_role(ARRAY[
    'direccion',
    'subdirector_academico',
    'subdirector_tecnico',
    'control_estudios',
    'orientacion',
    'coordinador_formacion_cientifica',
    'coordinador_formacion_general',
    'coordinador_cultura'
  ]);
  v_coord_mencion_id := siga_internal.current_coord_mencion_id();
  v_is_pasantias := siga_internal.has_any_role(ARRAY['coordinador_pasantias']);

  IF NOT v_has_global_editorial
     AND v_coord_mencion_id IS NULL
     AND NOT v_is_pasantias THEN
    RAISE EXCEPTION 'No tienes permisos editoriales para gestionar la cartelera escolar'
      USING ERRCODE = '42501';
  END IF;

  IF NOT v_has_global_editorial THEN
    IF v_coord_mencion_id IS NOT NULL AND NOT v_is_pasantias THEN
      IF v_final_mencion_id IS NOT NULL AND NOT siga_internal.is_coord_of_mencion(v_final_mencion_id) THEN
        RAISE EXCEPTION 'Solo puedes publicar comunicados dirigidos a tu mención asignada'
          USING ERRCODE = '42501';
      END IF;
      v_final_mencion_id := COALESCE(v_final_mencion_id, v_coord_mencion_id);
    ELSIF v_is_pasantias AND v_coord_mencion_id IS NULL THEN
      v_final_grade_year := COALESCE(v_final_grade_year, 6);
      IF v_final_grade_year NOT IN (5, 6) THEN
        RAISE EXCEPTION 'Coordinación de Pasantías solo puede publicar para 5.º o 6.º año'
          USING ERRCODE = '42501';
      END IF;
    ELSE
      IF NOT (
        (v_final_mencion_id IS NOT NULL AND siga_internal.is_coord_of_mencion(v_final_mencion_id))
        OR v_final_grade_year IN (5, 6)
      ) THEN
        RAISE EXCEPTION 'Selecciona tu mención asignada o 5.º/6.º año de pasantías'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  IF char_length(v_clean_title) < 4 OR char_length(v_clean_title) > 140 THEN
    RAISE EXCEPTION 'El título debe tener entre 4 y 140 caracteres' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_clean_note) < 2 OR char_length(v_clean_note) > 48 THEN
    RAISE EXCEPTION 'La etiqueta corta debe tener entre 2 y 48 caracteres' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_clean_body) < 10 OR char_length(v_clean_body) > 4000 THEN
    RAISE EXCEPTION 'El contenido del comunicado debe tener entre 10 y 4000 caracteres' USING ERRCODE = '22023';
  END IF;

  IF p_category NOT IN ('urgente', 'evento', 'academico', 'mencion', 'cultura_deporte') THEN
    RAISE EXCEPTION 'Categoría de comunicado no válida' USING ERRCODE = '22023';
  END IF;

  IF v_final_grade_year IS NOT NULL AND (v_final_grade_year < 1 OR v_final_grade_year > 6) THEN
    RAISE EXCEPTION 'El año escolar destino debe estar entre 1.º y 6.º año' USING ERRCODE = '22023';
  END IF;

  IF v_clean_cover IS NOT NULL AND v_clean_cover !~ '^https://' THEN
    RAISE EXCEPTION 'La imagen de portada debe usar una conexión segura HTTPS' USING ERRCODE = '22023';
  END IF;

  IF v_final_published = true AND p_expires_at IS NOT NULL AND p_expires_at <= now() THEN
    RAISE EXCEPTION 'La fecha de vigencia debe ser posterior a la hora actual' USING ERRCODE = '22023';
  END IF;

  v_department_label := siga_internal.resolve_bulletin_department_label();

  IF p_announcement_id IS NULL THEN
    INSERT INTO public.school_announcements (
      title, short_note, body, category, target_mencion_id, target_grade_year,
      event_date, location_label, cover_webp_url, theme_palette,
      is_pinned, is_published, published_at, expires_at, created_by, author_department, updated_by
    )
    VALUES (
      v_clean_title, v_clean_note, v_clean_body, p_category, v_final_mencion_id, v_final_grade_year,
      p_event_date, v_clean_location, v_clean_cover, p_theme_palette,
      v_final_pinned, v_final_published, now(), p_expires_at, v_actor_id, v_department_label, v_actor_id
    )
    RETURNING id INTO v_saved_id;
  ELSE
    SELECT id, created_by, target_mencion_id, target_grade_year, is_published, published_at, deleted_at
      INTO v_existing
      FROM public.school_announcements
     WHERE id = p_announcement_id;

    IF NOT FOUND OR v_existing.deleted_at IS NOT NULL THEN
      RAISE EXCEPTION 'El comunicado que intentas editar no existe' USING ERRCODE = 'P0002';
    END IF;

    IF NOT siga_internal.can_manage_school_announcement(
      v_existing.created_by,
      v_existing.target_mencion_id,
      v_existing.target_grade_year
    ) THEN
      RAISE EXCEPTION 'Solo el autor original o Dirección pueden editar este comunicado'
        USING ERRCODE = '42501';
    END IF;

    UPDATE public.school_announcements
       SET title = v_clean_title,
           short_note = v_clean_note,
           body = v_clean_body,
           category = p_category,
           target_mencion_id = v_final_mencion_id,
           target_grade_year = v_final_grade_year,
           event_date = p_event_date,
           location_label = v_clean_location,
           cover_webp_url = v_clean_cover,
           theme_palette = p_theme_palette,
           is_pinned = v_final_pinned,
           is_published = v_final_published,
           published_at = CASE
             WHEN v_existing.is_published = false AND v_final_published = true THEN now()
             ELSE v_existing.published_at
           END,
           expires_at = p_expires_at,
           updated_by = v_actor_id
     WHERE id = p_announcement_id
     RETURNING id INTO v_saved_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'id', v_saved_id,
    'is_published', v_final_published
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_upsert_school_announcement(
  UUID, TEXT, TEXT, TEXT, TEXT, UUID, SMALLINT, TIMESTAMPTZ, TEXT, TEXT, JSONB, BOOLEAN, BOOLEAN, TIMESTAMPTZ
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_upsert_school_announcement(
  UUID, TEXT, TEXT, TEXT, TEXT, UUID, SMALLINT, TIMESTAMPTZ, TEXT, TEXT, JSONB, BOOLEAN, BOOLEAN, TIMESTAMPTZ
) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_consume_bulletin_ai_quota(
  p_request_mode TEXT DEFAULT 'chat'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_is_editor BOOLEAN := false;
  v_department_label TEXT;
  v_safe_mode TEXT := COALESCE(NULLIF(trim(p_request_mode), ''), 'chat');
  v_limit CONSTANT INTEGER := 25;
  v_used INTEGER := 0;
  v_oldest_in_window TIMESTAMPTZ;
  v_retry_after INTEGER := 60;
  v_usage_id UUID;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Sesión institucional requerida' USING ERRCODE = '42501';
  END IF;

  v_is_editor :=
    siga_internal.has_any_role(ARRAY[
      'direccion',
      'subdirector_academico',
      'subdirector_tecnico',
      'control_estudios',
      'orientacion',
      'coordinador_pasantias',
      'coordinador_formacion_cientifica',
      'coordinador_formacion_general',
      'coordinador_cultura'
    ])
    OR siga_internal.current_coord_mencion_id() IS NOT NULL;

  IF NOT v_is_editor THEN
    RAISE EXCEPTION 'Solo roles editoriales pueden utilizar el asistente de redacción'
      USING ERRCODE = '42501';
  END IF;

  IF v_safe_mode NOT IN ('chat', 'draft', 'improve', 'summarize') THEN
    v_safe_mode := 'chat';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('bulletin_ai_quota:' || v_actor_id::text));

  SELECT count(*)::INTEGER, min(l.created_at)
    INTO v_used, v_oldest_in_window
    FROM public.bulletin_ai_usage_logs l
   WHERE l.user_id = v_actor_id
     AND l.created_at >= now() - interval '1 hour'
     AND l.status IN ('pending', 'processing', 'completed');

  IF v_used >= v_limit THEN
    IF v_oldest_in_window IS NOT NULL THEN
      v_retry_after := GREATEST(
        60,
        CEIL(EXTRACT(EPOCH FROM ((v_oldest_in_window + interval '1 hour') - now())))::INTEGER
      );
    END IF;

    RETURN jsonb_build_object(
      'allowed', false,
      'used_last_hour', v_used,
      'limit_per_hour', v_limit,
      'remaining', 0,
      'retry_after_seconds', v_retry_after
    );
  END IF;

  v_department_label := siga_internal.resolve_bulletin_department_label();

  INSERT INTO public.bulletin_ai_usage_logs (
    user_id, department_label, request_mode, status
  )
  VALUES (
    v_actor_id, v_department_label, v_safe_mode, 'pending'
  )
  RETURNING id INTO v_usage_id;

  RETURN jsonb_build_object(
    'allowed', true,
    'usage_log_id', v_usage_id,
    'department_label', v_department_label,
    'used_last_hour', v_used + 1,
    'limit_per_hour', v_limit,
    'remaining', GREATEST(0, v_limit - (v_used + 1))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_consume_bulletin_ai_quota(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_consume_bulletin_ai_quota(TEXT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
