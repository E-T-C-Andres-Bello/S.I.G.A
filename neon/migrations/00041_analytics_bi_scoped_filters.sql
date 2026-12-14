~-- ============================================================================
-- S.I.G.A. · Migración 00041 — Analítica BI con Filtros de Alcance
-- (Mención, Componente Curricular, Año Cursante y Modo Solo Riesgo)
-- Migración 100% DDL pura (cero INSERT/UPDATE/DELETE de datos semilla)
-- ============================================================================

DROP FUNCTION IF EXISTS public.siga_get_analytics_bi_overview(UUID, SMALLINT);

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
  v_coord_mencion_id UUID := NULL;
  v_effective_mencion_id UUID := NULL;
  v_effective_component TEXT := NULL;
  v_effective_grade SMALLINT := NULL;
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

  IF NOT siga_internal.has_any_role(ARRAY['direccion', 'control_estudios', 'coordinador_mencion', 'orientacion', 'coordinador_pasantias']) THEN
    RAISE EXCEPTION 'Acceso denegado: rol sin privilegios de analítica institucional'
      USING ERRCODE = '42501';
  END IF;

  v_is_full_admin := siga_internal.has_any_role(ARRAY['direccion', 'control_estudios']);

  IF NOT v_is_full_admin AND siga_internal.has_any_role(ARRAY['coordinador_mencion']) THEN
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
  END IF;

  -- Si es solo orientación o pasantías sin rol superior, acotar vista de forma segura
  IF NOT v_is_full_admin AND v_coord_mencion_id IS NULL THEN
    IF siga_internal.has_any_role(ARRAY['orientacion']) AND NOT siga_internal.has_any_role(ARRAY['coordinador_pasantias']) THEN
      v_risk_only := true;
    END IF;
  END IF;

  -- Anti-IDOR: un coordinador de mención nunca puede consultar otra mención
  v_effective_mencion_id := COALESCE(v_coord_mencion_id, p_mencion_id);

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
    -- SLA docente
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

NOTIFY pgrst, 'reload schema';
