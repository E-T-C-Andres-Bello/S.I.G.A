-- ============================================================================
-- S.I.G.A. — Migración 00024: Validaciones anti-abuso y de acceso en Trámites
-- Estudiantiles:
--   1. Impide solicitar `activacion_workspace` si la cuenta ya está verificada
--      (`verified_workspace`), tanto en RLS como en el RPC.
--   2. Aplica límite de 1 solicitud cada 30 días por estudiante y tipo para
--      constancias y solvencias (`constancia_estudio`, `constancia_inscripcion`,
--      `solvencia`), sin penalizar solicitudes rechazadas ni documentos revocados.
-- (100 % DDL pura — cero INSERTs de datos, catálogos ni credenciales)
-- Motor: Neon PostgreSQL 18+ | Código DEA: OD01340701
-- ============================================================================

-- 1. REFORZAR RLS DE INSERCIÓN EN `public.student_requests`
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS pol_student_requests_insert ON public.student_requests;

CREATE POLICY pol_student_requests_insert ON public.student_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    student_user_id = (select siga_internal.current_user_id())
    AND (
      (
        request_type = 'activacion_workspace'
        AND NOT (select siga_internal.is_verified_workspace())
        AND (
          enrollment_id IS NULL
          OR (select siga_internal.owns_enrollment(enrollment_id))
        )
      )
      OR (
        request_type <> 'activacion_workspace'
        AND (select siga_internal.is_verified_workspace())
        AND enrollment_id IS NOT NULL
        AND (select siga_internal.owns_enrollment(enrollment_id))
      )
    )
  );

-- 2. ACTUALIZAR RPC `siga_crear_solicitud_estudiante` CON GUARDRAILS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.siga_crear_solicitud_estudiante(
  p_request_type TEXT,
  p_reason TEXT DEFAULT NULL,
  p_client_request_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_actor_id UUID := siga_internal.current_user_id();
  v_enrollment_id UUID;
  v_clean_reason TEXT := NULLIF(trim(COALESCE(p_reason, '')), '');
  v_existing RECORD;
  v_created RECORD;
  v_student_name TEXT;
  v_request_label TEXT;
  v_ref_code TEXT;
  v_matching_doc_type TEXT;
  v_last_doc_at TIMESTAMPTZ;
  v_last_req_at TIMESTAMPTZ;
  v_last_effective_at TIMESTAMPTZ;
  v_next_available_at TIMESTAMPTZ;
  v_remaining_days INTEGER;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Sesión institucional requerida' USING ERRCODE = '42501';
  END IF;

  IF NOT siga_internal.has_any_role(ARRAY['estudiante']) THEN
    RAISE EXCEPTION 'Solo los estudiantes pueden generar trámites estudiantiles'
      USING ERRCODE = '42501';
  END IF;

  IF p_request_type IS NULL OR p_request_type NOT IN (
    'constancia_estudio',
    'constancia_inscripcion',
    'solvencia',
    'revision_notas',
    'activacion_workspace'
  ) THEN
    RAISE EXCEPTION 'Tipo de trámite no permitido' USING ERRCODE = '22023';
  END IF;

  -- Regla 1: Una cuenta ya verificada (@etcandresbello.org) no puede pedir activación Workspace
  IF p_request_type = 'activacion_workspace' AND siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Tu cuenta institucional @etcandresbello.org ya se encuentra activa y verificada'
      USING ERRCODE = '22023';
  END IF;

  IF p_request_type <> 'activacion_workspace' AND NOT siga_internal.is_verified_workspace() THEN
    RAISE EXCEPTION 'Activa primero tu cuenta @etcandresbello.org para solicitar constancias o revisiones académicas'
      USING ERRCODE = '42501';
  END IF;

  -- Idempotencia por clave de cliente
  IF p_client_request_id IS NOT NULL THEN
    SELECT sr.id, sr.request_type, sr.status, sr.reason, sr.created_at
      INTO v_existing
      FROM public.student_requests sr
     WHERE sr.client_request_id = p_client_request_id
       AND sr.student_user_id = v_actor_id;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'success', true,
        'idempotent', true,
        'request', row_to_json(v_existing)
      );
    END IF;
  END IF;

  -- Bloqueo anti-concurrencia por estudiante y tipo
  PERFORM pg_advisory_xact_lock(hashtext('student_req:' || v_actor_id::text || ':' || p_request_type));

  IF EXISTS (
    SELECT 1
      FROM public.student_requests sr
     WHERE sr.student_user_id = v_actor_id
       AND sr.request_type = p_request_type
       AND sr.status IN ('pending', 'in_review')
  ) THEN
    RAISE EXCEPTION 'Ya tienes una solicitud activa de este mismo tipo en proceso'
      USING ERRCODE = '23505';
  END IF;

  v_request_label := CASE p_request_type
    WHEN 'constancia_estudio' THEN 'Constancia de Estudio'
    WHEN 'constancia_inscripcion' THEN 'Constancia de Inscripción'
    WHEN 'solvencia' THEN 'Solvencia Institucional'
    WHEN 'revision_notas' THEN 'Revisión Formal de Calificación'
    WHEN 'activacion_workspace' THEN 'Activación de Cuenta Institucional'
    ELSE 'Solicitud Estudiantil'
  END;

  -- Regla 2: Límite anti-abuso de 1 solicitud cada 30 días por estudiante y tipo documental
  -- (No penaliza solicitudes rechazadas ni documentos revocados por Secretaría)
  IF p_request_type IN ('constancia_estudio', 'constancia_inscripcion', 'solvencia') THEN
    v_matching_doc_type := CASE p_request_type
      WHEN 'constancia_estudio' THEN 'constancia_estudio'
      WHEN 'constancia_inscripcion' THEN 'constancia_inscripcion'
      WHEN 'solvencia' THEN 'solvencia_institucional'
      ELSE NULL
    END;

    SELECT MAX(od.issued_at)
      INTO v_last_doc_at
      FROM public.official_documents od
     WHERE od.student_user_id = v_actor_id
       AND od.document_type = v_matching_doc_type
       AND od.status = 'valid'
       AND od.issued_at > now() - interval '30 days';

    SELECT MAX(COALESCE(sr.resolved_at, sr.created_at))
      INTO v_last_req_at
      FROM public.student_requests sr
      LEFT JOIN public.official_documents od ON od.id = sr.official_document_id
     WHERE sr.student_user_id = v_actor_id
       AND sr.request_type = p_request_type
       AND sr.status IN ('approved', 'delivered')
       AND (od.id IS NULL OR od.status = 'valid')
       AND COALESCE(sr.resolved_at, sr.created_at) > now() - interval '30 days';

    v_last_effective_at := GREATEST(
      COALESCE(v_last_doc_at, '-infinity'::timestamptz),
      COALESCE(v_last_req_at, '-infinity'::timestamptz)
    );

    IF v_last_effective_at > now() - interval '30 days' THEN
      v_next_available_at := v_last_effective_at + interval '30 days';
      v_remaining_days := GREATEST(
        1,
        CEIL(EXTRACT(EPOCH FROM (v_next_available_at - now())) / 86400.0)::INTEGER
      );

      RAISE EXCEPTION 'Solo puedes solicitar una % cada 30 días. Podrás solicitarla nuevamente en % día(s) (a partir del %). Mientras tanto, puedes volver a descargar tu documento vigente.',
        v_request_label,
        v_remaining_days,
        to_char(v_next_available_at AT TIME ZONE 'America/Caracas', 'DD/MM/YYYY')
        USING ERRCODE = '22023';
    END IF;
  END IF;

  SELECT e.id
    INTO v_enrollment_id
    FROM public.enrollments e
    JOIN public.school_years sy ON sy.id = e.school_year_id
   WHERE e.student_user_id = v_actor_id
     AND e.deleted_at IS NULL
   ORDER BY sy.is_current DESC, e.created_at DESC
   LIMIT 1;

  IF p_request_type <> 'activacion_workspace' AND v_enrollment_id IS NULL THEN
    RAISE EXCEPTION 'Debes contar con una matrícula activa para emitir solicitudes académicas'
      USING ERRCODE = '22023';
  END IF;

  IF p_request_type = 'revision_notas' AND (v_clean_reason IS NULL OR length(v_clean_reason) < 10) THEN
    RAISE EXCEPTION 'Indica el motivo y la asignatura de la revisión (mínimo 10 caracteres)'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.student_requests (
    student_user_id,
    enrollment_id,
    request_type,
    reason,
    client_request_id
  )
  VALUES (
    v_actor_id,
    v_enrollment_id,
    p_request_type,
    v_clean_reason,
    p_client_request_id
  )
  RETURNING id, request_type, status, reason, sla_entered_at, created_at
    INTO v_created;

  -- Notificación in-app inmediata al personal de Control de Estudios
  SELECT trim(u.first_name || ' ' || u.last_name)
    INTO v_student_name
    FROM public.users u
   WHERE u.id = v_actor_id;

  v_ref_code := 'TRM-' || upper(left(v_created.id::text, 8));

  INSERT INTO public.notifications (
    recipient_user_id,
    category,
    title,
    body,
    action_url
  )
  SELECT DISTINCT
         u.id,
         'request_status',
         'Nuevo trámite: ' || v_request_label,
         COALESCE(v_student_name, 'Un estudiante') || ' registró la solicitud ' || v_ref_code || '.',
         '/control-estudios/tramites'
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    JOIN public.users u ON u.id = ur.user_id
   WHERE ur.is_active = true
     AND ur.valid_from <= CURRENT_DATE
     AND (ur.valid_until IS NULL OR ur.valid_until >= CURRENT_DATE)
     AND r.code = 'control_estudios'
     AND u.is_active = true
     AND u.deleted_at IS NULL
     AND u.id <> v_actor_id;

  RETURN jsonb_build_object(
    'success', true,
    'idempotent', false,
    'request', row_to_json(v_created)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.siga_crear_solicitud_estudiante(TEXT, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.siga_crear_solicitud_estudiante(TEXT, TEXT, UUID) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
