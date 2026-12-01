-- ============================================================================
-- S.I.G.A. · Módulo 3.5 — Coordinación de Pasantías y Servicio Comunitario
-- Migración 00033 (100% DDL pura)
-- RPCs SECURITY DEFINER para:
--   1. Aprobación / formalización de propuestas de pasantía (1.13 -> 3.5)
--   2. Emisión de Cartas de Postulación / Aceptación con código QR verificable
--   3. Envío atómico de evaluación externa vía Magic Link (1 uso)
-- ============================================================================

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

  IF NOT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'direccion', 'control_estudios']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Coordinación de Pasantías o Dirección' USING ERRCODE = '42501';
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

  -- Resolver o crear empresa receptora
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
      v_prop.company_rif,
      v_prop.company_business_name,
      v_prop.company_sector,
      v_prop.company_parish_zone,
      v_prop.company_address,
      v_prop.company_contact_name,
      v_prop.company_contact_email,
      v_prop.company_contact_phone,
      1,
      true
    )
    RETURNING id INTO v_company_id;
  END IF;

  INSERT INTO public.internship_placements (
    enrollment_id, company_id, academic_tutor_user_id,
    company_tutor_name, company_tutor_email, ai_match_score,
    start_date, end_date, status
  ) VALUES (
    v_prop.enrollment_id,
    v_company_id,
    p_academic_tutor_user_id,
    v_prop.company_tutor_name,
    v_prop.company_tutor_email,
    p_ai_match_score,
    v_prop.proposed_start_date,
    v_prop.proposed_end_date,
    'active'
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

REVOKE EXECUTE ON FUNCTION public.siga_aprobar_propuesta_pasantia(UUID, TEXT, UUID, TEXT, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_aprobar_propuesta_pasantia(UUID, TEXT, UUID, TEXT, NUMERIC) TO authenticated, service_role;

-- 2. Emisión de Carta de Postulación / Aceptación con QR verificable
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

  IF NOT siga_internal.has_any_role(ARRAY['coordinador_pasantias', 'direccion', 'control_estudios']) THEN
    RAISE EXCEPTION 'Acceso denegado: requiere rol de Coordinación de Pasantías o Dirección' USING ERRCODE = '42501';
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

REVOKE EXECUTE ON FUNCTION public.siga_emitir_documento_pasantia(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_emitir_documento_pasantia(UUID, TEXT) TO authenticated, service_role;

-- 3. Envío atómico de evaluación del Tutor Empresarial vía Magic Link (1 uso)
CREATE OR REPLACE FUNCTION public.siga_public_enviar_evaluacion_magic_link(
  p_raw_token TEXT,
  p_rubric_scores_json JSONB,
  p_final_score NUMERIC,
  p_observations TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions
AS $$
DECLARE
  v_clean TEXT := trim(coalesce(p_raw_token, ''));
  v_hash TEXT;
  v_link RECORD;
  v_eval_id UUID;
BEGIN
  IF length(v_clean) < 24 OR length(v_clean) > 256 THEN
    RAISE EXCEPTION 'Enlace de evaluación inválido' USING ERRCODE = '22023';
  END IF;

  IF p_final_score IS NULL OR p_final_score < 0 OR p_final_score > 20 THEN
    RAISE EXCEPTION 'La calificación final debe estar entre 0 y 20' USING ERRCODE = '22023';
  END IF;

  v_hash := encode(
    extensions.digest(convert_to(v_clean, 'UTF8'), 'sha256'),
    'hex'
  );

  SELECT ml.id, ml.placement_id, ml.expires_at, ml.used_at,
         ip.academic_tutor_user_id
    INTO v_link
    FROM public.internship_magic_links ml
    JOIN public.internship_placements ip ON ip.id = ml.placement_id
   WHERE ml.token_hash = v_hash
   FOR UPDATE OF ml;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Enlace de evaluación no encontrado' USING ERRCODE = 'P0002';
  END IF;

  IF v_link.used_at IS NOT NULL THEN
    RAISE EXCEPTION 'Este enlace de evaluación ya fue utilizado' USING ERRCODE = '22023';
  END IF;

  IF v_link.expires_at <= now() THEN
    RAISE EXCEPTION 'Este enlace de evaluación ha expirado' USING ERRCODE = '22023';
  END IF;

  UPDATE public.internship_magic_links
     SET used_at = now()
   WHERE id = v_link.id;

  INSERT INTO public.internship_evaluations (
    placement_id, evaluator_type, magic_link_id,
    rubric_scores_json, final_score, observations
  ) VALUES (
    v_link.placement_id,
    'company_tutor',
    v_link.id,
    COALESCE(p_rubric_scores_json, '{}'::jsonb),
    ROUND(p_final_score::numeric, 2),
    NULLIF(trim(coalesce(p_observations, '')), '')
  )
  ON CONFLICT (placement_id, evaluator_type)
  DO UPDATE SET
    magic_link_id = EXCLUDED.magic_link_id,
    rubric_scores_json = EXCLUDED.rubric_scores_json,
    final_score = EXCLUDED.final_score,
    observations = EXCLUDED.observations,
    submitted_at = now()
  RETURNING id INTO v_eval_id;

  INSERT INTO public.notifications (recipient_user_id, category, title, body, action_url)
  VALUES (
    v_link.academic_tutor_user_id,
    'pasantias',
    'Evaluación empresarial recibida',
    'El tutor empresarial completó la rúbrica de evaluación del pasante (' || ROUND(p_final_score::numeric, 1)::text || ' pts).',
    '/pasantias/tutor'
  );

  RETURN jsonb_build_object('ok', true, 'evaluationId', v_eval_id);
END;
$$;

REVOKE ALL ON FUNCTION public.siga_public_enviar_evaluacion_magic_link(TEXT, JSONB, NUMERIC, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.siga_public_enviar_evaluacion_magic_link(TEXT, JSONB, NUMERIC, TEXT) TO anon, authenticated, service_role;

