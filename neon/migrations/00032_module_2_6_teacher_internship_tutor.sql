-- ============================================================================
-- Migración 00032: Módulo 2.6 — Tutoría Académica de Pasantías (Docente)
-- Agrega feedback del tutor académico en informes y RPCs SECURITY DEFINER para:
-- 1) Validar/comentar bitácoras semanales (1440 h)
-- 2) Aprobar o solicitar correcciones en borradores de informe
-- 3) Registrar/actualizar la evaluación académica final (escala MPPE 1–20)
-- Cada acción notifica automáticamente al estudiante en public.notifications.
-- ============================================================================

ALTER TABLE public.internship_reports
  ADD COLUMN IF NOT EXISTS tutor_feedback TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

-- 1. RPC: Validar o comentar una bitácora semanal como Tutor Académico
CREATE OR REPLACE FUNCTION public.siga_tutor_revisar_bitacora_pasantia(
  p_log_id UUID,
  p_approved BOOLEAN,
  p_tutor_comment TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_clean_comment TEXT := NULLIF(trim(COALESCE(p_tutor_comment, '')), '');
  v_row RECORD;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso institucional verificado requerido'
      USING ERRCODE = '42501';
  END IF;

  IF v_clean_comment IS NOT NULL AND length(v_clean_comment) > 1000 THEN
    RAISE EXCEPTION 'La observación del tutor no puede exceder los 1000 caracteres'
      USING ERRCODE = '22023';
  END IF;

  SELECT l.id,
         l.week_number,
         l.hours_logged,
         ip.id AS placement_id,
         ip.academic_tutor_user_id,
         e.student_user_id
    INTO v_row
    FROM public.internship_weekly_logs l
    JOIN public.internship_placements ip ON ip.id = l.placement_id
    JOIN public.enrollments e ON e.id = ip.enrollment_id
   WHERE l.id = p_log_id
     AND e.deleted_at IS NULL
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La bitácora semanal indicada no existe'
      USING ERRCODE = '22023';
  END IF;

  IF v_row.academic_tutor_user_id <> v_actor_id
     AND NOT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'direccion']) THEN
    RAISE EXCEPTION 'No eres el tutor académico asignado a este pasante'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.internship_weekly_logs
     SET tutor_approved = COALESCE(p_approved, false),
         tutor_comment = v_clean_comment
   WHERE id = v_row.id;

  INSERT INTO public.notifications (
    recipient_user_id,
    category,
    title,
    body,
    action_url
  )
  VALUES (
    v_row.student_user_id,
    'pasantias',
    CASE
      WHEN COALESCE(p_approved, false) THEN
        'Bitácora de Semana #' || v_row.week_number || ' validada'
      ELSE
        'Observación en bitácora de Semana #' || v_row.week_number
    END,
    CASE
      WHEN COALESCE(p_approved, false) THEN
        'Tu tutor académico validó ' || v_row.hours_logged || ' h de la Semana #' || v_row.week_number ||
        COALESCE('. Observación: ' || left(v_clean_comment, 220), '.')
      ELSE
        'Tu tutor académico dejó comentarios en la Semana #' || v_row.week_number ||
        COALESCE(': ' || left(v_clean_comment, 240), ' para revisión.')
    END,
    '/pasantias'
  );

  RETURN jsonb_build_object(
    'ok', true,
    'log_id', v_row.id,
    'tutor_approved', COALESCE(p_approved, false)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_tutor_revisar_bitacora_pasantia(UUID, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_tutor_revisar_bitacora_pasantia(UUID, BOOLEAN, TEXT) TO authenticated, service_role;

-- 2. RPC: Aprobar o solicitar correcciones en un borrador de Informe Final
CREATE OR REPLACE FUNCTION public.siga_tutor_revisar_informe_pasantia(
  p_report_id UUID,
  p_academic_status TEXT,
  p_tutor_feedback TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_clean_feedback TEXT := NULLIF(trim(COALESCE(p_tutor_feedback, '')), '');
  v_row RECORD;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso institucional verificado requerido'
      USING ERRCODE = '42501';
  END IF;

  IF p_academic_status NOT IN ('approved', 'changes_requested') THEN
    RAISE EXCEPTION 'El dictamen debe ser aprobado o con observaciones por corregir'
      USING ERRCODE = '22023';
  END IF;

  IF p_academic_status = 'changes_requested' AND (v_clean_feedback IS NULL OR length(v_clean_feedback) < 10) THEN
    RAISE EXCEPTION 'Indica al menos 10 caracteres explicando las correcciones requeridas'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_feedback IS NOT NULL AND length(v_clean_feedback) > 1500 THEN
    RAISE EXCEPTION 'Las observaciones no pueden exceder los 1500 caracteres'
      USING ERRCODE = '22023';
  END IF;

  SELECT ir.id,
         ir.version_number,
         ip.academic_tutor_user_id,
         e.student_user_id
    INTO v_row
    FROM public.internship_reports ir
    JOIN public.internship_placements ip ON ip.id = ir.placement_id
    JOIN public.enrollments e ON e.id = ip.enrollment_id
   WHERE ir.id = p_report_id
     AND e.deleted_at IS NULL
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La versión del informe indicada no existe'
      USING ERRCODE = '22023';
  END IF;

  IF v_row.academic_tutor_user_id <> v_actor_id
     AND NOT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'direccion']) THEN
    RAISE EXCEPTION 'No eres el tutor académico asignado a este pasante'
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('siga.internal_rpc', '1', true);

  UPDATE public.internship_reports
     SET academic_status = p_academic_status,
         tutor_feedback = v_clean_feedback,
         reviewed_at = now()
   WHERE id = v_row.id;

  INSERT INTO public.notifications (
    recipient_user_id,
    category,
    title,
    body,
    action_url
  )
  VALUES (
    v_row.student_user_id,
    'pasantias',
    CASE
      WHEN p_academic_status = 'approved' THEN
        'Informe Final v' || v_row.version_number || ' aprobado por tu tutor'
      ELSE
        'Correcciones solicitadas en Informe Final v' || v_row.version_number
    END,
    CASE
      WHEN p_academic_status = 'approved' THEN
        'Tu tutor académico aprobó la versión v' || v_row.version_number || ' de tu informe final.' ||
        COALESCE(' Comentario: ' || left(v_clean_feedback, 220), '')
      ELSE
        'Tu tutor académico solicitó ajustes en la versión v' || v_row.version_number || ': ' ||
        left(COALESCE(v_clean_feedback, ''), 240)
    END,
    '/pasantias'
  );

  RETURN jsonb_build_object(
    'ok', true,
    'report_id', v_row.id,
    'academic_status', p_academic_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_tutor_revisar_informe_pasantia(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_tutor_revisar_informe_pasantia(UUID, TEXT, TEXT) TO authenticated, service_role;

-- 3. RPC: Registrar o actualizar Evaluación Académica Final (escala MPPE 1–20)
CREATE OR REPLACE FUNCTION public.siga_tutor_evaluar_pasantia(
  p_placement_id UUID,
  p_rubric_scores_json JSONB,
  p_final_score NUMERIC,
  p_observations TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_clean_obs TEXT := NULLIF(trim(COALESCE(p_observations, '')), '');
  v_score NUMERIC(5,2) := round(COALESCE(p_final_score, 0)::numeric, 2);
  v_row RECORD;
  v_eval_id UUID;
BEGIN
  IF v_actor_id IS NULL OR NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Acceso institucional verificado requerido'
      USING ERRCODE = '42501';
  END IF;

  IF v_score < 1 OR v_score > 20 THEN
    RAISE EXCEPTION 'La calificación definitiva debe ubicarse en la escala oficial de 1 a 20 puntos'
      USING ERRCODE = '22023';
  END IF;

  IF p_rubric_scores_json IS NULL OR jsonb_typeof(p_rubric_scores_json) <> 'object' THEN
    RAISE EXCEPTION 'Debes completar los criterios de la rúbrica de evaluación'
      USING ERRCODE = '22023';
  END IF;

  IF v_clean_obs IS NOT NULL AND length(v_clean_obs) > 1500 THEN
    RAISE EXCEPTION 'Las observaciones no pueden exceder los 1500 caracteres'
      USING ERRCODE = '22023';
  END IF;

  SELECT ip.id,
         ip.academic_tutor_user_id,
         e.student_user_id
    INTO v_row
    FROM public.internship_placements ip
    JOIN public.enrollments e ON e.id = ip.enrollment_id
   WHERE ip.id = p_placement_id
     AND e.deleted_at IS NULL
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La asignación de pasantía indicada no existe'
      USING ERRCODE = '22023';
  END IF;

  IF v_row.academic_tutor_user_id <> v_actor_id
     AND NOT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'direccion']) THEN
    RAISE EXCEPTION 'No eres el tutor académico asignado a este pasante'
      USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('siga_pasantia_eval_' || p_placement_id::text || '_academic'));

  INSERT INTO public.internship_evaluations (
    placement_id,
    evaluator_type,
    rubric_scores_json,
    final_score,
    observations,
    submitted_at
  )
  VALUES (
    p_placement_id,
    'academic_tutor',
    p_rubric_scores_json,
    v_score,
    v_clean_obs,
    now()
  )
  ON CONFLICT (placement_id, evaluator_type) DO UPDATE
    SET rubric_scores_json = EXCLUDED.rubric_scores_json,
        final_score = EXCLUDED.final_score,
        observations = EXCLUDED.observations,
        submitted_at = now()
  RETURNING id INTO v_eval_id;

  INSERT INTO public.notifications (
    recipient_user_id,
    category,
    title,
    body,
    action_url
  )
  VALUES (
    v_row.student_user_id,
    'pasantias',
    'Evaluación académica de pasantías registrada',
    'Tu tutor académico registró tu calificación de Práctica Profesional (' || v_score || ' / 20 pts).',
    '/pasantias'
  );

  RETURN jsonb_build_object(
    'ok', true,
    'evaluation_id', v_eval_id,
    'final_score', v_score
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_tutor_evaluar_pasantia(UUID, JSONB, NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_tutor_evaluar_pasantia(UUID, JSONB, NUMERIC, TEXT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
