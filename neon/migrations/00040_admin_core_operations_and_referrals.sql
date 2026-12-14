-- ============================================================================
-- S.I.G.A. · Migración 00040 — Operaciones Administrativas Centrales,
-- Emisión Masiva de Boletines/Cartas QR y Puente Analítica -> Orientación
-- Migración 100% DDL pura (cero INSERT/UPDATE/DELETE de datos semilla)
-- ============================================================================

-- ============================================================================
-- 1. BLOQUE A · EDICIÓN / DESACTIVACIÓN DE SECCIONES Y REASIGNACIÓN DOCENTE
-- ============================================================================

CREATE OR REPLACE FUNCTION public.siga_actualizar_seccion(
  p_section_id UUID,
  p_section_letter TEXT,
  p_capacity SMALLINT,
  p_deactivate BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_section public.sections%ROWTYPE;
  v_clean_letter TEXT := upper(trim(COALESCE(p_section_letter, '')));
  v_active_enrolled INTEGER := 0;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida'
      USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Control de Estudios o Dirección'
      USING ERRCODE = '42501';
  END IF;

  IF p_section_id IS NULL THEN
    RAISE EXCEPTION 'Identificador de sección inválido' USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_section
    FROM public.sections
   WHERE id = p_section_id
     AND deleted_at IS NULL
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La sección indicada no existe o fue desactivada'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT COUNT(*)::int
    INTO v_active_enrolled
    FROM public.enrollments e
   WHERE e.section_id = p_section_id
     AND e.deleted_at IS NULL
     AND e.enrollment_status IN ('active', 'pre_enrolled');

  IF COALESCE(p_deactivate, false) THEN
    IF v_active_enrolled > 0 THEN
      RAISE EXCEPTION 'No se puede desactivar una sección que tiene % estudiante(s) activo(s)', v_active_enrolled
        USING ERRCODE = '22023';
    END IF;

    UPDATE public.sections
       SET deleted_at = now()
     WHERE id = p_section_id;

    UPDATE public.teacher_assignments
       SET is_active = false,
           updated_at = now()
     WHERE section_id = p_section_id
       AND is_active = true;

    UPDATE public.section_schedules
       SET is_active = false,
           updated_at = now()
     WHERE section_id = p_section_id
       AND is_active = true;

    RETURN jsonb_build_object('ok', true, 'sectionId', p_section_id, 'deactivated', true);
  END IF;

  IF v_clean_letter !~ '^[A-Z]{1,3}$' THEN
    RAISE EXCEPTION 'La letra de la sección debe tener entre 1 y 3 letras (ej. A)'
      USING ERRCODE = '22023';
  END IF;

  IF p_capacity IS NULL OR p_capacity < 1 OR p_capacity > 80 THEN
    RAISE EXCEPTION 'La capacidad de la sección debe estar entre 1 y 80 cupos'
      USING ERRCODE = '22023';
  END IF;

  IF p_capacity < v_active_enrolled THEN
    RAISE EXCEPTION 'La capacidad (%) no puede ser menor a los % estudiantes inscritos actualmente', p_capacity, v_active_enrolled
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.sections
     SET section_letter = v_clean_letter,
         capacity = p_capacity
   WHERE id = p_section_id;

  RETURN jsonb_build_object(
    'ok', true,
    'sectionId', p_section_id,
    'sectionLetter', v_clean_letter,
    'capacity', p_capacity
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_actualizar_seccion(UUID, TEXT, SMALLINT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_actualizar_seccion(UUID, TEXT, SMALLINT, BOOLEAN) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_gestionar_asignacion_docente(
  p_assignment_id UUID,
  p_action TEXT,
  p_new_teacher_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_ta public.teacher_assignments%ROWTYPE;
  v_section RECORD;
  v_subject_name TEXT;
  v_has_schedules BOOLEAN := false;
  v_has_eval_activity BOOLEAN := false;
  v_teacher_valid BOOLEAN := false;
  v_conflict RECORD;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida'
      USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Control de Estudios o Dirección'
      USING ERRCODE = '42501';
  END IF;

  IF p_action NOT IN ('reassign', 'deactivate') THEN
    RAISE EXCEPTION 'Acción de asignación docente inválida' USING ERRCODE = '22023';
  END IF;

  SELECT *
    INTO v_ta
    FROM public.teacher_assignments
   WHERE id = p_assignment_id
     AND is_active = true
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La asignación docente no existe o ya fue desactivada'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT s.grade_year, s.section_letter, m.name AS mencion_name
    INTO v_section
    FROM public.sections s
    JOIN public.menciones m ON m.id = s.mencion_id
   WHERE s.id = v_ta.section_id;

  SELECT sub.name
    INTO v_subject_name
    FROM public.curriculum_subjects cs
    JOIN public.subjects sub ON sub.id = cs.subject_id
   WHERE cs.id = v_ta.curriculum_subject_id;

  IF p_action = 'deactivate' THEN
    SELECT EXISTS (
      SELECT 1
        FROM public.section_schedules ss
       WHERE ss.teacher_assignment_id = p_assignment_id
         AND ss.is_active = true
    ) INTO v_has_schedules;

    IF v_has_schedules THEN
      RAISE EXCEPTION 'No se puede retirar la asignación porque tiene bloques activos en el horario escolar. Reasigna el docente o limpia esos bloques primero.'
        USING ERRCODE = '22023';
    END IF;

    SELECT (
      EXISTS (
        SELECT 1
          FROM public.evaluation_plans ep
          JOIN public.evaluation_items ei ON ei.evaluation_plan_id = ep.id
          JOIN public.student_scores sc ON sc.evaluation_item_id = ei.id
         WHERE ep.teacher_assignment_id = p_assignment_id
           AND sc.deleted_at IS NULL
      )
      OR EXISTS (
        SELECT 1
          FROM public.attendance_sessions ats
         WHERE ats.teacher_assignment_id = p_assignment_id
      )
    ) INTO v_has_eval_activity;

    IF v_has_eval_activity THEN
      RAISE EXCEPTION 'La asignatura ya posee calificaciones parciales o pases de asistencia registrados. Utiliza la opción Reasignar docente en su lugar.'
        USING ERRCODE = '22023';
    END IF;

    UPDATE public.teacher_assignments
       SET is_active = false,
           updated_at = now()
     WHERE id = p_assignment_id;

    INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
    VALUES (
      v_ta.teacher_user_id,
      'academic_grade',
      'Asignación académica retirada',
      format(
        'Control de Estudios retiró tu asignación de %s en %s.º "%s" (%s).',
        COALESCE(v_subject_name, 'la asignatura'),
        v_section.grade_year,
        v_section.section_letter,
        v_section.mencion_name
      ),
      '/docente'
    );

    RETURN jsonb_build_object('ok', true, 'assignmentId', p_assignment_id, 'action', 'deactivate');
  END IF;

  -- Acción: reassign
  IF p_new_teacher_user_id IS NULL THEN
    RAISE EXCEPTION 'Selecciona el nuevo docente titular' USING ERRCODE = '22023';
  END IF;

  IF p_new_teacher_user_id = v_ta.teacher_user_id THEN
    RAISE EXCEPTION 'El docente seleccionado ya es el titular actual de esta asignatura'
      USING ERRCODE = '22023';
  END IF;

  SELECT EXISTS (
    SELECT 1
      FROM public.users u
      JOIN public.user_roles ur ON ur.user_id = u.id
      JOIN public.roles r ON r.id = ur.role_id
     WHERE u.id = p_new_teacher_user_id
       AND u.deleted_at IS NULL
       AND u.is_active = true
       AND u.access_tier = 'verified_workspace'
       AND ur.is_active = true
       AND r.code = 'docente'
  ) INTO v_teacher_valid;

  IF NOT v_teacher_valid THEN
    RAISE EXCEPTION 'El usuario seleccionado no posee un perfil docente activo y verificado'
      USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(p_new_teacher_user_id::text || ':' || v_ta.school_year_id::text));

  SELECT ss_other.day_of_week,
         to_char(ss_other.start_time, 'HH24:MI') AS start_hhmm,
         to_char(ss_other.end_time, 'HH24:MI') AS end_hhmm,
         s_other.grade_year || '.º "' || s_other.section_letter || '" · ' || m_other.name AS other_section
    INTO v_conflict
    FROM public.section_schedules ss_cur
    JOIN public.section_schedules ss_other
      ON ss_other.school_year_id = ss_cur.school_year_id
     AND ss_other.is_active = true
     AND ss_other.id <> ss_cur.id
     AND ss_other.slot_range && ss_cur.slot_range
    JOIN public.teacher_assignments ta_other
      ON ta_other.id = ss_other.teacher_assignment_id
     AND ta_other.is_active = true
     AND ta_other.teacher_user_id = p_new_teacher_user_id
    JOIN public.sections s_other ON s_other.id = ss_other.section_id
    JOIN public.menciones m_other ON m_other.id = s_other.mencion_id
   WHERE ss_cur.teacher_assignment_id = p_assignment_id
     AND ss_cur.is_active = true
   LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION 'El nuevo docente ya tiene otra clase en % (% - %) que choca con el horario actual de esta asignatura',
      v_conflict.other_section, v_conflict.start_hhmm, v_conflict.end_hhmm
      USING ERRCODE = '23P01';
  END IF;

  UPDATE public.teacher_assignments
     SET teacher_user_id = p_new_teacher_user_id,
         updated_at = now()
   WHERE id = p_assignment_id;

  -- Puente de notificación al docente saliente y al entrante
  INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
  VALUES
    (
      v_ta.teacher_user_id,
      'academic_grade',
      'Asignatura reasignada a otro docente',
      format(
        '%s en %s.º "%s" (%s) fue reasignada a un nuevo docente titular.',
        COALESCE(v_subject_name, 'La asignatura'),
        v_section.grade_year,
        v_section.section_letter,
        v_section.mencion_name
      ),
      '/docente'
    ),
    (
      p_new_teacher_user_id,
      'academic_grade',
      'Nueva asignación académica',
      format(
        'Fuiste asignado(a) como titular de %s en %s.º "%s" (%s). Ya puedes gestionar planificaciones, asistencia y notas.',
        COALESCE(v_subject_name, 'una asignatura'),
        v_section.grade_year,
        v_section.section_letter,
        v_section.mencion_name
      ),
      '/docente'
    );

  RETURN jsonb_build_object(
    'ok', true,
    'assignmentId', p_assignment_id,
    'action', 'reassign',
    'newTeacherUserId', p_new_teacher_user_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_gestionar_asignacion_docente(UUID, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_gestionar_asignacion_docente(UUID, TEXT, UUID) TO authenticated, service_role;

-- ============================================================================
-- 2. BLOQUE B · EDICIÓN COMPLETA DE MATRÍCULA Y RECAUDOS DEL EXPEDIENTE
-- ============================================================================

CREATE OR REPLACE FUNCTION public.siga_actualizar_matricula_estudiante(
  p_enrollment_id UUID,
  p_new_section_id UUID DEFAULT NULL,
  p_enrollment_status TEXT DEFAULT NULL,
  p_emergency_contact_name TEXT DEFAULT NULL,
  p_emergency_contact_cedula TEXT DEFAULT NULL,
  p_emergency_contact_phone TEXT DEFAULT NULL,
  p_emergency_contact_relationship TEXT DEFAULT NULL,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_enr public.enrollments%ROWTYPE;
  v_target_sec RECORD;
  v_enrolled_in_target INTEGER := 0;
  v_clean_ced TEXT := NULLIF(regexp_replace(upper(COALESCE(p_emergency_contact_cedula, '')), '[^VEJ0-9]', '', 'g'), '');
  v_final_section_id UUID;
  v_final_mencion_id UUID;
  v_final_grade SMALLINT;
  v_final_status TEXT;
  v_clean_reason TEXT := NULLIF(trim(COALESCE(p_reason, '')), '');
  v_student_tier TEXT;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida'
      USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Control de Estudios o Dirección'
      USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_enr
    FROM public.enrollments
   WHERE id = p_enrollment_id
     AND deleted_at IS NULL
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Matrícula no encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_clean_ced IS NOT NULL THEN
    IF v_clean_ced ~ '^[0-9]{6,9}$' THEN
      v_clean_ced := 'V' || v_clean_ced;
    END IF;
    IF v_clean_ced !~ '^[VEJ][0-9]{6,9}$' THEN
      RAISE EXCEPTION 'Formato de cédula del contacto de emergencia inválido (ej. V-12345678)'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  v_final_status := COALESCE(NULLIF(trim(COALESCE(p_enrollment_status, '')), ''), v_enr.enrollment_status);
  IF v_final_status NOT IN ('pre_enrolled', 'active', 'promoted', 'withdrawn', 'graduated') THEN
    RAISE EXCEPTION 'Estado de matrícula inválido' USING ERRCODE = '22023';
  END IF;

  v_final_section_id := v_enr.section_id;
  v_final_mencion_id := v_enr.mencion_id;
  v_final_grade := v_enr.grade_year;

  IF p_new_section_id IS NOT NULL AND p_new_section_id <> v_enr.section_id THEN
    SELECT s.id, s.school_year_id, s.mencion_id, s.grade_year, s.section_letter, s.capacity, m.name AS mencion_name
      INTO v_target_sec
      FROM public.sections s
      JOIN public.menciones m ON m.id = s.mencion_id
     WHERE s.id = p_new_section_id
       AND s.deleted_at IS NULL
     FOR UPDATE OF s;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'La sección destino no existe' USING ERRCODE = 'P0002';
    END IF;

    IF v_target_sec.school_year_id <> v_enr.school_year_id THEN
      RAISE EXCEPTION 'La sección destino pertenece a otro año escolar' USING ERRCODE = '22023';
    END IF;

    IF v_final_status IN ('active', 'pre_enrolled') THEN
      SELECT COUNT(*)::int
        INTO v_enrolled_in_target
        FROM public.enrollments e
       WHERE e.section_id = v_target_sec.id
         AND e.deleted_at IS NULL
         AND e.enrollment_status IN ('active', 'pre_enrolled');

      IF v_enrolled_in_target >= v_target_sec.capacity THEN
        RAISE EXCEPTION 'La sección destino alcanzó su capacidad máxima de % cupos', v_target_sec.capacity
          USING ERRCODE = '22023';
      END IF;
    END IF;

    v_final_section_id := v_target_sec.id;
    v_final_mencion_id := v_target_sec.mencion_id;
    v_final_grade := v_target_sec.grade_year;
  END IF;

  UPDATE public.enrollments
     SET section_id = v_final_section_id,
         mencion_id = v_final_mencion_id,
         grade_year = v_final_grade,
         enrollment_status = v_final_status,
         emergency_contact_name = NULLIF(trim(COALESCE(p_emergency_contact_name, '')), ''),
         emergency_contact_cedula = v_clean_ced,
         emergency_contact_phone = NULLIF(trim(COALESCE(p_emergency_contact_phone, '')), ''),
         emergency_contact_relationship = NULLIF(trim(COALESCE(p_emergency_contact_relationship, '')), ''),
         updated_at = now()
   WHERE id = v_enr.id;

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
    'enrollments',
    v_enr.id,
    v_enr.id,
    v_actor_id,
    'update',
    jsonb_build_object(
      'section_id', v_enr.section_id,
      'mencion_id', v_enr.mencion_id,
      'grade_year', v_enr.grade_year,
      'enrollment_status', v_enr.enrollment_status
    ),
    jsonb_build_object(
      'section_id', v_final_section_id,
      'mencion_id', v_final_mencion_id,
      'grade_year', v_final_grade,
      'enrollment_status', v_final_status
    ),
    COALESCE(v_clean_reason, 'Actualización de ficha de matrícula desde Control de Estudios')
  );

  IF v_final_section_id <> v_enr.section_id OR v_final_status <> v_enr.enrollment_status THEN
    SELECT access_tier INTO v_student_tier FROM public.users WHERE id = v_enr.student_user_id;

    INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
    VALUES (
      v_enr.student_user_id,
      'request_status',
      CASE
        WHEN v_final_section_id <> v_enr.section_id THEN 'Cambio de sección registrado'
        ELSE 'Actualización de estado de matrícula'
      END,
      CASE
        WHEN v_final_section_id <> v_enr.section_id THEN
          format('Control de Estudios actualizó tu ubicación a %s.º "%s" (%s). Tu horario fue sincronizado.', v_target_sec.grade_year, v_target_sec.section_letter, v_target_sec.mencion_name)
        ELSE
          'Control de Estudios actualizó el estado de tu matrícula escolar.'
      END,
      '/estudiante'
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'enrollmentId', v_enr.id,
    'sectionId', v_final_section_id,
    'enrollmentStatus', v_final_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_actualizar_matricula_estudiante(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_actualizar_matricula_estudiante(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_gestionar_recaudo_estudiante(
  p_student_user_id UUID,
  p_document_type TEXT,
  p_storage_path TEXT DEFAULT 'physical://verified',
  p_verified BOOLEAN DEFAULT true,
  p_delete BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_existing_id UUID;
  v_old_path TEXT;
  v_doc_id UUID;
  v_verified_core_count INTEGER := 0;
  v_clean_path TEXT := NULLIF(trim(COALESCE(p_storage_path, '')), '');
  v_student_tier TEXT;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida'
      USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Control de Estudios o Dirección'
      USING ERRCODE = '42501';
  END IF;

  IF p_student_user_id IS NULL THEN
    RAISE EXCEPTION 'Estudiante inválido' USING ERRCODE = '22023';
  END IF;

  IF p_document_type NOT IN ('cedula', 'birth_certificate', 'grade_certification', 'photo', 'medical_note', 'other') THEN
    RAISE EXCEPTION 'Tipo de recaudo inválido' USING ERRCODE = '22023';
  END IF;

  SELECT id, storage_path
    INTO v_existing_id, v_old_path
    FROM public.student_dossier_documents
   WHERE student_user_id = p_student_user_id
     AND document_type = p_document_type
   ORDER BY created_at DESC
   LIMIT 1;

  IF COALESCE(p_delete, false) THEN
    IF v_existing_id IS NOT NULL THEN
      DELETE FROM public.student_dossier_documents
       WHERE student_user_id = p_student_user_id
         AND document_type = p_document_type;
    END IF;
    RETURN jsonb_build_object('ok', true, 'deleted', true, 'previousStoragePath', v_old_path);
  END IF;

  IF v_clean_path IS NULL THEN
    v_clean_path := 'physical://verified';
  END IF;

  IF v_existing_id IS NOT NULL THEN
    UPDATE public.student_dossier_documents
       SET storage_path = v_clean_path,
           ocr_verified = COALESCE(p_verified, true),
           verified_by = CASE WHEN COALESCE(p_verified, true) THEN v_actor_id ELSE NULL END
     WHERE id = v_existing_id
    RETURNING id INTO v_doc_id;
  ELSE
    INSERT INTO public.student_dossier_documents (
      student_user_id,
      document_type,
      storage_path,
      ocr_verified,
      verified_by
    ) VALUES (
      p_student_user_id,
      p_document_type,
      v_clean_path,
      COALESCE(p_verified, true),
      CASE WHEN COALESCE(p_verified, true) THEN v_actor_id ELSE NULL END
    )
    RETURNING id INTO v_doc_id;
  END IF;

  SELECT COUNT(DISTINCT document_type)::int
    INTO v_verified_core_count
    FROM public.student_dossier_documents
   WHERE student_user_id = p_student_user_id
     AND ocr_verified = true
     AND document_type IN ('cedula', 'birth_certificate', 'grade_certification', 'photo', 'other');

  IF v_verified_core_count >= 5 AND NOT EXISTS (
    SELECT 1
      FROM public.notifications n
     WHERE n.recipient_user_id = p_student_user_id
       AND n.category = 'request_status'
       AND n.title = 'Expediente de recaudos completado'
       AND n.created_at >= now() - interval '1 day'
  ) THEN
    SELECT access_tier INTO v_student_tier FROM public.users WHERE id = p_student_user_id;
    INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
    VALUES (
      p_student_user_id,
      'request_status',
      'Expediente de recaudos completado',
      'Control de Estudios validó los 5 recaudos oficiales de tu inscripción escolar.',
      CASE WHEN v_student_tier = 'provisional_cedula' THEN '/estudiante' ELSE '/estudiante/tramites' END
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'documentId', v_doc_id,
    'storagePath', v_clean_path,
    'previousStoragePath', v_old_path,
    'verifiedCoreCount', v_verified_core_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_gestionar_recaudo_estudiante(UUID, TEXT, TEXT, BOOLEAN, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_gestionar_recaudo_estudiante(UUID, TEXT, TEXT, BOOLEAN, BOOLEAN) TO authenticated, service_role;

-- ============================================================================
-- 3. BLOQUE C · EMISIÓN MASIVA 3-EN-1 DE BOLETINES POR SECCIÓN
-- ============================================================================

CREATE OR REPLACE FUNCTION public.siga_emitir_boletines_seccion(
  p_section_id UUID,
  p_momento_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_sec RECORD;
  v_mom RECORD;
  v_m1_id UUID;
  v_m2_id UUID;
  v_m3_id UUID;
  v_section_avg NUMERIC(5,2);
  v_total_students INTEGER := 0;
  v_st RECORD;
  v_subjects_json JSONB;
  v_pending_json JSONB;
  v_existing_doc RECORD;
  v_code TEXT;
  v_hash TEXT;
  v_doc_id UUID;
  v_payload JSONB;
  v_issued_new_count INTEGER := 0;
  v_reused_count INTEGER := 0;
  v_boletines JSONB := '[]'::jsonb;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida'
      USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['control_estudios', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Control de Estudios o Dirección'
      USING ERRCODE = '42501';
  END IF;

  SELECT s.id, s.school_year_id, s.mencion_id, s.grade_year, s.section_letter,
         m.name AS mencion_name, COALESCE(m.specialty, 'Comercio y Servicios Administrativos') AS specialty,
         sy.name AS school_year_name, sy.code AS school_year_code
    INTO v_sec
    FROM public.sections s
    JOIN public.menciones m ON m.id = s.mencion_id
    JOIN public.school_years sy ON sy.id = s.school_year_id
   WHERE s.id = p_section_id
     AND s.deleted_at IS NULL
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sección no encontrada' USING ERRCODE = 'P0002';
  END IF;

  SELECT id, school_year_id, moment_number, name, start_date, end_date, status
    INTO v_mom
    FROM public.momentos
   WHERE id = p_momento_id
   LIMIT 1;

  IF NOT FOUND OR v_mom.school_year_id <> v_sec.school_year_id THEN
    RAISE EXCEPTION 'El momento pedagógico no corresponde al año escolar de la sección'
      USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(p_section_id::text || ':' || p_momento_id::text));

  SELECT id INTO v_m1_id FROM public.momentos WHERE school_year_id = v_sec.school_year_id AND moment_number = 1 LIMIT 1;
  SELECT id INTO v_m2_id FROM public.momentos WHERE school_year_id = v_sec.school_year_id AND moment_number = 2 LIMIT 1;
  SELECT id INTO v_m3_id FROM public.momentos WHERE school_year_id = v_sec.school_year_id AND moment_number = 3 LIMIT 1;

  -- Promedio general de la sección en este momento y total de estudiantes activos
  WITH student_avgs AS (
    SELECT e.id AS enrollment_id,
           ROUND(AVG(mfg.final_numeric)::numeric, 2) AS avg_mom
      FROM public.enrollments e
      LEFT JOIN public.moment_final_grades mfg
        ON mfg.enrollment_id = e.id
       AND mfg.momento_id = p_momento_id
       AND mfg.final_numeric IS NOT NULL
     WHERE e.section_id = p_section_id
       AND e.deleted_at IS NULL
       AND e.enrollment_status = 'active'
     GROUP BY e.id
  )
  SELECT COUNT(*)::int,
         ROUND(AVG(avg_mom)::numeric, 2)
    INTO v_total_students, v_section_avg
    FROM student_avgs;

  IF v_total_students = 0 THEN
    RAISE EXCEPTION 'No hay estudiantes activos inscritos en esta sección para emitir boletines'
      USING ERRCODE = '22023';
  END IF;

  FOR v_st IN
    WITH student_base AS (
      SELECT e.id AS enrollment_id,
             e.student_user_id,
             u.first_name,
             u.last_name,
             u.cedula,
             u.access_tier,
             ROUND(AVG(mfg.final_numeric)::numeric, 2) AS avg_mom
        FROM public.enrollments e
        JOIN public.users u ON u.id = e.student_user_id AND u.deleted_at IS NULL
        LEFT JOIN public.moment_final_grades mfg
          ON mfg.enrollment_id = e.id
         AND mfg.momento_id = p_momento_id
         AND mfg.final_numeric IS NOT NULL
       WHERE e.section_id = p_section_id
         AND e.deleted_at IS NULL
         AND e.enrollment_status = 'active'
       GROUP BY e.id, e.student_user_id, u.first_name, u.last_name, u.cedula, u.access_tier
    ),
    ranked AS (
      SELECT sb.*,
             CASE
               WHEN sb.avg_mom IS NOT NULL THEN RANK() OVER (ORDER BY sb.avg_mom DESC NULLS LAST)::int
               ELSE NULL
             END AS section_rank
        FROM student_base sb
    )
    SELECT * FROM ranked
     ORDER BY last_name ASC, first_name ASC
  LOOP
    -- Construir filas de asignaturas (pensum oficial de la mención y año)
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'subjectCode', sub.code,
          'subjectName', sub.name,
          'gradingScale', sub.grading_scale,
          'absences', COALESCE(att.abs_count, 0),
          'm1Numeric', g1.final_numeric,
          'm1Literal', g1.final_literal,
          'm2Numeric', g2.final_numeric,
          'm2Literal', g2.final_literal,
          'm3Numeric', g3.final_numeric,
          'm3Literal', g3.final_literal,
          'defNumeric', CASE
            WHEN g1.final_numeric IS NOT NULL OR g2.final_numeric IS NOT NULL OR g3.final_numeric IS NOT NULL
            THEN ROUND(
              (
                COALESCE(g1.final_numeric, 0)::numeric +
                COALESCE(g2.final_numeric, 0)::numeric +
                COALESCE(g3.final_numeric, 0)::numeric
              ) / NULLIF(
                (CASE WHEN g1.final_numeric IS NOT NULL THEN 1 ELSE 0 END) +
                (CASE WHEN g2.final_numeric IS NOT NULL THEN 1 ELSE 0 END) +
                (CASE WHEN g3.final_numeric IS NOT NULL THEN 1 ELSE 0 END),
                0
              )
            )::int
            ELSE NULL
          END,
          'defLiteral', COALESCE(g3.final_literal, g2.final_literal, g1.final_literal),
          'observation', COALESCE(
            NULLIF(trim(COALESCE(
              CASE v_mom.moment_number
                WHEN 1 THEN g1.qualitative_observation
                WHEN 2 THEN g2.qualitative_observation
                ELSE g3.qualitative_observation
              END,
              ''
            )), ''),
            ''
          )
        )
        ORDER BY cs.display_order ASC, sub.name ASC
      ),
      '[]'::jsonb
    )
    INTO v_subjects_json
    FROM public.curriculum_subjects cs
    JOIN public.subjects sub ON sub.id = cs.subject_id
    LEFT JOIN public.moment_final_grades g1
      ON g1.enrollment_id = v_st.enrollment_id AND g1.curriculum_subject_id = cs.id AND g1.momento_id = v_m1_id
    LEFT JOIN public.moment_final_grades g2
      ON g2.enrollment_id = v_st.enrollment_id AND g2.curriculum_subject_id = cs.id AND g2.momento_id = v_m2_id
    LEFT JOIN public.moment_final_grades g3
      ON g3.enrollment_id = v_st.enrollment_id AND g3.curriculum_subject_id = cs.id AND g3.momento_id = v_m3_id
    LEFT JOIN LATERAL (
      SELECT COUNT(*)::int AS abs_count
        FROM public.attendance_records ar
        JOIN public.attendance_sessions ats ON ats.id = ar.attendance_session_id
        JOIN public.teacher_assignments ta ON ta.id = ats.teacher_assignment_id
       WHERE ar.enrollment_id = v_st.enrollment_id
         AND ar.status = 'absent'
         AND ats.momento_id = p_momento_id
         AND ta.curriculum_subject_id = cs.id
    ) att ON true
   WHERE cs.mencion_id = v_sec.mencion_id
     AND cs.grade_year = v_sec.grade_year
     AND cs.is_active = true;

    -- Materias pendientes del estudiante en este año escolar (máximo intento)
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'subjectName', p_row.subject_name,
          'attemptNumber', p_row.attempt_number,
          'finalNumeric', p_row.final_numeric,
          'passed', p_row.passed
        )
      ),
      '[]'::jsonb
    )
    INTO v_pending_json
    FROM (
      SELECT DISTINCT ON (psa.curriculum_subject_id)
             sub.name AS subject_name,
             psa.attempt_number,
             psa.final_numeric,
             psa.passed
        FROM public.pending_subject_attempts psa
        JOIN public.curriculum_subjects cs ON cs.id = psa.curriculum_subject_id
        JOIN public.subjects sub ON sub.id = cs.subject_id
       WHERE psa.student_user_id = v_st.student_user_id
         AND psa.school_year_id = v_sec.school_year_id
       ORDER BY psa.curriculum_subject_id, psa.attempt_number DESC
    ) p_row;

    v_payload := jsonb_strip_nulls(
      jsonb_build_object(
        'estudiante', trim(v_st.last_name || ', ' || v_st.first_name),
        'institucion', 'E.T.C. "Andrés Bello"',
        'codigo_dea', 'OD01340701',
        'periodo_escolar', v_sec.school_year_name,
        'anio_escolar', v_sec.grade_year::text || '.º Año',
        'mencion', v_sec.mencion_name,
        'especialidad', v_sec.specialty,
        'seccion', v_sec.section_letter,
        'section_id', p_section_id::text,
        'momento_id', p_momento_id::text,
        'momento_numero', v_mom.moment_number,
        'momento_nombre', v_mom.name,
        'promedio_momento', v_st.avg_mom,
        'posicion_seccion', v_st.section_rank,
        'total_estudiantes_seccion', v_total_students,
        'promedio_seccion', v_section_avg,
        'origen_emision', 'Emisión masiva de Boletines por Control de Estudios'
      )
    );

    SELECT od.id, od.verification_code
      INTO v_existing_doc
      FROM public.official_documents od
     WHERE od.student_user_id = v_st.student_user_id
       AND od.document_type = 'boletin_momento'
       AND od.status = 'valid'
       AND od.payload_snapshot->>'momento_id' = p_momento_id::text
       AND od.payload_snapshot->>'section_id' = p_section_id::text
     ORDER BY od.issued_at DESC
     LIMIT 1;

    IF v_existing_doc.id IS NOT NULL THEN
      v_doc_id := v_existing_doc.id;
      v_code := v_existing_doc.verification_code;

      UPDATE public.official_documents
         SET payload_snapshot = v_payload,
             issued_by = v_actor_id
       WHERE id = v_doc_id;

      v_reused_count := v_reused_count + 1;
    ELSE
      v_code := 'SIGA-BOL-' || upper(encode(extensions.gen_random_bytes(4), 'hex'));
      v_hash := encode(
        extensions.digest(
          convert_to(
            v_code || '|boletin_momento|' || v_st.student_user_id::text || '|' || v_payload::text || '|' || extract(epoch FROM now())::text,
            'UTF8'
          ),
          'sha256'
        ),
        'hex'
      );

      INSERT INTO public.official_documents (
        verification_code,
        document_hash,
        document_type,
        student_user_id,
        issued_by,
        payload_snapshot,
        status
      ) VALUES (
        v_code,
        v_hash,
        'boletin_momento',
        v_st.student_user_id,
        v_actor_id,
        v_payload,
        'valid'
      )
      RETURNING id INTO v_doc_id;

      INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
      VALUES (
        v_st.student_user_id,
        'academic_grade',
        format('Boletín oficial disponible · %s', v_mom.name),
        format('Control de Estudios emitió tu boletín de calificaciones (%s) verificable por código QR.', v_code),
        CASE WHEN v_st.access_tier = 'provisional_cedula' THEN '/estudiante' ELSE '/estudiante/tramites' END
      );

      v_issued_new_count := v_issued_new_count + 1;
    END IF;

    v_boletines := v_boletines || jsonb_build_array(
      jsonb_build_object(
        'documentId', v_doc_id,
        'verificationCode', v_code,
        'studentUserId', v_st.student_user_id,
        'firstName', v_st.first_name,
        'lastName', v_st.last_name,
        'cedula', v_st.cedula,
        'studentAverage', v_st.avg_mom,
        'sectionRank', v_st.section_rank,
        'subjects', v_subjects_json,
        'pendingSubjects', v_pending_json
      )
    );
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'sectionId', p_section_id,
    'schoolYearName', v_sec.school_year_name,
    'mencionName', v_sec.mencion_name,
    'specialty', v_sec.specialty,
    'gradeYear', v_sec.grade_year,
    'sectionLetter', v_sec.section_letter,
    'momentoId', p_momento_id,
    'momentoNumber', v_mom.moment_number,
    'momentoName', v_mom.name,
    'totalStudents', v_total_students,
    'sectionAverage', v_section_avg,
    'issuedNewCount', v_issued_new_count,
    'reusedCount', v_reused_count,
    'issuedAt', now(),
    'boletines', v_boletines
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_emitir_boletines_seccion(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_emitir_boletines_seccion(UUID, UUID) TO authenticated, service_role;

-- ============================================================================
-- 4. BLOQUE E · PUENTE ANALÍTICA BI -> ORIENTACIÓN (orientation_referrals)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.orientation_referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_year_id UUID NOT NULL REFERENCES public.school_years(id) ON DELETE RESTRICT,
  student_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  enrollment_id UUID REFERENCES public.enrollments(id) ON DELETE SET NULL,
  referred_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  source TEXT NOT NULL DEFAULT 'analytics_risk' CHECK (
    source IN ('analytics_risk', 'coordination', 'administration')
  ),
  risk_level TEXT NOT NULL DEFAULT 'medium' CHECK (
    risk_level IN ('low', 'medium', 'high')
  ),
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) BETWEEN 8 AND 600),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'accepted', 'dismissed')
  ),
  orientation_record_id UUID REFERENCES public.orientation_records(id) ON DELETE SET NULL,
  handled_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  handled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orientation_referrals_sy_status
  ON public.orientation_referrals(school_year_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orientation_referrals_student
  ON public.orientation_referrals(student_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orientation_referrals_referred_by
  ON public.orientation_referrals(referred_by);

ALTER TABLE public.orientation_referrals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pol_orientation_referrals_select ON public.orientation_referrals;
CREATE POLICY pol_orientation_referrals_select ON public.orientation_referrals
  FOR SELECT TO authenticated
  USING ((select siga_internal.has_any_role(ARRAY['orientacion', 'direccion'])));

DROP POLICY IF EXISTS pol_orientation_referrals_update ON public.orientation_referrals;
CREATE POLICY pol_orientation_referrals_update ON public.orientation_referrals
  FOR UPDATE TO authenticated
  USING ((select siga_internal.has_any_role(ARRAY['orientacion', 'direccion'])))
  WITH CHECK ((select siga_internal.has_any_role(ARRAY['orientacion', 'direccion'])));

REVOKE ALL ON TABLE public.orientation_referrals FROM PUBLIC, anon;
GRANT SELECT, UPDATE ON TABLE public.orientation_referrals TO authenticated;
GRANT ALL ON TABLE public.orientation_referrals TO service_role;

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

  IF NOT siga_internal.has_any_role(ARRAY['direccion', 'control_estudios', 'coordinador_mencion', 'orientacion']) THEN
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
    school_year_id,
    student_user_id,
    enrollment_id,
    referred_by,
    source,
    risk_level,
    reason,
    status
  ) VALUES (
    v_sy_id,
    p_student_user_id,
    v_enr.id,
    v_actor_id,
    v_clean_source,
    v_clean_risk,
    v_clean_reason,
    'pending'
  )
  RETURNING id INTO v_ref_id;

  -- Notificar al equipo activo de Orientación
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

CREATE OR REPLACE FUNCTION public.siga_resolver_derivacion_orientacion(
  p_referral_id UUID,
  p_status TEXT,
  p_orientation_record_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: sesión institucional verificada requerida'
      USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['orientacion', 'direccion']) THEN
    RAISE EXCEPTION 'Acceso denegado: solo Orientación o Dirección gestionan derivaciones'
      USING ERRCODE = '42501';
  END IF;

  IF p_status NOT IN ('accepted', 'dismissed') THEN
    RAISE EXCEPTION 'Estado de resolución inválido' USING ERRCODE = '22023';
  END IF;

  UPDATE public.orientation_referrals
     SET status = p_status,
         orientation_record_id = COALESCE(p_orientation_record_id, orientation_record_id),
         handled_by = v_actor_id,
         handled_at = now()
   WHERE id = p_referral_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Derivación no encontrada' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object('ok', true, 'referralId', p_referral_id, 'status', p_status);
END;
$$;

REVOKE ALL ON FUNCTION public.siga_resolver_derivacion_orientacion(UUID, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_resolver_derivacion_orientacion(UUID, TEXT, UUID) TO authenticated, service_role;

-- ============================================================================
-- 5. BLOQUE F · EMISIÓN MASIVA DE CARTAS QR DE PASANTÍAS (6.º AÑO)
-- ============================================================================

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

  IF NOT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'direccion', 'control_estudios']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Coordinación de Pasantías o Dirección'
      USING ERRCODE = '42501';
  END IF;

  IF p_document_type NOT IN ('carta_postulacion_pasantia', 'carta_aceptacion_pasantia') THEN
    RAISE EXCEPTION 'Tipo de carta inválido' USING ERRCODE = '22023';
  END IF;

  IF p_placement_ids IS NULL OR COALESCE(array_length(p_placement_ids, 1), 0) < 1 OR array_length(p_placement_ids, 1) > 80 THEN
    RAISE EXCEPTION 'Selecciona entre 1 y 80 ubicaciones de pasantía para emitir en lote'
      USING ERRCODE = '22023';
  END IF;

  FOREACH v_pid IN ARRAY p_placement_ids
  LOOP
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
     WHERE ip.id = v_pid;

    IF NOT FOUND THEN
      CONTINUE;
    END IF;

    SELECT od.id, od.verification_code
      INTO v_existing
      FROM public.official_documents od
     WHERE od.student_user_id = v_info.student_user_id
       AND od.document_type = p_document_type
       AND od.status = 'valid'
       AND od.payload_snapshot->>'placement_id' = v_info.id::text
     ORDER BY od.issued_at DESC
     LIMIT 1;

    IF v_existing.id IS NOT NULL THEN
      v_doc_id := v_existing.id;
      v_code := v_existing.verification_code;
      v_reused_count := v_reused_count + 1;
    ELSE
      v_code := 'SIGA-PAS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
      v_payload := jsonb_build_object(
        'placement_id', v_info.id,
        'student_name', v_info.first_name || ' ' || v_info.last_name,
        'estudiante', v_info.first_name || ' ' || v_info.last_name,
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

      INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
      VALUES (
        v_info.student_user_id,
        'pasantias',
        CASE WHEN p_document_type = 'carta_postulacion_pasantia' THEN 'Carta de Postulación emitida' ELSE 'Carta de Aceptación emitida' END,
        format('Coordinación de Pasantías emitió tu carta oficial (%s) para %s.', v_code, v_info.business_name),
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

NOTIFY pgrst, 'reload schema';
