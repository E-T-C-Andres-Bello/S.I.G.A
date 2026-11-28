-- ============================================================================
-- S.I.G.A. — Migración 00028: Endurecimiento Integral de Seguridad y Rendimiento
-- (100 % DDL pura — cero INSERT/UPDATE/DELETE de datos, catálogos ni credenciales)
-- Motor: Neon Serverless PostgreSQL 17/18+ | Código DEA: OD01340701
--
-- Remediaciones incluidas:
--   1. Corrige escalada `current_user` en `SECURITY DEFINER` (`siga_finish_*_ai_usage`,
--      `guard_users_self_update`, `guard_notifications_self_update`) y revoca
--      `EXECUTE` de `siga_finish_*_ai_usage` al rol `authenticated`.
--   2. Cierra IDOR entre secciones en `siga_registrar_nota` y `siga_sync_attendance_batch`.
--   3. Revoca escrituras directas (`INSERT/UPDATE/DELETE`) de `authenticated` en
--      `student_requests` y `student_portfolios` (forzando RPCs auditados), acota
--      `pol_teacher_absences_update` por mención y protege columnas administrativas
--      en `assignment_submissions` e `internship_reports`.
--   4. Hace atómica la verificación de tickets IA (`status = 'processing'`) en
--      `bulletin_ai_usage_logs` y `portfolio_ai_usage_logs` (anti-replay).
--   5. Endurece `siga_get_analytics_bi_overview` (`SET search_path = pg_catalog, public`),
--      elimina el producto cartesiano de `cdceMatrix`, corrige `ORDER BY ... LIMIT 50`
--      en `scored_students` y reemplaza `LATERAL` por CTEs pre-agregados.
--   6. Endurece `siga_verificar_duplicado_entrega` (valida pertenencia al curso) y
--      `siga_submit_exam_attempt` (`vc.is_published`, advisory lock, `grade_audit_logs`).
--   7. Optimiza `can_view_school_announcement` / `siga_get_school_announcements`,
--      crea 2 índices compuestos faltantes en `enrollments` y elimina 5 redundantes.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CORREGIR `SECURITY DEFINER` + `current_user` Y TICKETS IA ATÓMICOS
-- ----------------------------------------------------------------------------

-- 1.1 Ampliar CHECK de estado para soportar `'processing'` de forma idempotente
DO $$
DECLARE
  v_con RECORD;
BEGIN
  FOR v_con IN
    SELECT conname
      FROM pg_catalog.pg_constraint
     WHERE conrelid = 'public.bulletin_ai_usage_logs'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) ILIKE '%pending%'
       AND pg_get_constraintdef(oid) ILIKE '%completed%'
  LOOP
    EXECUTE format('ALTER TABLE public.bulletin_ai_usage_logs DROP CONSTRAINT IF EXISTS %I', v_con.conname);
  END LOOP;

  ALTER TABLE public.bulletin_ai_usage_logs
    ADD CONSTRAINT chk_bulletin_ai_usage_status
    CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'timeout'));

  FOR v_con IN
    SELECT conname
      FROM pg_catalog.pg_constraint
     WHERE conrelid = 'public.portfolio_ai_usage_logs'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) ILIKE '%pending%'
       AND pg_get_constraintdef(oid) ILIKE '%completed%'
  LOOP
    EXECUTE format('ALTER TABLE public.portfolio_ai_usage_logs DROP CONSTRAINT IF EXISTS %I', v_con.conname);
  END LOOP;

  ALTER TABLE public.portfolio_ai_usage_logs
    ADD CONSTRAINT chk_portfolio_ai_usage_status
    CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'timeout'));
END
$$;

-- 1.2 Cuota y ciclo de vida atómico del Asistente Editorial de Cartelera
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
    siga_internal.has_any_role(
      ARRAY['direccion', 'control_estudios', 'coordinador_pasantias']
    )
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
    user_id,
    department_label,
    request_mode,
    status
  )
  VALUES (
    v_actor_id,
    v_department_label,
    v_safe_mode,
    'pending'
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

REVOKE EXECUTE ON FUNCTION public.siga_consume_bulletin_ai_quota(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_consume_bulletin_ai_quota(TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_service_verify_bulletin_ai_ticket(
  p_usage_log_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_row RECORD;
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Operación exclusiva del servicio interno' USING ERRCODE = '42501';
  END IF;

  IF p_usage_log_id IS NULL THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'missing_ticket');
  END IF;

  -- Reclamo atómico: evita replay concurrente del mismo ticket pendiente
  UPDATE public.bulletin_ai_usage_logs
     SET status = 'processing'
   WHERE id = p_usage_log_id
     AND status = 'pending'
     AND created_at >= now() - interval '2 minutes'
  RETURNING id, department_label, request_mode
    INTO v_row;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'invalid_or_expired_ticket');
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'usage_log_id', v_row.id,
    'department_label', v_row.department_label,
    'request_mode', v_row.request_mode
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_service_verify_bulletin_ai_ticket(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.siga_service_verify_bulletin_ai_ticket(UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.siga_finish_bulletin_ai_usage(
  p_usage_log_id UUID,
  p_status TEXT,
  p_latency_ms INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_safe_status TEXT := CASE
    WHEN p_status IN ('completed', 'failed', 'timeout') THEN p_status
    ELSE 'failed'
  END;
  v_safe_latency INTEGER := CASE
    WHEN p_latency_ms IS NULL THEN NULL
    ELSE LEAST(GREATEST(p_latency_ms, 0), 120000)
  END;
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Operación exclusiva del servicio interno' USING ERRCODE = '42501';
  END IF;

  IF p_usage_log_id IS NULL THEN
    RAISE EXCEPTION 'Identificador de uso requerido' USING ERRCODE = '22023';
  END IF;

  UPDATE public.bulletin_ai_usage_logs
     SET status = v_safe_status,
         latency_ms = v_safe_latency,
         completed_at = now()
   WHERE id = p_usage_log_id
     AND status IN ('pending', 'processing');

  RETURN jsonb_build_object(
    'success', true,
    'usage_log_id', p_usage_log_id,
    'status', v_safe_status
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_finish_bulletin_ai_usage(UUID, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.siga_finish_bulletin_ai_usage(UUID, TEXT, INTEGER) TO service_role;

-- 1.3 Cuota y ciclo de vida atómico del Coach IA de Portafolio
CREATE OR REPLACE FUNCTION public.siga_consume_portfolio_ai_quota(
  p_request_mode TEXT DEFAULT 'coach'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_access_tier TEXT;
  v_safe_mode TEXT := CASE
    WHEN p_request_mode IN ('coach', 'import_pdf') THEN p_request_mode
    ELSE 'coach'
  END;
  v_limit CONSTANT INTEGER := 20;
  v_used INTEGER := 0;
  v_oldest TIMESTAMPTZ;
  v_retry_after INTEGER := 60;
  v_usage_id UUID;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Sesión institucional requerida' USING ERRCODE = '42501';
  END IF;

  SELECT u.access_tier::text
    INTO v_access_tier
    FROM public.users u
   WHERE u.id = v_actor_id
     AND u.is_active = true
     AND u.deleted_at IS NULL
   LIMIT 1;

  IF v_access_tier IS DISTINCT FROM 'verified_workspace' THEN
    RAISE EXCEPTION 'Necesitas tu cuenta institucional activa para usar el Coach de Portafolio'
      USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['estudiante', 'direccion']) THEN
    RAISE EXCEPTION 'Solo estudiantes pueden usar el Coach de Portafolio'
      USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('portfolio_ai_quota:' || v_actor_id::text));

  SELECT count(*)::INTEGER, min(l.created_at)
    INTO v_used, v_oldest
    FROM public.portfolio_ai_usage_logs l
   WHERE l.user_id = v_actor_id
     AND l.created_at >= now() - interval '1 hour'
     AND l.status IN ('pending', 'processing', 'completed');

  IF v_used >= v_limit THEN
    IF v_oldest IS NOT NULL THEN
      v_retry_after := GREATEST(
        60,
        CEIL(EXTRACT(EPOCH FROM ((v_oldest + interval '1 hour') - now())))::INTEGER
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

  INSERT INTO public.portfolio_ai_usage_logs (
    user_id,
    request_mode,
    status
  )
  VALUES (
    v_actor_id,
    v_safe_mode,
    'pending'
  )
  RETURNING id INTO v_usage_id;

  RETURN jsonb_build_object(
    'allowed', true,
    'usage_log_id', v_usage_id,
    'used_last_hour', v_used + 1,
    'limit_per_hour', v_limit,
    'remaining', GREATEST(0, v_limit - (v_used + 1))
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_consume_portfolio_ai_quota(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_consume_portfolio_ai_quota(TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_service_verify_portfolio_ai_ticket(
  p_usage_log_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_row RECORD;
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Operación exclusiva del servicio interno' USING ERRCODE = '42501';
  END IF;

  IF p_usage_log_id IS NULL THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'missing_ticket');
  END IF;

  UPDATE public.portfolio_ai_usage_logs
     SET status = 'processing'
   WHERE id = p_usage_log_id
     AND status = 'pending'
     AND created_at >= now() - interval '3 minutes'
  RETURNING id, request_mode
    INTO v_row;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'invalid_or_expired_ticket');
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'usage_log_id', v_row.id,
    'request_mode', v_row.request_mode
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_service_verify_portfolio_ai_ticket(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.siga_service_verify_portfolio_ai_ticket(UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.siga_finish_portfolio_ai_usage(
  p_usage_log_id UUID,
  p_status TEXT,
  p_latency_ms INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_safe_status TEXT := CASE
    WHEN p_status IN ('completed', 'failed', 'timeout') THEN p_status
    ELSE 'failed'
  END;
  v_safe_latency INTEGER := CASE
    WHEN p_latency_ms IS NULL THEN NULL
    ELSE LEAST(GREATEST(p_latency_ms, 0), 120000)
  END;
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Operación exclusiva del servicio interno' USING ERRCODE = '42501';
  END IF;

  IF p_usage_log_id IS NULL THEN
    RAISE EXCEPTION 'Identificador de uso requerido' USING ERRCODE = '22023';
  END IF;

  UPDATE public.portfolio_ai_usage_logs
     SET status = v_safe_status,
         latency_ms = v_safe_latency,
         completed_at = now()
   WHERE id = p_usage_log_id
     AND status IN ('pending', 'processing');

  RETURN jsonb_build_object(
    'success', true,
    'usage_log_id', p_usage_log_id,
    'status', v_safe_status
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_finish_portfolio_ai_usage(UUID, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.siga_finish_portfolio_ai_usage(UUID, TEXT, INTEGER) TO service_role;

-- 1.4 Eliminar `current_user IN ('postgres', ...)` en triggers SECURITY DEFINER
CREATE OR REPLACE FUNCTION siga_internal.guard_users_self_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role'
     OR COALESCE((auth.jwt() ->> 'role'), '') = 'service_role'
     OR COALESCE(current_setting('siga.internal_rpc', true), '') = '1'
     OR siga_internal.has_any_role(ARRAY['direccion', 'control_estudios']) THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
     OR NEW.cedula IS DISTINCT FROM OLD.cedula
     OR NEW.first_name IS DISTINCT FROM OLD.first_name
     OR NEW.last_name IS DISTINCT FROM OLD.last_name
     OR NEW.institutional_email IS DISTINCT FROM OLD.institutional_email
     OR NEW.access_tier IS DISTINCT FROM OLD.access_tier
     OR NEW.workspace_verified_at IS DISTINCT FROM OLD.workspace_verified_at
     OR NEW.avatar_webp_url IS DISTINCT FROM OLD.avatar_webp_url
     OR NEW.qr_token_secret IS DISTINCT FROM OLD.qr_token_secret
     OR NEW.is_active IS DISTINCT FROM OLD.is_active
     OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
    RAISE EXCEPTION 'Solo Control de Estudios o Dirección puede modificar atributos de identidad o nivel de acceso'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION siga_internal.guard_users_self_update() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION siga_internal.guard_users_self_update() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION siga_internal.guard_notifications_self_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role'
     OR COALESCE((auth.jwt() ->> 'role'), '') = 'service_role'
     OR COALESCE(current_setting('siga.internal_rpc', true), '') = '1'
     OR siga_internal.has_any_role(ARRAY['direccion']) THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.recipient_user_id IS DISTINCT FROM OLD.recipient_user_id
     OR NEW.category IS DISTINCT FROM OLD.category
     OR NEW.title IS DISTINCT FROM OLD.title
     OR NEW.body IS DISTINCT FROM OLD.body
     OR NEW.action_url IS DISTINCT FROM OLD.action_url
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Solo se permite actualizar el estado de lectura de tus notificaciones'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.is_read = true AND NEW.read_at IS NULL THEN
    NEW.read_at := now();
  ELSIF NEW.is_read = false THEN
    NEW.read_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION siga_internal.guard_notifications_self_update() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION siga_internal.guard_notifications_self_update() TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. CERRAR IDOR ENTRE SECCIONES EN `siga_registrar_nota` Y `siga_sync_attendance_batch`
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.siga_registrar_nota(
  p_evaluation_item_id UUID,
  p_enrollment_id UUID,
  p_numeric_score NUMERIC DEFAULT NULL,
  p_literal_grade TEXT DEFAULT NULL,
  p_source TEXT DEFAULT 'manual',
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_plan_id UUID;
  v_assignment_id UUID;
  v_section_id UUID;
  v_school_year_id UUID;
  v_momento_id UUID;
  v_moment_status TEXT;
  v_open_at TIMESTAMPTZ;
  v_close_at TIMESTAMPTZ;
  v_curr_subject_id UUID;
  v_grading_scale TEXT;
  v_prev_score JSONB;
  v_score_id UUID;
  v_weighted_avg NUMERIC(5,2);
  v_final_numeric SMALLINT;
  v_reopened_until TIMESTAMPTZ;
  v_ip_hash TEXT := siga_internal.current_request_ip_hash();
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Sesión institucional requerida' USING ERRCODE = '42501';
  END IF;

  SELECT ei.evaluation_plan_id,
         ep.teacher_assignment_id,
         ta.section_id,
         ta.school_year_id,
         ep.momento_id,
         m.status,
         m.grade_entry_open_at,
         m.grade_entry_close_at,
         ta.curriculum_subject_id,
         s.grading_scale
    INTO v_plan_id,
         v_assignment_id,
         v_section_id,
         v_school_year_id,
         v_momento_id,
         v_moment_status,
         v_open_at,
         v_close_at,
         v_curr_subject_id,
         v_grading_scale
    FROM public.evaluation_items ei
    JOIN public.evaluation_plans ep ON ep.id = ei.evaluation_plan_id
    JOIN public.momentos m ON m.id = ep.momento_id
    JOIN public.teacher_assignments ta ON ta.id = ep.teacher_assignment_id
    JOIN public.curriculum_subjects cs ON cs.id = ta.curriculum_subject_id
    JOIN public.subjects s ON s.id = cs.subject_id
   WHERE ei.id = p_evaluation_item_id;

  IF v_assignment_id IS NULL THEN
    RAISE EXCEPTION 'Ítem de evaluación inexistente' USING ERRCODE = 'P0002';
  END IF;

  IF NOT (
    siga_internal.teaches_assignment(v_assignment_id)
    OR siga_internal.has_any_role(ARRAY['control_estudios', 'direccion'])
  ) THEN
    RAISE EXCEPTION 'No autorizado para calificar esta sección' USING ERRCODE = '42501';
  END IF;

  -- Validar pertenencia real de la matrícula a la sección y período de la asignación
  IF NOT EXISTS (
    SELECT 1
      FROM public.enrollments e
     WHERE e.id = p_enrollment_id
       AND e.section_id = v_section_id
       AND e.school_year_id = v_school_year_id
       AND e.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'La matrícula indicada no pertenece a la sección de esta asignatura'
      USING ERRCODE = '42501';
  END IF;

  SELECT mfg.reopened_until
    INTO v_reopened_until
    FROM public.moment_final_grades mfg
   WHERE mfg.enrollment_id = p_enrollment_id
     AND mfg.curriculum_subject_id = v_curr_subject_id
     AND mfg.momento_id = v_momento_id;

  IF (
    v_moment_status <> 'open'
    OR (v_open_at IS NOT NULL AND now() < v_open_at)
    OR (v_close_at IS NOT NULL AND now() > v_close_at)
  ) AND NOT (
    siga_internal.has_any_role(ARRAY['control_estudios', 'direccion'])
    OR (v_reopened_until IS NOT NULL AND v_reopened_until > now())
  ) THEN
    RAISE EXCEPTION 'La ventana de carga de notas para este Momento Pedagógico se encuentra cerrada'
      USING ERRCODE = '42501';
  END IF;

  IF v_grading_scale = 'NUMERIC_1_20' THEN
    IF p_numeric_score IS NULL OR p_numeric_score < 1 OR p_numeric_score > 20 THEN
      RAISE EXCEPTION 'Calificación fuera de rango reglamentario MPPE (1-20)' USING ERRCODE = '22023';
    END IF;
  ELSE
    IF p_literal_grade IS NULL OR p_literal_grade NOT IN ('A', 'B', 'C', 'D', 'E') THEN
      RAISE EXCEPTION 'Literal fuera de rango reglamentario MPPE (A-E)' USING ERRCODE = '22023';
    END IF;
  END IF;

  SELECT jsonb_build_object('numeric_score', ss.numeric_score, 'literal_grade', ss.literal_grade)
    INTO v_prev_score
    FROM public.student_scores ss
   WHERE ss.evaluation_item_id = p_evaluation_item_id
     AND ss.enrollment_id = p_enrollment_id
     AND ss.deleted_at IS NULL;

  INSERT INTO public.student_scores (
    evaluation_item_id, enrollment_id, numeric_score, literal_grade, source, recorded_by
  )
  VALUES (
    p_evaluation_item_id, p_enrollment_id, p_numeric_score, p_literal_grade, COALESCE(p_source, 'manual'), v_actor_id
  )
  ON CONFLICT (evaluation_item_id, enrollment_id) WHERE deleted_at IS NULL
  DO UPDATE SET
    numeric_score = EXCLUDED.numeric_score,
    literal_grade = EXCLUDED.literal_grade,
    source = EXCLUDED.source,
    recorded_by = EXCLUDED.recorded_by,
    updated_at = now()
  RETURNING id INTO v_score_id;

  INSERT INTO public.grade_audit_logs (
    target_table,
    target_record_id,
    enrollment_id,
    actor_user_id,
    action,
    previous_value,
    new_value,
    reason,
    ip_hash
  )
  VALUES (
    'student_scores',
    v_score_id,
    p_enrollment_id,
    v_actor_id,
    CASE WHEN v_prev_score IS NULL THEN 'insert' ELSE 'update' END,
    v_prev_score,
    jsonb_build_object(
      'numeric_score', p_numeric_score,
      'literal_grade', p_literal_grade,
      'source', p_source,
      'recorded_at', now()
    ),
    p_reason,
    v_ip_hash
  );

  IF v_grading_scale = 'NUMERIC_1_20' THEN
    SELECT ROUND(SUM(COALESCE(ss.numeric_score, 0) * ei.weight_percent / 100.0), 2)
      INTO v_weighted_avg
      FROM public.evaluation_items ei
      LEFT JOIN public.student_scores ss
        ON ss.evaluation_item_id = ei.id
       AND ss.enrollment_id = p_enrollment_id
       AND ss.deleted_at IS NULL
     WHERE ei.evaluation_plan_id = v_plan_id;

    v_final_numeric := GREATEST(1, LEAST(20, ROUND(COALESCE(v_weighted_avg, 1))::SMALLINT));

    INSERT INTO public.moment_final_grades (
      enrollment_id, curriculum_subject_id, momento_id, raw_weighted_avg, final_numeric, approved_by
    )
    VALUES (
      p_enrollment_id, v_curr_subject_id, v_momento_id, v_weighted_avg, v_final_numeric, v_actor_id
    )
    ON CONFLICT (enrollment_id, curriculum_subject_id, momento_id)
    DO UPDATE SET
      raw_weighted_avg = EXCLUDED.raw_weighted_avg,
      final_numeric = EXCLUDED.final_numeric,
      approved_by = EXCLUDED.approved_by,
      updated_at = now();
  ELSE
    INSERT INTO public.moment_final_grades (
      enrollment_id, curriculum_subject_id, momento_id, final_literal, approved_by
    )
    VALUES (
      p_enrollment_id, v_curr_subject_id, v_momento_id, p_literal_grade, v_actor_id
    )
    ON CONFLICT (enrollment_id, curriculum_subject_id, momento_id)
    DO UPDATE SET
      final_literal = EXCLUDED.final_literal,
      approved_by = EXCLUDED.approved_by,
      updated_at = now();
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'score_id', v_score_id,
    'weighted_avg', v_weighted_avg,
    'final_numeric', v_final_numeric
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_registrar_nota(UUID, UUID, NUMERIC, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_registrar_nota(UUID, UUID, NUMERIC, TEXT, TEXT, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_sync_attendance_batch(
  p_teacher_assignment_id UUID,
  p_momento_id UUID,
  p_session_date DATE,
  p_block_label TEXT,
  p_recorded_mode TEXT,
  p_records JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_section_id UUID;
  v_school_year_id UUID;
  v_session_id UUID;
  v_item JSONB;
  v_mut_id UUID;
  v_enrollment_id UUID;
  v_upserted INTEGER := 0;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Sesión institucional requerida' USING ERRCODE = '42501';
  END IF;

  SELECT ta.section_id, ta.school_year_id
    INTO v_section_id, v_school_year_id
    FROM public.teacher_assignments ta
   WHERE ta.id = p_teacher_assignment_id
     AND ta.is_active = true
   LIMIT 1;

  IF v_section_id IS NULL THEN
    RAISE EXCEPTION 'Asignación docente inexistente o inactiva' USING ERRCODE = 'P0002';
  END IF;

  IF NOT (
    siga_internal.teaches_assignment(p_teacher_assignment_id)
    OR siga_internal.has_any_role(ARRAY['control_estudios', 'direccion'])
  ) THEN
    RAISE EXCEPTION 'No autorizado para registrar asistencia en esta sección' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM public.momentos m
     WHERE m.id = p_momento_id
       AND m.school_year_id = v_school_year_id
  ) THEN
    RAISE EXCEPTION 'El momento pedagógico no corresponde al año escolar de la asignación'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.attendance_sessions (
    teacher_assignment_id, momento_id, session_date, block_label, recorded_mode, created_by
  )
  VALUES (
    p_teacher_assignment_id, p_momento_id, p_session_date, p_block_label, p_recorded_mode, v_actor_id
  )
  ON CONFLICT (teacher_assignment_id, session_date, block_label)
  DO UPDATE SET synced_at = now()
  RETURNING id INTO v_session_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_records, '[]'::jsonb))
  LOOP
    v_enrollment_id := (v_item->>'enrollment_id')::UUID;
    v_mut_id := COALESCE(NULLIF(v_item->>'client_mutation_id', '')::UUID, gen_random_uuid());

    -- Validar que cada estudiante pertenezca realmente a esta sección y año escolar
    IF NOT EXISTS (
      SELECT 1
        FROM public.enrollments e
       WHERE e.id = v_enrollment_id
         AND e.section_id = v_section_id
         AND e.school_year_id = v_school_year_id
         AND e.deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'Una de las matrículas no pertenece a la sección seleccionada'
        USING ERRCODE = '42501';
    END IF;

    IF EXISTS (
      SELECT 1
        FROM public.attendance_records ar
       WHERE ar.client_mutation_id = v_mut_id
    ) THEN
      CONTINUE;
    END IF;

    INSERT INTO public.attendance_records (
      attendance_session_id, enrollment_id, status, note, client_mutation_id
    )
    VALUES (
      v_session_id,
      v_enrollment_id,
      v_item->>'status',
      v_item->>'note',
      v_mut_id
    )
    ON CONFLICT (attendance_session_id, enrollment_id)
    DO UPDATE SET
      status = EXCLUDED.status,
      note = EXCLUDED.note,
      client_mutation_id = EXCLUDED.client_mutation_id;

    v_upserted := v_upserted + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'session_id', v_session_id,
    'synced_count', v_upserted
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_sync_attendance_batch(UUID, UUID, DATE, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_sync_attendance_batch(UUID, UUID, DATE, TEXT, TEXT, JSONB) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. CERRAR ESCRITURAS DIRECTAS RLS QUE EVADEN RPCs + ACOTAR AUSENCIAS POR MENCIÓN
-- ----------------------------------------------------------------------------

-- 3.1 `student_requests` y `student_portfolios`: escrituras exclusivamente vía RPCs
REVOKE INSERT, UPDATE, DELETE ON TABLE public.student_requests FROM authenticated;
GRANT SELECT ON TABLE public.student_requests TO authenticated;

REVOKE INSERT, UPDATE, DELETE ON TABLE public.student_portfolios FROM authenticated;
GRANT SELECT ON TABLE public.student_portfolios TO authenticated;

-- 3.2 `pol_teacher_absences_update`: acotar coordinador_mencion a docentes de su mención
DROP POLICY IF EXISTS pol_teacher_absences_update ON public.teacher_absences;
CREATE POLICY pol_teacher_absences_update
  ON public.teacher_absences
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT siga_internal.has_any_role(ARRAY['direccion', 'control_estudios']))
    OR (
      (SELECT siga_internal.current_coord_mencion_id()) IS NOT NULL
      AND EXISTS (
        SELECT 1
          FROM public.teacher_assignments ta
          JOIN public.sections s ON s.id = ta.section_id
         WHERE ta.teacher_user_id = teacher_absences.teacher_user_id
           AND ta.is_active = true
           AND s.deleted_at IS NULL
           AND s.mencion_id = (SELECT siga_internal.current_coord_mencion_id())
      )
    )
  )
  WITH CHECK (
    (SELECT siga_internal.has_any_role(ARRAY['direccion', 'control_estudios']))
    OR (
      (SELECT siga_internal.current_coord_mencion_id()) IS NOT NULL
      AND EXISTS (
        SELECT 1
          FROM public.teacher_assignments ta
          JOIN public.sections s ON s.id = ta.section_id
         WHERE ta.teacher_user_id = teacher_absences.teacher_user_id
           AND ta.is_active = true
           AND s.deleted_at IS NULL
           AND s.mencion_id = (SELECT siga_internal.current_coord_mencion_id())
      )
    )
  );

-- 3.3 Proteger columnas administrativas en `assignment_submissions` e `internship_reports`
CREATE OR REPLACE FUNCTION siga_internal.guard_student_submission_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role'
     OR COALESCE(current_setting('siga.internal_rpc', true), '') = '1'
     OR siga_internal.has_any_role(ARRAY['docente', 'control_estudios', 'direccion', 'coordinador_mencion']) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.teacher_feedback IS NOT NULL OR NEW.ai_pre_evaluation IS NOT NULL THEN
      RAISE EXCEPTION 'No autorizado para establecer campos de evaluación docente'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.teacher_feedback IS DISTINCT FROM OLD.teacher_feedback
     OR NEW.ai_pre_evaluation IS DISTINCT FROM OLD.ai_pre_evaluation
     OR NEW.is_late IS DISTINCT FROM OLD.is_late
     OR NEW.enrollment_id IS DISTINCT FROM OLD.enrollment_id
     OR NEW.assignment_id IS DISTINCT FROM OLD.assignment_id THEN
    RAISE EXCEPTION 'Solo el docente puede modificar la retroalimentación o el estado de entrega'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION siga_internal.guard_student_submission_columns() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION siga_internal.guard_student_submission_columns() TO authenticated, service_role;

DROP TRIGGER IF EXISTS trg_assignment_submissions_guard_student ON public.assignment_submissions;
CREATE TRIGGER trg_assignment_submissions_guard_student
  BEFORE INSERT OR UPDATE ON public.assignment_submissions
  FOR EACH ROW
  EXECUTE FUNCTION siga_internal.guard_student_submission_columns();

CREATE OR REPLACE FUNCTION siga_internal.guard_internship_report_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role'
     OR COALESCE(current_setting('siga.internal_rpc', true), '') = '1'
     OR siga_internal.has_any_role(ARRAY['docente', 'coordinador_pasantias', 'direccion']) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.academic_status NOT IN ('draft', 'submitted') OR NEW.ai_normative_review IS NOT NULL THEN
      RAISE EXCEPTION 'Solo el tutor o Coordinación de Pasantías puede aprobar informes'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.academic_status = 'approved'
     OR NEW.academic_status NOT IN ('draft', 'submitted')
     OR NEW.ai_normative_review IS DISTINCT FROM OLD.ai_normative_review
     OR NEW.placement_id IS DISTINCT FROM OLD.placement_id THEN
    RAISE EXCEPTION 'No autorizado para alterar el estado académico o revisión del informe'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION siga_internal.guard_internship_report_columns() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION siga_internal.guard_internship_report_columns() TO authenticated, service_role;

DROP TRIGGER IF EXISTS trg_internship_reports_guard_student ON public.internship_reports;
CREATE TRIGGER trg_internship_reports_guard_student
  BEFORE INSERT OR UPDATE ON public.internship_reports
  FOR EACH ROW
  EXECUTE FUNCTION siga_internal.guard_internship_report_columns();

-- ----------------------------------------------------------------------------
-- 4. ENDURECER `siga_verificar_duplicado_entrega` Y `siga_submit_exam_attempt`
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.siga_verificar_duplicado_entrega(
  p_assignment_id UUID,
  p_content_sha256 TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_teacher_assignment_id UUID;
  v_normalized_hash TEXT := lower(trim(coalesce(p_content_sha256, '')));
  v_matches INTEGER := 0;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Sesión institucional requerida' USING ERRCODE = '42501';
  END IF;

  IF v_normalized_hash !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'Huella SHA-256 inválida' USING ERRCODE = '22023';
  END IF;

  SELECT vc.teacher_assignment_id
    INTO v_teacher_assignment_id
    FROM public.assignments a
    JOIN public.course_modules cm ON cm.id = a.course_module_id
    JOIN public.virtual_courses vc ON vc.id = cm.virtual_course_id
   WHERE a.id = p_assignment_id
   LIMIT 1;

  IF v_teacher_assignment_id IS NULL THEN
    RAISE EXCEPTION 'Actividad académica no encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF NOT (
    siga_internal.is_student_in_teacher_assignment(v_teacher_assignment_id)
    OR siga_internal.teaches_assignment(v_teacher_assignment_id)
    OR siga_internal.has_any_role(ARRAY['direccion', 'control_estudios'])
  ) THEN
    RAISE EXCEPTION 'No autorizado para consultar entregas de este curso' USING ERRCODE = '42501';
  END IF;

  SELECT count(*)::INTEGER
    INTO v_matches
    FROM public.assignment_submissions sub
    JOIN public.enrollments e ON e.id = sub.enrollment_id
   WHERE sub.assignment_id = p_assignment_id
     AND sub.content_sha256 = v_normalized_hash
     AND e.student_user_id <> v_actor_id;

  RETURN jsonb_build_object(
    'is_duplicate', (v_matches > 0),
    'duplicate_count', v_matches
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_verificar_duplicado_entrega(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_verificar_duplicado_entrega(UUID, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.siga_submit_exam_attempt(
  p_online_exam_id UUID,
  p_answers JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_enrollment_id UUID;
  v_max_attempts SMALLINT;
  v_sync_item_id UUID;
  v_attempt_num SMALLINT;
  v_total_points NUMERIC(6,2) := 0;
  v_earned_points NUMERIC(6,2) := 0;
  v_final_20 NUMERIC(5,2) := 0;
  v_q RECORD;
  v_attempt_id UUID;
  v_score_id UUID;
  v_prev_score JSONB;
  v_plan_id UUID;
  v_momento_id UUID;
  v_curr_subject_id UUID;
  v_weighted_avg NUMERIC(5,2);
  v_final_numeric SMALLINT;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Requiere cuenta institucional verificada' USING ERRCODE = '42501';
  END IF;

  SELECT e.id, oe.max_attempts, oe.sync_to_evaluation_item_id
    INTO v_enrollment_id, v_max_attempts, v_sync_item_id
    FROM public.online_exams oe
    JOIN public.virtual_courses vc ON vc.id = oe.virtual_course_id
    JOIN public.teacher_assignments ta ON ta.id = vc.teacher_assignment_id
    JOIN public.enrollments e ON e.section_id = ta.section_id AND e.school_year_id = ta.school_year_id
   WHERE oe.id = p_online_exam_id
     AND vc.is_published = true
     AND now() BETWEEN oe.opens_at AND oe.closes_at
     AND e.student_user_id = v_actor_id
     AND e.deleted_at IS NULL
   LIMIT 1;

  IF v_enrollment_id IS NULL THEN
    RAISE EXCEPTION 'Fuera de ventana de examen o sin matrícula en el curso' USING ERRCODE = '42501';
  END IF;

  -- Bloqueo transaccional contra envíos paralelos del mismo intento
  PERFORM pg_advisory_xact_lock(
    hashtext('exam_attempt:' || p_online_exam_id::text || ':' || v_enrollment_id::text)
  );

  SELECT COALESCE(MAX(attempt_number), 0) + 1
    INTO v_attempt_num
    FROM public.exam_attempts
   WHERE online_exam_id = p_online_exam_id AND enrollment_id = v_enrollment_id;

  IF v_attempt_num > v_max_attempts THEN
    RAISE EXCEPTION 'Límite de intentos alcanzado' USING ERRCODE = '22023';
  END IF;

  FOR v_q IN
    SELECT id, points, correct_answer_json
      FROM public.exam_questions
     WHERE online_exam_id = p_online_exam_id
  LOOP
    v_total_points := v_total_points + v_q.points;
    IF (p_answers -> v_q.id::text) = v_q.correct_answer_json THEN
      v_earned_points := v_earned_points + v_q.points;
    END IF;
  END LOOP;

  IF v_total_points > 0 THEN
    v_final_20 := ROUND((v_earned_points / v_total_points) * 20.0, 2);
  END IF;

  INSERT INTO public.exam_attempts (
    online_exam_id, enrollment_id, submitted_at, answers_json, computed_score, attempt_number
  )
  VALUES (
    p_online_exam_id, v_enrollment_id, now(), COALESCE(p_answers, '{}'::jsonb), v_final_20, v_attempt_num
  )
  RETURNING id INTO v_attempt_id;

  IF v_sync_item_id IS NOT NULL THEN
    SELECT jsonb_build_object('numeric_score', ss.numeric_score, 'literal_grade', ss.literal_grade)
      INTO v_prev_score
      FROM public.student_scores ss
     WHERE ss.evaluation_item_id = v_sync_item_id
       AND ss.enrollment_id = v_enrollment_id
       AND ss.deleted_at IS NULL;

    INSERT INTO public.student_scores (
      evaluation_item_id, enrollment_id, numeric_score, source, recorded_by
    )
    VALUES (
      v_sync_item_id, v_enrollment_id, v_final_20, 'lms_exam_sync', v_actor_id
    )
    ON CONFLICT (evaluation_item_id, enrollment_id) WHERE deleted_at IS NULL
    DO UPDATE SET numeric_score = EXCLUDED.numeric_score, source = 'lms_exam_sync', updated_at = now()
    RETURNING id INTO v_score_id;

    INSERT INTO public.grade_audit_logs (
      target_table,
      target_record_id,
      enrollment_id,
      actor_user_id,
      action,
      previous_value,
      new_value,
      reason,
      ip_hash
    )
    VALUES (
      'student_scores',
      v_score_id,
      v_enrollment_id,
      v_actor_id,
      CASE WHEN v_prev_score IS NULL THEN 'insert' ELSE 'update' END,
      v_prev_score,
      jsonb_build_object('numeric_score', v_final_20, 'source', 'lms_exam_sync', 'attempt_id', v_attempt_id),
      'Sincronización automática de evaluación en línea',
      siga_internal.current_request_ip_hash()
    );

    SELECT ei.evaluation_plan_id, ep.momento_id, ta.curriculum_subject_id
      INTO v_plan_id, v_momento_id, v_curr_subject_id
      FROM public.evaluation_items ei
      JOIN public.evaluation_plans ep ON ep.id = ei.evaluation_plan_id
      JOIN public.teacher_assignments ta ON ta.id = ep.teacher_assignment_id
     WHERE ei.id = v_sync_item_id;

    IF v_plan_id IS NOT NULL THEN
      SELECT ROUND(SUM(COALESCE(ss.numeric_score, 0) * ei.weight_percent / 100.0), 2)
        INTO v_weighted_avg
        FROM public.evaluation_items ei
        LEFT JOIN public.student_scores ss
          ON ss.evaluation_item_id = ei.id
         AND ss.enrollment_id = v_enrollment_id
         AND ss.deleted_at IS NULL
       WHERE ei.evaluation_plan_id = v_plan_id;

      v_final_numeric := GREATEST(1, LEAST(20, ROUND(COALESCE(v_weighted_avg, 1))::SMALLINT));

      INSERT INTO public.moment_final_grades (
        enrollment_id, curriculum_subject_id, momento_id, raw_weighted_avg, final_numeric, approved_by
      )
      VALUES (
        v_enrollment_id, v_curr_subject_id, v_momento_id, v_weighted_avg, v_final_numeric, v_actor_id
      )
      ON CONFLICT (enrollment_id, curriculum_subject_id, momento_id)
      DO UPDATE SET
        raw_weighted_avg = EXCLUDED.raw_weighted_avg,
        final_numeric = EXCLUDED.final_numeric,
        updated_at = now();
    END IF;
  END IF;

  RETURN jsonb_build_object('success', true, 'attempt_id', v_attempt_id, 'score', v_final_20);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_submit_exam_attempt(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_submit_exam_attempt(UUID, JSONB) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 5. OPTIMIZAR `siga_get_analytics_bi_overview` (search_path, SIN PRODUCTO CARTESIANO, TOP 50 REAL)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.siga_get_analytics_bi_overview(
  p_school_year_id UUID DEFAULT NULL,
  p_momento_number SMALLINT DEFAULT NULL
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
  v_school_year public.school_years%ROWTYPE;
  v_momento public.momentos%ROWTYPE;
  v_summary JSONB;
  v_teacher_sla JSONB;
  v_secretariat_sla JSONB;
  v_section_saturation JSONB;
  v_filter_subjects JSONB;
  v_risk_alerts JSONB;
  v_cdce_matrix JSONB;
  v_school_years JSONB;
  v_menciones JSONB;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso denegado: requiere sesión institucional verificada'
      USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['direccion', 'control_estudios', 'coordinador_mencion']) THEN
    RAISE EXCEPTION 'Acceso denegado: rol sin privilegios de analítica institucional'
      USING ERRCODE = '42501';
  END IF;

  v_is_full_admin := siga_internal.has_any_role(ARRAY['direccion', 'control_estudios']);

  IF NOT v_is_full_admin THEN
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

  IF v_school_year.id IS NULL THEN
    RETURN jsonb_build_object(
      'source', 'neon_oltp',
      'scopedMencionId', v_coord_mencion_id,
      'schoolYears', v_school_years,
      'menciones', v_menciones,
      'activeSchoolYear', NULL,
      'activeMomento', NULL,
      'summary', jsonb_build_object(
        'activeStudents', 0, 'totalSections', 0, 'totalAssignments', 0,
        'attendanceRatePct', NULL, 'passingRatePct', NULL, 'pendingRequests', 0
      ),
      'teacherSla', '[]'::jsonb,
      'secretariatSla', jsonb_build_object(
        'totalRequests', 0, 'pendingCount', 0, 'inReviewCount', 0, 'approvedCount', 0,
        'deliveredCount', 0, 'rejectedCount', 0, 'avgResolutionHours', NULL,
        'oldestPendingHours', NULL, 'officialDocumentsIssued', 0
      ),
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
       AND (v_coord_mencion_id IS NULL OR e.mencion_id = v_coord_mencion_id)
  ),
  scoped_sections AS (
    SELECT s.id
      FROM public.sections s
     WHERE s.school_year_id = v_school_year.id
       AND s.deleted_at IS NULL
       AND (v_coord_mencion_id IS NULL OR s.mencion_id = v_coord_mencion_id)
  ),
  scoped_assignments AS (
    SELECT ta.id
      FROM public.teacher_assignments ta
      JOIN public.sections s ON s.id = ta.section_id
     WHERE ta.school_year_id = v_school_year.id
       AND ta.is_active = true
       AND s.deleted_at IS NULL
       AND (v_coord_mencion_id IS NULL OR s.mencion_id = v_coord_mencion_id)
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
    WHERE v_momento.id IS NULL OR mfg.momento_id = v_momento.id
  ),
  req_pending AS (
    SELECT COUNT(*) AS cnt
      FROM public.student_requests sr
      LEFT JOIN public.enrollments e ON e.id = sr.enrollment_id AND e.deleted_at IS NULL
     WHERE sr.status IN ('pending', 'in_review')
       AND (
         (e.id IS NOT NULL AND e.school_year_id = v_school_year.id AND (v_coord_mencion_id IS NULL OR e.mencion_id = v_coord_mencion_id))
         OR (sr.enrollment_id IS NULL AND v_coord_mencion_id IS NULL AND sr.created_at >= v_school_year.start_date::timestamptz)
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

  -- SLA docente con CTE pre-agregado (elimina subconsulta correlacionada por fila)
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
      AND (v_coord_mencion_id IS NULL OR s.mencion_id = v_coord_mencion_id)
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
       (e.id IS NOT NULL AND e.school_year_id = v_school_year.id AND (v_coord_mencion_id IS NULL OR e.mencion_id = v_coord_mencion_id))
       OR (sr.enrollment_id IS NULL AND v_coord_mencion_id IS NULL AND sr.created_at >= v_school_year.start_date::timestamptz)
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
       AND (v_coord_mencion_id IS NULL OR s.mencion_id = v_coord_mencion_id)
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
       AND (v_coord_mencion_id IS NULL OR cs.mencion_id = v_coord_mencion_id)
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

  -- Alertas de riesgo: CTEs pre-agregados (sin 3 LATERAL por alumno) + ORDER BY antes de LIMIT 50
  WITH active_enr AS (
    SELECT e.id AS enrollment_id, e.student_user_id, e.mencion_id, e.section_id
      FROM public.enrollments e
     WHERE e.school_year_id = v_school_year.id
       AND e.deleted_at IS NULL
       AND e.enrollment_status = 'active'
       AND (v_coord_mencion_id IS NULL OR e.mencion_id = v_coord_mencion_id)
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
     WHERE v_momento.id IS NULL OR mfg.momento_id = v_momento.id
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

  -- Matriz CDCE: pre-agregación separada por (mencion_id, grade_year) sin producto cartesiano
  WITH sec_base AS (
    SELECT s.id AS section_id, s.mencion_id, s.grade_year
      FROM public.sections s
     WHERE s.school_year_id = v_school_year.id
       AND s.deleted_at IS NULL
       AND (v_coord_mencion_id IS NULL OR s.mencion_id = v_coord_mencion_id)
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
     WHERE v_momento.id IS NULL OR mfg.momento_id = v_momento.id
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

  RETURN jsonb_build_object(
    'source', 'neon_oltp',
    'scopedMencionId', v_coord_mencion_id,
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

REVOKE EXECUTE ON FUNCTION public.siga_get_analytics_bi_overview(UUID, SMALLINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_get_analytics_bi_overview(UUID, SMALLINT) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 6. OPTIMIZACIÓN DE CARTELERA (SIN LATERAL POR FILA) E ÍNDICES DE ALTO IMPACTO
-- ----------------------------------------------------------------------------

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
  v_is_staff_reader BOOLEAN := false;
  v_student_mencion_id UUID := NULL;
  v_student_grade_year SMALLINT := NULL;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Sesión institucional requerida' USING ERRCODE = '42501';
  END IF;

  v_is_editor := siga_internal.has_any_role(
    ARRAY['direccion', 'control_estudios', 'coordinador_mencion', 'coordinador_pasantias']
  );

  v_is_staff_reader := v_is_editor OR siga_internal.has_any_role(
    ARRAY['docente', 'orientacion', 'coordinador_pasantias']
  );

  -- Resolver matrícula del estudiante una sola vez en lugar de una subconsulta por anuncio
  IF NOT v_is_staff_reader THEN
    SELECT e.mencion_id, e.grade_year
      INTO v_student_mencion_id, v_student_grade_year
      FROM public.enrollments e
      JOIN public.school_years sy ON sy.id = e.school_year_id
     WHERE e.student_user_id = v_actor_id
       AND e.deleted_at IS NULL
       AND e.enrollment_status IN ('active', 'pre_enrolled')
     ORDER BY sy.is_current DESC, e.created_at DESC
     LIMIT 1;
  END IF;

  RETURN QUERY
  WITH visible_announcements AS (
    SELECT sa.*
      FROM public.school_announcements sa
     WHERE sa.deleted_at IS NULL
       AND (
         (
           p_include_editorial = true
           AND v_is_editor = true
           AND (
             sa.is_published = true
             OR siga_internal.can_manage_school_announcement(sa.created_by, sa.target_mencion_id, sa.target_grade_year)
           )
         )
         OR (
           sa.is_published = true
           AND (sa.expires_at IS NULL OR sa.expires_at > now())
           AND (
             v_is_staff_reader = true
             OR (sa.target_mencion_id IS NULL AND sa.target_grade_year IS NULL)
             OR (
               v_student_mencion_id IS NOT NULL
               AND (sa.target_mencion_id IS NULL OR sa.target_mencion_id = v_student_mencion_id)
               AND (sa.target_grade_year IS NULL OR sa.target_grade_year = v_student_grade_year)
             )
           )
         )
       )
     ORDER BY
       sa.is_published DESC,
       sa.is_pinned DESC,
       CASE WHEN sa.category = 'urgente' THEN 0 ELSE 1 END ASC,
       sa.published_at DESC
     LIMIT v_safe_limit
  ),
  read_totals AS (
    SELECT ar.announcement_id, count(*)::INTEGER AS total_reads
      FROM public.announcement_reads ar
      JOIN visible_announcements va ON va.id = ar.announcement_id
     GROUP BY ar.announcement_id
  )
  SELECT
    va.id,
    va.title,
    va.short_note,
    va.body,
    va.category,
    va.target_mencion_id,
    m.code AS target_mencion_code,
    m.name AS target_mencion_name,
    va.target_grade_year,
    va.event_date,
    va.location_label,
    va.cover_webp_url,
    va.theme_palette,
    va.is_pinned,
    va.is_published,
    va.published_at,
    va.expires_at,
    va.created_by,
    trim(concat_ws(' ', u.first_name, u.last_name)) AS author_name,
    va.author_department,
    siga_internal.can_manage_school_announcement(
      va.created_by,
      va.target_mencion_id,
      va.target_grade_year
    ) AS can_edit,
    COALESCE(rt.total_reads, 0)::INTEGER AS read_count,
    (ar_me.user_id IS NOT NULL) AS has_read,
    ar_me.read_at,
    va.updated_at
  FROM visible_announcements va
  LEFT JOIN public.menciones m ON m.id = va.target_mencion_id
  LEFT JOIN public.users u ON u.id = va.created_by
  LEFT JOIN read_totals rt ON rt.announcement_id = va.id
  LEFT JOIN public.announcement_reads ar_me
    ON ar_me.announcement_id = va.id
   AND ar_me.user_id = v_actor_id
  ORDER BY
    va.is_published DESC,
    va.is_pinned DESC,
    CASE WHEN va.category = 'urgente' THEN 0 ELSE 1 END ASC,
    va.published_at DESC;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.siga_get_school_announcements(BOOLEAN, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_get_school_announcements(BOOLEAN, INTEGER) TO authenticated, service_role;

-- 6.2 Índices parciales compuestos de alta frecuencia en `public.enrollments`
CREATE INDEX IF NOT EXISTS idx_enrollments_sy_section_active
  ON public.enrollments (school_year_id, section_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_enrollments_student_created_desc
  ON public.enrollments (student_user_id, created_at DESC)
  WHERE deleted_at IS NULL;

-- 6.3 Eliminar índices estrictamente redundantes (cubiertos por índices compuestos de 00019/00020)
DROP INDEX IF EXISTS public.idx_student_portfolios_public_slug_active;
DROP INDEX IF EXISTS public.idx_student_requests_student_id;
DROP INDEX IF EXISTS public.idx_official_documents_student_id;
DROP INDEX IF EXISTS public.idx_attendance_records_enrollment_id;
DROP INDEX IF EXISTS public.idx_evaluation_items_plan_id;

NOTIFY pgrst, 'reload schema';
