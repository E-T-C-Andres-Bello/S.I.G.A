-- ============================================================================
-- S.I.G.A. · Módulo 3.3 — Control de Estudios y Secretaría (Motor Normativo MPPE)
-- Migración 00029 (100% DDL pura, sin INSERTs de datos)
-- RPCs SECURITY DEFINER para:
--   1. Gestión de años escolares y apertura/cierre de los 3 momentos
--   2. Inscripción atómica + acceso provisional por cédula
--   3. Prosecución anual por lotes
--   4. Consolidación de notas MPPE (1-20 / A-E), reapertura auditada y materias pendientes
-- ============================================================================

-- 1. Gestión de Años Escolares (crear, activar como vigente, cerrar)
CREATE OR REPLACE FUNCTION public.siga_gestionar_periodo_escolar(
  p_action TEXT,
  p_school_year_id UUID DEFAULT NULL,
  p_code TEXT DEFAULT NULL,
  p_name TEXT DEFAULT NULL,
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_new_id UUID;
  v_mid1_end DATE;
  v_mid2_end DATE;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Control de Estudios o Dirección' USING ERRCODE = '42501';
  END IF;

  IF p_action = 'create' THEN
    IF p_code IS NULL OR length(trim(p_code)) < 4 OR p_name IS NULL OR length(trim(p_name)) < 4 THEN
      RAISE EXCEPTION 'Código y nombre del año escolar son obligatorios' USING ERRCODE = '22023';
    END IF;
    IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date <= p_start_date THEN
      RAISE EXCEPTION 'La fecha de cierre debe ser posterior a la de inicio' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.school_years (code, name, start_date, end_date, status, is_current)
    VALUES (trim(p_code), trim(p_name), p_start_date, p_end_date, 'draft', false)
    RETURNING id INTO v_new_id;

    -- Inicializar los 3 Momentos Pedagógicos reglamentarios
    v_mid1_end := p_start_date + ((p_end_date - p_start_date) / 3);
    v_mid2_end := p_start_date + (((p_end_date - p_start_date) * 2) / 3);

    INSERT INTO public.momentos (school_year_id, moment_number, name, start_date, end_date, status)
    VALUES
      (v_new_id, 1, 'I Momento Pedagógico', p_start_date, v_mid1_end, 'scheduled'),
      (v_new_id, 2, 'II Momento Pedagógico', v_mid1_end + 1, v_mid2_end, 'scheduled'),
      (v_new_id, 3, 'III Momento Pedagógico', v_mid2_end + 1, p_end_date, 'scheduled');

    RETURN jsonb_build_object('ok', true, 'schoolYearId', v_new_id);
  ELSIF p_action = 'activate' THEN
    IF p_school_year_id IS NULL THEN
      RAISE EXCEPTION 'Año escolar requerido' USING ERRCODE = '22023';
    END IF;

    UPDATE public.school_years
       SET is_current = false,
           updated_at = now()
     WHERE is_current = true
       AND id <> p_school_year_id;

    UPDATE public.school_years
       SET status = 'active',
           is_current = true,
           updated_at = now()
     WHERE id = p_school_year_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Año escolar no encontrado' USING ERRCODE = 'P0002';
    END IF;

    RETURN jsonb_build_object('ok', true, 'schoolYearId', p_school_year_id);
  ELSIF p_action = 'close' THEN
    IF p_school_year_id IS NULL THEN
      RAISE EXCEPTION 'Año escolar requerido' USING ERRCODE = '22023';
    END IF;

    UPDATE public.school_years
       SET status = 'closed',
           is_current = false,
           updated_at = now()
     WHERE id = p_school_year_id;

    UPDATE public.momentos
       SET status = 'closed'
     WHERE school_year_id = p_school_year_id
       AND status <> 'closed';

    RETURN jsonb_build_object('ok', true, 'schoolYearId', p_school_year_id);
  ELSE
    RAISE EXCEPTION 'Acción no soportada' USING ERRCODE = '22023';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_gestionar_periodo_escolar(TEXT, UUID, TEXT, TEXT, DATE, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_gestionar_periodo_escolar(TEXT, UUID, TEXT, TEXT, DATE, DATE) TO authenticated, service_role;

-- 2. Apertura / Cierre / Reapertura Auditada de Momentos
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

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Control de Estudios o Dirección' USING ERRCODE = '42501';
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
    target_table,
    target_record_id,
    actor_user_id,
    action,
    previous_value,
    new_value,
    reason
  ) VALUES (
    'momentos',
    p_momento_id,
    v_actor_id,
    v_audit_action,
    jsonb_build_object('status', v_prev_status),
    jsonb_build_object('status', p_new_status),
    COALESCE(NULLIF(trim(p_reason), ''), 'Cambio de estado de momento desde Control de Estudios')
  );

  RETURN jsonb_build_object('ok', true, 'momentoId', p_momento_id, 'status', p_new_status);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_gestionar_momento_estado(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_gestionar_momento_estado(UUID, TEXT, TEXT) TO authenticated, service_role;

-- 3. Inscripción Atómica de Estudiante + Acceso Provisional por Cédula
CREATE OR REPLACE FUNCTION public.siga_inscribir_estudiante(
  p_school_year_id UUID,
  p_section_id UUID,
  p_cedula TEXT,
  p_first_name TEXT,
  p_last_name TEXT,
  p_birth_date DATE DEFAULT NULL,
  p_enrollment_type TEXT DEFAULT 'regular',
  p_emergency_contact_name TEXT DEFAULT NULL,
  p_emergency_contact_phone TEXT DEFAULT NULL,
  p_emergency_contact_relationship TEXT DEFAULT NULL,
  p_ocr_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_clean_cedula TEXT;
  v_student_id UUID;
  v_student_role_id UUID;
  v_section RECORD;
  v_active_count INT;
  v_enrollment_id UUID;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Control de Estudios o Dirección' USING ERRCODE = '42501';
  END IF;

  v_clean_cedula := regexp_replace(upper(COALESCE(p_cedula, '')), '[^VEJ0-9]', '', 'g');
  IF v_clean_cedula ~ '^[0-9]{6,9}$' THEN
    v_clean_cedula := 'V' || v_clean_cedula;
  END IF;

  IF v_clean_cedula !~ '^[VEJ][0-9]{6,9}$' THEN
    RAISE EXCEPTION 'Formato de cédula venezolana inválido (ej. V12345678)' USING ERRCODE = '22023';
  END IF;

  IF p_enrollment_type NOT IN ('regular', 'new_entry', 'transfer_equivalence') THEN
    RAISE EXCEPTION 'Tipo de inscripción inválido' USING ERRCODE = '22023';
  END IF;

  -- Lock transaccional por sección para evitar sobre-inscripción concurrente
  PERFORM pg_advisory_xact_lock(hashtext('enroll_sec_' || p_section_id::text));

  SELECT id, school_year_id, mencion_id, grade_year, capacity
    INTO v_section
    FROM public.sections
   WHERE id = p_section_id
     AND school_year_id = p_school_year_id
     AND deleted_at IS NULL;

  IF v_section.id IS NULL THEN
    RAISE EXCEPTION 'La sección seleccionada no pertenece al año escolar indicado' USING ERRCODE = 'P0002';
  END IF;

  SELECT COUNT(*) INTO v_active_count
    FROM public.enrollments
   WHERE section_id = p_section_id
     AND deleted_at IS NULL
     AND enrollment_status IN ('active', 'pre_enrolled');

  IF v_active_count >= v_section.capacity THEN
    RAISE EXCEPTION 'La sección seleccionada alcanzó su capacidad máxima de cupos' USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_student_id
    FROM public.users
   WHERE cedula = v_clean_cedula
     AND deleted_at IS NULL
   LIMIT 1;

  IF v_student_id IS NULL THEN
    INSERT INTO public.users (
      cedula,
      first_name,
      last_name,
      birth_date,
      access_tier,
      is_active
    ) VALUES (
      v_clean_cedula,
      trim(p_first_name),
      trim(p_last_name),
      p_birth_date,
      'provisional_cedula',
      true
    )
    RETURNING id INTO v_student_id;
  ELSE
    UPDATE public.users
       SET first_name = COALESCE(NULLIF(trim(p_first_name), ''), first_name),
           last_name = COALESCE(NULLIF(trim(p_last_name), ''), last_name),
           birth_date = COALESCE(p_birth_date, birth_date),
           updated_at = now()
     WHERE id = v_student_id;
  END IF;

  SELECT id INTO v_student_role_id
    FROM public.roles
   WHERE code = 'estudiante'
   LIMIT 1;

  IF v_student_role_id IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role_id, assigned_by, is_active)
    SELECT v_student_id, v_student_role_id, v_actor_id, true
    WHERE NOT EXISTS (
      SELECT 1 FROM public.user_roles ur
       WHERE ur.user_id = v_student_id
         AND ur.role_id = v_student_role_id
         AND ur.is_active = true
    );
  END IF;

  SELECT id INTO v_enrollment_id
    FROM public.enrollments
   WHERE student_user_id = v_student_id
     AND school_year_id = p_school_year_id
     AND deleted_at IS NULL
   LIMIT 1;

  IF v_enrollment_id IS NOT NULL THEN
    RAISE EXCEPTION 'El estudiante ya posee una inscripción activa en este año escolar' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.enrollments (
    student_user_id,
    school_year_id,
    section_id,
    mencion_id,
    grade_year,
    enrollment_status,
    enrollment_type,
    emergency_contact_name,
    emergency_contact_phone,
    emergency_contact_relationship,
    ocr_extracted_metadata
  ) VALUES (
    v_student_id,
    p_school_year_id,
    p_section_id,
    v_section.mencion_id,
    v_section.grade_year,
    'active',
    p_enrollment_type,
    NULLIF(trim(COALESCE(p_emergency_contact_name, '')), ''),
    NULLIF(trim(COALESCE(p_emergency_contact_phone, '')), ''),
    NULLIF(trim(COALESCE(p_emergency_contact_relationship, '')), ''),
    COALESCE(p_ocr_metadata, '{}'::jsonb)
  )
  RETURNING id INTO v_enrollment_id;

  RETURN jsonb_build_object(
    'ok', true,
    'studentUserId', v_student_id,
    'enrollmentId', v_enrollment_id,
    'cedula', v_clean_cedula
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_inscribir_estudiante(UUID, UUID, TEXT, TEXT, TEXT, DATE, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_inscribir_estudiante(UUID, UUID, TEXT, TEXT, TEXT, DATE, TEXT, TEXT, TEXT, TEXT, JSONB) TO authenticated, service_role;

-- 4. Prosecución Anual por Lotes
CREATE OR REPLACE FUNCTION public.siga_prosecucion_anual(
  p_source_section_id UUID,
  p_target_school_year_id UUID,
  p_target_section_id UUID DEFAULT NULL,
  p_enrollment_ids UUID[] DEFAULT NULL,
  p_graduate_mode BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_target_sec RECORD;
  v_enr RECORD;
  v_processed INT := 0;
  v_skipped INT := 0;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Control de Estudios o Dirección' USING ERRCODE = '42501';
  END IF;

  IF NOT p_graduate_mode THEN
    IF p_target_section_id IS NULL THEN
      RAISE EXCEPTION 'Debes seleccionar la sección destino para la prosecución' USING ERRCODE = '22023';
    END IF;

    SELECT id, school_year_id, mencion_id, grade_year, capacity
      INTO v_target_sec
      FROM public.sections
     WHERE id = p_target_section_id
       AND school_year_id = p_target_school_year_id
       AND deleted_at IS NULL;

    IF v_target_sec.id IS NULL THEN
      RAISE EXCEPTION 'Sección destino no encontrada en el año escolar destino' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  FOR v_enr IN
    SELECT e.id, e.student_user_id, e.emergency_contact_name, e.emergency_contact_phone, e.emergency_contact_relationship
      FROM public.enrollments e
     WHERE e.section_id = p_source_section_id
       AND e.enrollment_status = 'active'
       AND e.deleted_at IS NULL
       AND (p_enrollment_ids IS NULL OR e.id = ANY(p_enrollment_ids))
  LOOP
    IF p_graduate_mode THEN
      UPDATE public.enrollments
         SET enrollment_status = 'graduated',
             updated_at = now()
       WHERE id = v_enr.id;
      v_processed := v_processed + 1;
    ELSE
      IF EXISTS (
        SELECT 1 FROM public.enrollments ex
         WHERE ex.student_user_id = v_enr.student_user_id
           AND ex.school_year_id = p_target_school_year_id
           AND ex.deleted_at IS NULL
      ) THEN
        v_skipped := v_skipped + 1;
      ELSE
        UPDATE public.enrollments
           SET enrollment_status = 'promoted',
               updated_at = now()
         WHERE id = v_enr.id;

        INSERT INTO public.enrollments (
          student_user_id,
          school_year_id,
          section_id,
          mencion_id,
          grade_year,
          enrollment_status,
          enrollment_type,
          emergency_contact_name,
          emergency_contact_phone,
          emergency_contact_relationship
        ) VALUES (
          v_enr.student_user_id,
          p_target_school_year_id,
          v_target_sec.id,
          v_target_sec.mencion_id,
          v_target_sec.grade_year,
          'active',
          'regular',
          v_enr.emergency_contact_name,
          v_enr.emergency_contact_phone,
          v_enr.emergency_contact_relationship
        );
        v_processed := v_processed + 1;
      END IF;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'processedCount', v_processed,
    'skippedCount', v_skipped
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_prosecucion_anual(UUID, UUID, UUID, UUID[], BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_prosecucion_anual(UUID, UUID, UUID, UUID[], BOOLEAN) TO authenticated, service_role;

-- 5. Consolidación / Corrección Auditada de Nota Final MPPE + Materias Pendientes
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

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Control de Estudios o Dirección' USING ERRCODE = '42501';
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
      enrollment_id,
      curriculum_subject_id,
      momento_id,
      final_numeric,
      final_literal,
      approved_by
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
    target_table,
    target_record_id,
    enrollment_id,
    actor_user_id,
    action,
    previous_value,
    new_value,
    reason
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
    COALESCE(NULLIF(trim(p_reason), ''), 'Consolidación normativa desde Control de Estudios')
  );

  RETURN jsonb_build_object('ok', true, 'gradeId', v_record_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_registrar_nota_control_estudios(UUID, UUID, UUID, SMALLINT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_registrar_nota_control_estudios(UUID, UUID, UUID, SMALLINT, TEXT, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_registrar_materia_pendiente(
  p_student_user_id UUID,
  p_school_year_id UUID,
  p_curriculum_subject_id UUID,
  p_attempt_number SMALLINT,
  p_final_numeric SMALLINT,
  p_exam_date DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_record_id UUID;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Control de Estudios o Dirección' USING ERRCODE = '42501';
  END IF;

  IF p_attempt_number < 1 OR p_attempt_number > 4 THEN
    RAISE EXCEPTION 'Las materias pendientes permiten hasta 4 momentos reglamentarios' USING ERRCODE = '22023';
  END IF;

  IF p_final_numeric < 1 OR p_final_numeric > 20 THEN
    RAISE EXCEPTION 'La calificación debe estar entre 1 y 20' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.pending_subject_attempts (
    student_user_id,
    school_year_id,
    curriculum_subject_id,
    attempt_number,
    exam_date,
    final_numeric,
    evaluator_user_id
  ) VALUES (
    p_student_user_id,
    p_school_year_id,
    p_curriculum_subject_id,
    p_attempt_number,
    COALESCE(p_exam_date, CURRENT_DATE),
    p_final_numeric,
    v_actor_id
  )
  ON CONFLICT (student_user_id, school_year_id, curriculum_subject_id, attempt_number)
  DO UPDATE SET
    final_numeric = EXCLUDED.final_numeric,
    exam_date = EXCLUDED.exam_date,
    evaluator_user_id = EXCLUDED.evaluator_user_id
  RETURNING id INTO v_record_id;

  RETURN jsonb_build_object('ok', true, 'attemptId', v_record_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_registrar_materia_pendiente(UUID, UUID, UUID, SMALLINT, SMALLINT, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_registrar_materia_pendiente(UUID, UUID, UUID, SMALLINT, SMALLINT, DATE) TO authenticated, service_role;

